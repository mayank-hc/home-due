import { expect, test, type Page } from "@playwright/test";

async function gallery(page: Page) {
  let removed = false;
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/account", (route) =>
    route.fulfill({ json: { email: "viewer@example.com" } }),
  );
  await page.route("**/api/homes", (route) => {
    const data =
      route.request().postDataJSON().action === "list"
        ? [
            {
              id: "home",
              name: "Test",
              role: "Viewer",
              members: [],
              pending: [],
            },
          ]
        : {
            enabled: false,
            reminders: [],
            items: [
              {
                id: "bill",
                kind: "bill",
                status: "open",
                title: "Receipt",
                version: 1,
                sequence: 1,
                amount: 500,
                due: "2030-01-01",
              },
            ],
          };
    return route.fulfill({ json: { data } });
  });
  await page.route("**/api/photos", async (route) => {
    if (route.request().headers()["x-action"] === "list")
      return route.fulfill({
        json: { data: removed ? [] : [{ id: "photo", bytes: 200 }] },
      });
    await gate;
    await route.fulfill({
      path: "public/home-192.png",
      contentType: "image/png",
    });
  });
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Receipt photos").click();
  return {
    button,
    release,
    remove: () => {
      removed = true;
    },
  };
}

test("a delayed photo cannot reopen after focus is lost", async ({ page }) => {
  const { button, release } = await gallery(page);
  const pending = page.waitForRequest(
    (r) => r.headers()["x-action"] === "open",
  );
  await button("Open photo 1").click();
  await pending;
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  release();
  await expect(button("Open photo 1")).toBeEnabled();
  await expect(page.getByAltText("Receipt photo")).toHaveCount(0);
  await button("Open photo 1").click();
  await expect(page.getByAltText("Receipt photo")).toBeVisible();
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(page.getByAltText("Receipt photo")).toHaveCount(0);
});

test("Refresh drops removed images even with unchanged item version", async ({
  page,
}) => {
  const { button, release, remove } = await gallery(page);
  release();
  await button("Open photo 1").click();
  await expect(page.getByAltText("Receipt photo")).toBeVisible();
  remove();
  await button("Refresh").click();
  await expect(page.getByAltText("Receipt photo")).toHaveCount(0);
  await button("Receipt photos").click();
  await expect(page.getByText("No photos yet.")).toBeVisible();
  await expect(button("Open photo 1")).toHaveCount(0);
});
