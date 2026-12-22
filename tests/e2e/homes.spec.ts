import { expect, test } from "@playwright/test";
test("reject anonymous and foreign household requests", async ({
  request,
  baseURL,
}) => {
  for (const [origin, status] of [
    [baseURL!, 401],
    ["https://other.invalid", 403],
  ] as const) {
    const res = await request.post("/api/homes", {
      headers: { origin },
      data: { action: "list" },
    });
    expect(res.status()).toBe(status);
    expect(res.headers()["cache-control"]).toContain("no-store");
  }
});
test("two sessions see shared home and refresh after role change and removal", async ({
  page,
  browser,
}) => {
  const guest = await browser.newPage();
  const token = "a".repeat(64);
  let created = false,
    pending = false,
    role = "";
  for (const current of [page, guest]) {
    const owner = current === page;
    await current.route("**/api/account", (r) =>
      r.fulfill({
        json: { email: owner ? "owner@example.com" : "guest@example.com" },
      }),
    );
    await current.route("**/api/homes", (r) => {
      const {
        action,
        change,
        name,
        email,
        token: link,
      } = r.request().postDataJSON();
      if (action === "dashboard")
        return r.fulfill({
          json: { data: { items: [], reminders: [], enabled: false } },
        });
      if (action === "create") created = name === "Pune";
      if (action === "invite") pending = email === "guest@example.com";
      if (action === "accept") {
        if (!pending || owner || link !== token)
          return r.fulfill({
            status: 400,
            json: { message: "Invitation unavailable" },
          });
        pending = false;
        role = "Viewer";
      }
      if (action === "manage") role = change === "remove" ? "" : change;
      const members = [
        { id: "1", role: "Owner", self: owner, label: "owner@example.com" },
      ];
      if (role)
        members.push({
          id: "2",
          role,
          self: !owner,
          label: "guest@example.com",
        });
      const data =
        action === "list"
          ? created && (owner || role)
            ? [
                {
                  id: "h",
                  name: "Pune",
                  role: owner ? "Owner" : role,
                  members,
                  pending: pending
                    ? [
                        {
                          id: "i",
                          role: "Viewer",
                          hint: "g***@example.com",
                          expires: "2027-01-03",
                        },
                      ]
                    : [],
                },
              ]
            : []
          : "h";
      return r.fulfill({ json: { data } });
    });
  }
  await page.goto("/");
  await page.getByLabel("Home name").fill("Pune");
  await page.getByText("Create home", { exact: true }).click();
  await page.getByLabel("Family member’s email").fill("guest@example.com");
  await page.getByText("Send invitation").click();
  await expect(page.getByText("Revoke")).toBeVisible();
  const link = "/#invite=" + token;
  await guest.goto(link);
  await expect(guest.getByText("Accept invitation")).toBeVisible();
  expect(role).toBe("");
  await guest.getByText("Accept invitation").click();
  await expect(guest.getByText("No due dates yet.")).toBeVisible();
  await expect(guest.getByText("Invite family")).toHaveCount(0);
  await guest.goto(link);
  await guest.getByText("Accept invitation").click();
  await expect(guest.locator("main").getByRole("alert")).toContainText(
    "unavailable",
  );
  await guest.getByText("Dismiss").click();
  await page.getByText("Refresh").click();
  await page.getByLabel("Role for guest@example.com").selectOption("Editor");
  await expect(page.getByRole("status")).toContainText("updated");
  await guest.getByText("Refresh").click();
  await expect(guest.getByText("Editor").first()).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page.getByText("Remove").click();
  await expect(page.getByText("Remove")).toHaveCount(0);
  await guest.getByText("Refresh").click();
  await expect(guest.getByLabel("Home name")).toBeVisible();
  await guest.close();
});
