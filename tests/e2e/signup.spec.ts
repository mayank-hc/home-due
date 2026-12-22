import { expect, test } from "@playwright/test";
test("mobile signup, block, invalid code, resend and verify", async ({
  page,
}) => {
  const email = "pilot@example.com";
  const user = { id: "pilot", email, identities: [{}] };
  let resent = false;
  await page.route("http://127.0.0.1:3110/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const body = req.postDataJSON();
    if (path.endsWith("/signup") && body.email.endsWith("mailinator.com"))
      return route.fulfill({
        status: 403,
        json: { msg: "Please use a permanent email address." },
      });
    if (path.endsWith("/signup")) return route.fulfill({ json: user });
    if (path.endsWith("/resend")) {
      resent = true;
      return route.fulfill({ json: {} });
    }
    if (path.endsWith("/verify")) {
      expect(body.type).toBe("email");
      if (body.token !== "12345678")
        return route.fulfill({
          status: 403,
          json: { msg: "expired", error_code: "otp_expired" },
        });
      return route.fulfill({
        json: {
          user: { ...user, email_confirmed_at: new Date().toISOString() },
          access_token: "test",
          refresh_token: "test",
          expires_in: 3600,
          token_type: "bearer",
        },
      });
    }
    if (path.endsWith("/logout")) return route.fulfill({ status: 204 });
    return route.abort();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Create account" }).click();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByLabel("Email address").fill("test@mailinator.com");
  await page.getByLabel("Password", { exact: true }).fill("synthetic-only");
  await page.getByRole("button", { name: /Send verification/ }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "permanent",
  );
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: /Send verification/ }).click();
  await page.getByLabel("Verification code").fill("00000000");
  await page.getByRole("button", { name: /Verify email/ }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "expired",
  );
  await page.getByText("Resend code").click();
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "new code",
  );
  expect(resent).toBe(true);
  await page.getByLabel("Verification code").fill("12345678");
  await page.getByRole("button", { name: /Verify email/ }).click();
  await expect(
    page.getByRole("heading", { name: "Email verified" }),
  ).toBeVisible();
});
