import { NextResponse, type NextRequest } from "next/server";
import { sessionClient } from "../../../server/session";
import { safeExcerpt } from "../../../lib/scan";
import { freeConfig, scanExcerpt } from "../../../server/gemini";

const uuid = (v: unknown) =>
  typeof v === "string" &&
  /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
export async function POST(req: NextRequest) {
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  const reply = (status: number, body: unknown) =>
    NextResponse.json(body, { status, headers });
  const retry = () =>
    reply(503, { message: "Try again later or enter it by hand." });
  if (
    req.headers.get("origin") !==
      req.nextUrl.protocol + "//" + req.headers.get("host") ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return reply(403, {});
  const length = Number(req.headers.get("content-length"));
  if (!length || length > 1024) return reply(400, {});
  const { action, home, key, consent, excerpt } =
    (await req.json().catch(() => null)) ?? {};
  if (!uuid(home) || !["status", "scan"].includes(action))
    return reply(400, {});
  if (
    action === "scan" &&
    (!uuid(key) || consent !== true || !safeExcerpt(excerpt))
  )
    return reply(400, {});
  const config = freeConfig();
  if (!config)
    return action === "status" ? reply(200, { enabled: false }) : retry();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishable) return retry();
  try {
    const db = await sessionClient(
      url,
      publishable,
      req.nextUrl.protocol === "https:",
      headers,
    );
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user?.email_confirmed_at) return reply(401, {});
    const rpc = (operation: string, usage: unknown = null) =>
      db.rpc("bill_scan", {
        p_home: home,
        p_action: operation,
        p_key: action === "status" ? null : key,
        p_token: config.token,
        p_usage: usage,
      });
    const { data: remaining, error } = await rpc(
      action === "status" ? "status" : "dispatch",
    );
    if (error) {
      if (error.message === "access_denied") return reply(403, {});
      if (error.message === "scan_replayed") return reply(409, {});
      if (["scan_limit", "budget_limit"].includes(error.message))
        return reply(429, { message: "Try again later or enter it by hand." });
      return retry();
    }
    if (!Number.isInteger(remaining)) return retry();
    if (action === "status") return reply(200, { enabled: true, remaining });
    const result = await scanExcerpt(excerpt, config.key);
    const settled = await rpc("settle", result.usage);
    if (settled.error) return retry();
    if (result.retryAfter) {
      headers.set("Retry-After", String(result.retryAfter));
      return reply(429, { message: "Try again later or enter it by hand." });
    }
    return result.draft
      ? reply(200, { draft: result.draft, remaining })
      : retry();
  } catch {
    return retry();
  }
}
