import { afterEach, expect, test, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import { invite } from "../src/server/invite";

vi.mock("nodemailer", () => ({ default: { createTransport: vi.fn() } }));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
test("only authorized, single-recipient invitations reach SMTP and failures revoke", async () => {
  const sendMail = vi.fn();
  vi.mocked(nodemailer.createTransport).mockReturnValue({
    sendMail,
  } as unknown as ReturnType<typeof nodemailer.createTransport>);
  const rpc = vi.fn().mockResolvedValue({ data: "invitation", error: null });
  const send = (email = "guest+test@example.com") =>
    invite(
      { rpc } as unknown as SupabaseClient,
      "https://untrusted.invalid",
      "home",
      email,
      "Viewer",
    );
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("RESEND_API_KEY", "");
  expect((await send()).error?.message).toBe("mail_config");
  vi.stubEnv("RESEND_API_KEY", "fixture");
  await send("one@example.com,two@example.com");
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValueOnce({ error: { message: "owner_required" } });
  expect((await send()).error?.message).toBe("owner_required");
  expect(sendMail).not.toHaveBeenCalled();
  expect(await send()).toEqual({ error: null });
  const token = rpc.mock.calls[1][1].p_token;
  expect(token).toMatch(/^[a-f0-9]{64}$/);
  expect(sendMail.mock.calls[0][0].text).toContain(
    "https://homedue.hostingcultures.com/#invite=" + token,
  );
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_BRANCH_URL", "family.vercel.app");
  sendMail.mockRejectedValueOnce(new Error("mock failure"));
  expect((await send()).error?.message).toBe("mail_failed");
  expect(sendMail.mock.calls[1][0].text).toContain(
    "https://family.vercel.app/#invite=",
  );
  expect(rpc).toHaveBeenLastCalledWith("manage_member", {
    p_home: "home",
    p_target: "invitation",
    p_action: "revoke",
  });
});
