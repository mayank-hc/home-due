import { createServer } from "node:http";
import { expect, test } from "@playwright/test";

const email = "member@example.com";
const user = {
  id: "member",
  email,
  email_confirmed_at: "2026-12-01T00:00:00Z",
};
const session = {
  access_token: "fixture",
  refresh_token: "fixture-refresh",
  expires_in: 3600,
  token_type: "bearer",
  user,
};
let password = "original-fixture";
let sent = false;
let homeName = "";
const server = createServer(async (req, res) => {
  let data = "";
  for await (const chunk of req) data += chunk;
  const body = JSON.parse(data || "{}");
  const send = (value: unknown, status = 200) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(value));
  };
  const path = req.url?.split("?")[0];
  switch (path) {
    case "/rest/v1/rpc/home_list":
      return send(
        homeName
          ? [
              {
                id: "home",
                name: homeName,
                role: "Owner",
                members: [
                  { id: user.id, self: true, role: "Owner", label: email },
                ],
                pending: [],
              },
            ]
          : [],
      );
    case "/rest/v1/rpc/create_home":
      if (req.headers.authorization !== "Bearer fixture") return send({}, 401);
      homeName = body.p_name;
      return send("home");
    case "/auth/v1/token":
      if (body.email === "pending@example.com")
        return send({ msg: "Email not confirmed" }, 400);
      if (body.email !== email || body.password !== password)
        return send({ msg: "Invalid credentials" }, 400);
      return send(session);
    case "/auth/v1/recover":
      if (body.email === "limited@example.com")
        return send({ msg: "Slow down" }, 429);
      sent = body.email === email;
      return send({});
    case "/auth/v1/verify":
      if (
        !sent ||
        body.type !== "recovery" ||
        body.email !== email ||
        body.token !== "87654321"
      )
        return send({ msg: "expired" }, 403);
      sent = false;
      return send(session);
    case "/auth/v1/user":
      if (req.headers.authorization !== "Bearer fixture")
        return send({ msg: "invalid" }, 401);
      if (req.method === "PUT") password = body.password;
      return send(user);
    case "/auth/v1/logout":
      return send(null, 204);
    default:
      return send({ msg: "unexpected request" }, 400);
  }
});
test.beforeAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.on("error", reject).listen(3110, "127.0.0.1", resolve),
  );
});
test.afterAll(() => {
  server.closeAllConnections();
  server.close();
});
test("recover, reject old password, persist verified session and sign out", async ({
  page,
  context,
}) => {
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const alert = page.locator('form [role="alert"]');
  await field("Email address").fill("pending@example.com");
  await field("Password").fill("original-fixture");
  await button("Sign in").click();
  await expect(alert).toContainText("verified");
  await button("Forgot password?").click();
  await field("Email address").fill("limited@example.com");
  await button("Send reset code").click();
  await expect(alert).toContainText("wait");
  await field("Email address").fill(email);
  await button("Send reset code").click();
  await field("Reset code").fill("00000000");
  await field("New password").fill("new-fixture-password");
  await field("Confirm new password").fill("wrong-password");
  await button("Update password").click();
  await expect(alert).toContainText("don’t match");
  await field("Confirm new password").fill("new-fixture-password");
  await button("Update password").click();
  await expect(alert).toContainText("invalid or expired");
  await button("Resend code").click();
  await expect(page.getByRole("status")).toContainText("new code");
  await field("Reset code").fill("87654321");
  await button("Update password").click();
  await expect(page.getByRole("status")).toContainText("Password updated");
  expect(
    (await context.cookies()).filter((c) => c.name.startsWith("sb-")),
  ).toHaveLength(0);
  await field("Password").fill("original-fixture");
  await button("Sign in").click();
  await expect(alert).toContainText("verified");
  await field("Password").fill("new-fixture-password");
  await button("Sign in").click();
  await expect(button("Sign out")).toBeVisible();
  expect(
    (await context.cookies()).some(
      (c) => c.name.startsWith("sb-") && c.httpOnly && c.sameSite === "Lax",
    ),
  ).toBeTruthy();
  await page.reload();
  await expect(page.getByText(email)).toBeVisible();
  await field("Home name").fill("  Test household  ");
  await button("Create home").click();
  await expect(
    page.getByRole("heading", { name: "Test household", exact: true }),
  ).toBeVisible();
  await button("Sign out").click();
  await expect(page.getByRole("status")).toContainText("Signed out");
  await page.reload();
  await expect(button("Sign in")).toBeVisible();
});
test("reject foreign origins, invalid resets and unsupported account actions", async ({
  request,
  baseURL,
}) => {
  for (const [origin, action, status] of [
    ["https://elsewhere.invalid", "logout", 403],
    [baseURL!, "reset", 400],
    [baseURL!, "change-email", 400],
  ] as const) {
    const res = await request.post("/api/account", {
      headers: { origin },
      data: { action, email, password: "mock-password", code: "abc" },
    });
    expect(res.status()).toBe(status);
    expect(res.headers()["cache-control"]).toContain("no-store");
  }
});
