import { type NextRequest, NextResponse } from "next/server";
import {
  deviceParams,
  dispatch,
  pushEnvironment,
  pushPublicKey,
} from "../../../server/push";
import { sessionClient } from "../../../server/session";
import { cleanup, photoServer } from "../../../server/photos";
import { invite } from "../../../server/invite";
import { itemValues } from "../../../lib/items";
import { insuranceValues, revealPolicy } from "../../../server/insurance";

const messages = new Map(
  Object.entries({
    confirmation_failed: "Enter the confirmation exactly as shown.",
    owns_home: "Transfer ownership or delete each home you own first.",
    attached_photo:
      "Ask the Owner to remove photos before changing this category.",
    protected_policy: "An item with a saved policy must stay in Insurance.",
    item_changed:
      "Someone changed or deleted this item. Check the refreshed list and try again.",
    access_denied: "Your role doesn’t allow this action. Refresh your home.",
    invalid_item: "Check the dates, amount and schedule.",
    owner_required: "Only the Owner can manage this home.",
    invalid_invitation:
      "Choose Viewer or Editor and enter someone else’s permanent email address.",
    invite_limit:
      "You’ve reached the hourly invitation limit. Try again later.",
    already_member: "That person is already a member.",
    already_invited:
      "An invitation is pending. Revoke it first to send another.",
    invite_unavailable:
      "This invitation is expired, already used, revoked or for another email. Check your signed-in address.",
    invalid_change: "That change isn’t available. Refresh the home.",
    verified_account_required: "Sign in with a verified email.",
    mail_config: "Invitation email isn’t configured on this deployment.",
    mail_failed:
      "Couldn’t send the email. Refresh and check pending invitations before retrying.",
  }),
);
const uuid = (value: unknown) =>
  typeof value === "string" &&
  /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
