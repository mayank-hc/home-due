import { type NextRequest, NextResponse } from "next/server";
import { sessionClient } from "../../../server/session";
import { invite } from "../../../server/invite";
import { itemValues } from "../../../lib/items";

const messages = new Map(
  Object.entries({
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
      fields,
    } = (await request.json().catch(() => null)) ?? {};
    const invalid = () => reply(400, "Check your details and try again.");
    let result;
    switch (action) {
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
        result = await db.rpc("change_item", {
          p_home: home,
          p_action: change,
          p_item: target,
          p_version: version,
          p_values: values,
        });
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
