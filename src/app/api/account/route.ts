import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  const reply = (status: number, message: string, email?: string) =>
    NextResponse.json({ message, email }, { status, headers });
  const origin = request.headers.get("origin");
  const secure = request.nextUrl.protocol === "https:";
  if (
    !origin ||
    origin !== request.nextUrl.protocol + "//" + request.headers.get("host") ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return reply(403, "Request refused.");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const unavailable = () =>
    reply(503, "Account access is temporarily unavailable. Please try again.");
  if (!url || !key) return unavailable();
  const input = await request.json().catch(() => null);
  if (!input || typeof input.action !== "string")
    return reply(400, "Invalid request.");
  const { action, password, code } = input;
  const email =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const limited = () => reply(429, "Please wait a minute before trying again.");
  const invalid = () =>
    reply(
      401,
      "Check your email and password, and make sure your email is verified.",
    );
  if (!["session", "logout", "signin", "recover", "reset"].includes(action))
    return reply(400, "Unknown action.");
  if (
    !["session", "logout"].includes(action) &&
    (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254)
  )
    return reply(400, "Enter a valid email address.");
  if (
    ["signin", "reset"].includes(action) &&
    (typeof password !== "string" ||
      password.length < 10 ||
      password.length > 72)
  )
    return reply(400, "Use a password with 10 to 72 characters.");
  try {
    if (action === "recover" || action === "reset") {
      // Recovery credentials never enter the normal browser session.
      const { auth } = createClient(url, key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });
      if (action === "recover") {
        const { error } = await auth.resetPasswordForEmail(email);
        if (error?.status === 429) return limited();
        if (error && (!error.status || error.status >= 500))
          return unavailable();
        return reply(
          200,
          "If this email has an account, a reset code is on its way.",
        );
      }
      if (typeof code !== "string" || !/^\d{8}$/.test(code))
        return reply(400, "Enter the eight-digit code.");
      const verified = await auth.verifyOtp({
        type: "recovery",
        email,
        token: code,
      });
      if (verified.error?.status === 429) return limited();
      if (verified.error || !verified.data.session)
        return reply(
          400,
          "That code is invalid or expired. Request another code.",
        );
      try {
        const { error } = await auth.updateUser({ password });
        if (error)
          return reply(
            400,
            "Couldn’t set that password. Request a new code and use a different password.",
          );
        return reply(200, "Password updated. Sign in with your new password.");
      } finally {
        await auth.signOut({ scope: "local" });
      }
    }
    const jar = await cookies();
    const { auth } = createServerClient(url, key, {
      cookies: {
        getAll: () => jar.getAll(),
        setAll(changes, extra) {
          for (const [name, value] of Object.entries(extra ?? {}))
            headers.set(name, value);
          for (const { name, value, options } of changes)
            jar.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: "lax",
              secure,
              path: "/",
            });
        },
      },
    });
    if (action === "logout") {
      const { error } = await auth.signOut({ scope: "local" });
      return error ? unavailable() : reply(200, "Signed out on this device.");
    }
    if (action === "signin") {
      const { data, error } = await auth.signInWithPassword({
        email,
        password,
      });
      if (error?.status === 429) return limited();
      if (error)
        return error.status && error.status < 500 ? invalid() : unavailable();
      if (!data.user.email_confirmed_at || !data.user.email) {
        await auth.signOut({ scope: "local" });
        return invalid();
      }
      return reply(200, "Signed in.", data.user.email);
    }
    const { data, error } = await auth.getUser();
    if (error?.status && error.status >= 500) return unavailable();
    return reply(
      200,
      "",
      data.user?.email_confirmed_at ? data.user.email : undefined,
    );
  } catch {
    return unavailable();
  }
}
