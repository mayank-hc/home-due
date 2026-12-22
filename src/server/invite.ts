import { randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import type { SupabaseClient } from "@supabase/supabase-js";

function inviteOrigin(origin: string) {
  if (process.env.VERCEL_ENV === "production")
    return "https://homedue.hostingcultures.com";
  const preview = process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;
  if (
    process.env.VERCEL_ENV === "preview" &&
    preview &&
    /^[a-z0-9-]+\.vercel\.app$/i.test(preview)
  )
    return "https://" + preview;
  if (
    !process.env.VERCEL_ENV &&
    /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
  )
    return origin;
}

export async function invite(
  db: SupabaseClient,
  origin: string,
  home: string,
  email: string,
  role: string,
) {
  const pass = process.env.RESEND_API_KEY;
  const base = inviteOrigin(origin);
  if (
    typeof email !== "string" ||
    email.length > 254 ||
    !/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(email) ||
    !["Viewer", "Editor"].includes(role)
  )
    return { error: { message: "invalid_invitation" } };
  if (!pass || !base) return { error: { message: "mail_config" } };
  const token = randomBytes(32).toString("hex");
  const { data, error } = await db.rpc("invite_member", {
    p_home: home,
    p_email: email,
    p_role: role,
    p_token: token,
  });
  if (error) return { error };
  try {
    const smtp = nodemailer.createTransport({
      host: "smtp.resend.com",
      port: 465,
      secure: true,
      auth: { user: "resend", pass },
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 12000,
    });
    await smtp.sendMail({
      from: "HomeDue <no-reply@homedue.hostingcultures.com>",
      to: email,
      subject: "Your HomeDue family invitation",
      text: [
        "You’ve been invited to join a home as a " + role + ".",
        "Open the link below and sign in with this email address. If you’re new, create and verify your account first. Choose Accept invitation to join.",
        base + "/#invite=" + token,
        "This invitation expires in 48 hours. Your email will be visible to the owner. If you weren’t expecting this, ignore this email.",
      ].join("\n\n"),
    });
    return { error: null };
  } catch {
    await db.rpc("manage_member", {
      p_home: home,
      p_target: data,
      p_action: "revoke",
    });
    return { error: { message: "mail_failed" } };
  }
}