export async function POST(request: NextRequest) {
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  const reply = (status: number, message: string, data?: unknown) =>
    NextResponse.json({ message, data }, { status, headers });
  const origin = request.headers.get("origin");
  if (
    !origin ||
    origin !== request.nextUrl.protocol + "//" + request.headers.get("host") ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return reply(403, "Request refused.");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const unavailable = () =>
    reply(503, "Couldn’t reach your homes. Refresh and try again.");
  if (!url || !key) return unavailable();
  try {
    const db = await sessionClient(
      url,
      key,
      request.nextUrl.protocol === "https:",
      headers,
    );
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user?.email_confirmed_at)
      return reply(401, "Sign in again to continue.");
    const {
      action,
      name,
      home,
      email,
      role,
      token,
      target,
      change,
      version,
      sequence = 1,
      fields,
    } = (await request.json().catch(() => null)) ?? {};
    const invalid = () => reply(400, "Check your details and try again.");
    let result;
    switch (action) {
      case "eraseAccount":
        if (
          typeof email !== "string" ||
          !user.email ||
          email.toLowerCase() !== user.email.toLowerCase()
        )
          return invalid();
        result = await db.rpc("erase_my_account", { p_confirm: email });
        if (!result.error)
          await db.auth.signOut({ scope: "local" }).catch(() => {});
        break;
      case "deleteHome":
      case "transfer":
        if (
          !uuid(home) ||
          typeof name !== "string" ||
          !name ||
          name.length > 60 ||
          (action === "transfer" && !uuid(target))
        )
          return invalid();
        result = await db.rpc("home_lifecycle", {
          p_home: home,
          p_action: action,
          p_confirm: name,
          p_target: action === "transfer" ? target : null,
        });
        if (
          !result.error &&
          action === "deleteHome" &&
          process.env.PHOTO_STORAGE_KEY
        ) {
          try {
            await cleanup(photoServer());
          } catch {
            /* The durable purge queue retries independently. */
          }
        }
        break;
      case "pushKey":
        return reply(200, "", pushPublicKey());
      case "pushFlush":
        if (pushEnvironment() !== "preview") return invalid();
        return reply(200, "", await dispatch(db, null));
      case "pushOn":
      case "pushOff":
      case "pushStatus": {
        try {
          const params = deviceParams(action, user.id, fields);
          const { data, error } = await db.rpc("push_device", params);
          if (error) return reply(400, "Couldn’t update this device.");
          return reply(200, "", {
            active: data,
            preview: pushEnvironment() === "preview",
          });
        } catch {
          return invalid();
        }
      }
      case "policy": {
        if (!uuid(home) || !uuid(target) || !Number.isInteger(version))
          return invalid();
        const { data, error } = await db.rpc("read_policy", {
          p_home: home,
          p_item: target,
          p_version: version,
        });
        if (error || !data)
          return reply(
            403,
            "Policy unavailable. Refresh and check your membership.",
          );
        try {
          return reply(200, "", revealPolicy(home, target, data));
        } catch {
          return reply(503, "Couldn’t unlock this policy in this environment.");
        }
      }
      case "dashboard":
      case "enable":
        if (!uuid(home)) return invalid();
        result = await db.rpc(
          action === "dashboard" ? "due_dashboard" : "enable_rollover",
          { p_home: home },
        );
        break;
      case "read":
        if (!uuid(home) || !uuid(target)) return invalid();
        result = await db.rpc("mark_reminder_read", {
          p_home: home,
          p_notification: target,
        });
        break;
      case "items":
        if (!uuid(home)) return invalid();
        result = await db.rpc("list_items", { p_home: home });
        break;
      case "item": {
        const values = itemValues(change, fields);
        if (
          !uuid(home) ||
          !uuid(target) ||
          !values ||
          !Number.isInteger(version) ||
          version < 0
        )
          return reply(
            400,
            "Check the title, dates and schedule. Use positive amounts or zero with up to two decimal places.",
          );
        if (
          !Number.isSafeInteger(sequence) ||
          sequence < 1 ||
          sequence > 2147483647
        )
          return invalid();
        Object.assign(values, { sequence });
        const insurance = "kind" in values && values.kind === "insurance";
        if (insurance) {
          try {
            const details = insuranceValues(
              home,
              target,
              fields,
              change === "create",
            );
            if (!details)
              return reply(
                400,
                "Check insurer, cover amount, policy number and people covered.",
              );
            Object.assign(values, details);
          } catch {
            return reply(
              503,
              "Insurance encryption isn’t configured. Please try again later.",
            );
          }
        }
        result = await db.rpc(insurance ? "save_insurance" : "change_item", {
          p_home: home,
          p_action: change,
          p_item: target,
          p_version: version,
          p_values: values,
        });
        if (
          !result.error &&
          change === "delete" &&
          process.env.PHOTO_STORAGE_KEY
        ) {
          // Cleanup failure cannot undo the completed deletion. Cron retries it.
          await cleanup(photoServer()).catch(() => {});
        }
        if (insurance && result.error?.code === "PGRST202")
          return reply(
            503,
            "Insurance storage isn’t ready yet. Nothing was saved.",
          );
        break;
      }
      case "list":
        result = await db.rpc("home_list");
        break;
      case "create":
        if (
          typeof name !== "string" ||
          !name.trim() ||
          name.length > 60 ||
          Array.from(name).some(
            (c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127,
          )
        )
          return invalid();
        result = await db.rpc("create_home", { p_name: name.trim() });
        break;
      case "invite":
        if (!uuid(home)) return invalid();
        result = await invite(db, origin, home, email, role);
        break;
      case "accept":
        if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token))
          return invalid();
        result = await db.rpc("accept_invite", { p_token: token });
        break;
      case "manage":
        if (
          !uuid(home) ||
          !uuid(target) ||
          !["Viewer", "Editor", "remove", "revoke"].includes(change)
        )
          return invalid();
        result = await db.rpc("manage_member", {
          p_home: home,
          p_target: target,
          p_action: change,
        });
        break;
      default:
        return invalid();
    }
    if (result.error) {
      const code = result.error.message;
      return reply(
        code === "item_changed"
          ? 409
          : code === "invite_limit"
            ? 429
            : code === "owner_required" || code === "access_denied"
              ? 403
              : 400,
        messages.get(code) ??
          "Couldn’t complete that request. Refresh and try again.",
      );
    }
    return reply(200, "", "data" in result ? result.data : undefined);
  } catch {
    return unavailable();
  }
}
