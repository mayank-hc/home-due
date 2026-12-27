import { createServer } from "node:http";
import { expect, test } from "@playwright/test";
import { itemDatabase } from "../item-db";
import { todayIST } from "../../src/lib/items";

test("manual household dates across roles with real routes and embedded Postgres", async ({
  page,
}) => {
  test.setTimeout(210000);
  page.setDefaultTimeout(10000);
  const { db, value, id, actor } = await itemDatabase();
  // Auth, Storage and PostgREST transport are simulated. Run each RPC under its caller's identity.
  let queue = Promise.resolve();
  const objects = new Map<string, Buffer>();
  const server = createServer(async (req, res) => {
    if (req.url?.startsWith("/storage/v1/object/")) {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk);
      const bytes = Buffer.concat(chunks);
      const key = req.url.split("?")[0].split("/").pop()!;
      if (req.method === "GET") {
        const file = objects.get(key);
        res.writeHead(file ? 200 : 404, { "Content-Type": "image/jpeg" });
        res.end(file);
        return;
      }
      if (req.method === "POST") objects.set(key, bytes);
      if (req.method === "DELETE")
        for (const name of JSON.parse(bytes.toString()).prefixes)
          objects.delete(name);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(req.method === "DELETE" ? "[]" : "{}");
      return;
    }
    let text = "";
    for await (const chunk of req) text += chunk;
    const body = JSON.parse(text || "{}");
    const n = Number(
      (body.email || req.headers.authorization || "").match(/\d/)?.[0],
    );
    const send = (data: unknown, status = 200) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    const user = {
      id: id(n),
      email: "member" + n + "@example.com",
      email_confirmed_at: "2026-01-01T00:00:00Z",
    };
    switch (req.url?.split("?")[0]) {
      case "/auth/v1/token":
        return send({
          access_token: "fixture" + n,
          refresh_token: "refresh",
          expires_in: 3600,
          token_type: "bearer",
          user,
        });
      case "/auth/v1/user":
        return send(user);
      case "/auth/v1/logout":
        return send(null, 204);
    }
    queue = queue
      .then(async () => {
        if (req.headers.apikey === "fixture-storage")
          await db.exec("reset role;set role service_role");
        else await actor(n);
        switch (req.url?.split("?")[0]) {
          case "/rest/v1/rpc/photo_ticket":
            return send(await value("photo_ticket($1)", [body.p_user]));
          case "/rest/v1/rpc/photo_action":
            return send(
              await value("photo_action($1,$2,$3,$4,$5,$6,$7)", [
                body.p_ticket,
                body.p_action,
                body.p_home,
                body.p_item,
                body.p_seq,
                body.p_photo,
                body.p_bytes,
              ]),
            );
          case "/rest/v1/rpc/photo_cleanup":
            return send(await value("photo_cleanup($1)", [body.p_done]));
          case "/rest/v1/rpc/home_lifecycle":
            await value("home_lifecycle($1,$2,$3,$4)", [
              body.p_home,
              body.p_action,
              body.p_confirm,
              body.p_target,
            ]);
            return send(null, 204);
          case "/rest/v1/rpc/erase_my_account":
            await value("erase_my_account($1)", [body.p_confirm]);
            return send(null, 204);
          case "/rest/v1/rpc/home_list":
            return send(await value("home_list()"));
          case "/rest/v1/rpc/due_dashboard":
            return send(await value("due_dashboard($1)", [body.p_home]));
          case "/rest/v1/rpc/enable_rollover":
            await value("enable_rollover($1)", [body.p_home]);
            return send(null, 204);
          case "/rest/v1/rpc/mark_reminder_read":
            await value("mark_reminder_read($1,$2)", [
              body.p_home,
              body.p_notification,
            ]);
            return send(null, 204);
          case "/rest/v1/rpc/list_items":
            return send(await value("list_items($1)", [body.p_home]));
          case "/rest/v1/rpc/read_policy":
            return send(
              await value("read_policy($1,$2,$3)", [
                body.p_home,
                body.p_item,
                String(body.p_version),
              ]),
            );
          case "/rest/v1/rpc/save_insurance":
          case "/rest/v1/rpc/change_item":
            await value(
              req.url?.startsWith("/rest/v1/rpc/save_insurance")
                ? "save_insurance($1,$2,$3,$4,$5)"
                : "change_item($1,$2,$3,$4,$5)",
              [
                body.p_home,
                body.p_action,
                body.p_item,
                String(body.p_version),
                JSON.stringify(body.p_values),
              ],
            );
            return send(null, 204);
          default:
            return send({}, 400);
        }
      })
      .catch(() => send({ message: "invalid_item" }, 400));
  });
  await new Promise<void>((resolve, reject) =>
    server.on("error", reject).listen(3110, "127.0.0.1", resolve),
  );
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  async function login(n: number) {
    await field("Email address").fill("member" + n + "@example.com");
    await field("Password").fill("synthetic-test");
    await button("Sign in").click();
    await expect(page.getByRole("heading", { name: "Pune" })).toBeVisible();
  }
  try {
    await page.goto("/");
    await login(2);
    for (const name of ["Add item", "Scan bill"]) {
      await button(name).focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(button(name)).toBeFocused();
    }
    // Render a fictional invoice as both a raster and a PDF. Run real local
    // workers and fail if the scanner posts data when both fields are found.
    const sample = await page.context().newPage();
    await sample.setViewportSize({ width: 1050, height: 410 });
    await sample.setContent(
      '<body style="padding:35px;font:42px/1.8 Arial;background:white;color:black">Electricity Bill<br>Biller: Example Power<br>Amount Due: 1250.50<br>Due Date: 25/12/2030</body>',
    );
    const fixtures = [
      {
        name: "bill.png",
        mimeType: "image/png",
        buffer: await sample.screenshot(),
      },
      {
        name: "bill.pdf",
        mimeType: "application/pdf",
        buffer: await sample.pdf({ width: "1050px", height: "410px" }),
      },
    ];
    await sample.close();
    const sent: string[] = [];
    page.on("request", (r) => {
      if (
        r.url().includes("/api/scan") ||
        r.url().includes("generativelanguage.googleapis.com")
      )
        sent.push(r.url());
    });
    for (const fixture of fixtures) {
      await button("Scan bill").click();
      await field("Choose bill or receipt").setInputFiles(fixture);
      await expect(button("Review and edit")).toBeVisible({ timeout: 45000 });
      await button("Review and edit").click();
      await expect(field("Due date")).toHaveValue("2030-12-25");
      await expect(field("Amount (₹, optional)")).toHaveValue("1250.50");
      await field("Title").fill("Corrected bill");
      await button("Cancel").click();
      await expect(page.getByRole("article")).toHaveCount(0);
    }
    expect(sent).toEqual([]);
    for (let i = 0; i < 11; i++) {
      await button("Add item").click();
      await page
        .getByRole("combobox", { name: "Category" })
        .selectOption(
          ["service", "warranty", "document", "insurance", "bill"][i % 5],
        );
      await field("Title").fill("Entry " + i);
      if (i % 5 === 3) {
        await field("Renewal date").fill(i === 3 ? todayIST() : "2000-01-01");
        await field("Premium (₹, optional)").fill("71000");
        await field("Insurer").fill("Sample Insurance");
        await field("Cover amount (₹)").fill("500000");
        await field("Policy number").fill("DEMO-" + i);
        await field("People covered").fill("Fictional family");
      } else {
        await field("Due date").fill("2099-03-01");
        await field("Amount (₹, optional)").fill("700.05");
      }
      if (i === 0) {
        await page
          .getByRole("combobox", { name: "Schedule" })
          .selectOption("months");
        await field("Every (in months)").fill("3");
      }
      await button("Save item").click();
      await expect(page.getByRole("article")).toHaveCount(i + 1);
    }
    const item = page
      .getByRole("article")
      .filter({ hasText: "Every 3 months" });
    const policy = page.getByRole("article").filter({ hasText: "Entry 3" });
    await expect(page.getByText("₹71,000", { exact: true })).toBeVisible();
    await expect(page.getByText("Overdue · 1")).toBeVisible();
    await expect(policy).toContainText("₹5,00,000");
    await expect(policy).not.toContainText("DEMO-3");
    await expect(button("Delete")).toHaveCount(0);
    const warranty = page
      .getByRole("article")
      .filter({ hasText: "Entry 1", hasNotText: "Entry 10" });
    await warranty.getByText("Warranty photos").click();
    await field("Choose warranty photo").setInputFiles("public/home-192.png");
    await warranty.getByRole("checkbox").check();
    await button("Save photo").click();
    await expect(button("Open photo 1")).toBeVisible();
    await expect(button("Remove photo 1")).toHaveCount(0);
    expect(objects.size).toBe(1);
    await item.getByText("Edit", { exact: true }).click();
    await field("Title").fill("RO visit");
    await button("Save item").click();
    await expect(item).toContainText("RO visit");
    await item.getByText("Mark done").click();
    await field("Amount paid (₹, optional)").fill("650");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Mark done" })
      .click();
    await expect(item).toContainText("Paid ₹650");
    await expect(item).toContainText("₹700.05");
    await button("Sign out").click();
    await login(3);
    await expect(item).toContainText("RO visit");
    await expect(page.getByText("₹650", { exact: true })).toBeVisible();
    await warranty.getByText("Warranty photos").click();
    await button("Open photo 1").click();
    await expect(warranty.getByRole("img")).toBeVisible();
    await expect(button("Save photo")).toHaveCount(0);
    await expect(button("Remove photo 1")).toHaveCount(0);
    await policy.getByText("Reveal details").click();
    await expect(policy).toContainText("DEMO-3");
    await expect(policy).toContainText("Fictional family");
    await policy.getByText("Hide details").click();
    await expect(policy).not.toContainText("DEMO-3");
    for (const name of ["Edit", "Mark done", "Add item", "Delete", "Scan bill"])
      await expect(button(name)).toHaveCount(0);
    await button("Sign out").click();
    await login(1);
    await warranty.getByText("Warranty photos").click();
    page.once("dialog", (dialog) => dialog.accept());
    await button("Remove photo 1").click();
    await expect(warranty.getByText("Photo removed.")).toBeVisible();
    expect(objects.size).toBe(0);
    await item.getByText("Delete").click();
    await button("Delete item").click();
    await expect(page.getByRole("article")).toHaveCount(10);
    await page.reload();
    await expect(page.getByRole("article")).toHaveCount(10);
    await button("Enable rollover").click();
    await expect(page.getByText("My reminders · 1 unread")).toBeVisible();
    await button("Mark read").click();
    await expect(page.getByText("My reminders · 0 unread")).toBeVisible();
    const series = page
      .getByRole("article")
      .filter({ hasText: "Entry 1", hasNotText: "Entry 10" });
    await series.getByText("Edit", { exact: true }).click();
    await page
      .getByRole("combobox", { name: "Schedule" })
      .selectOption("years");
    await button("Save item").click();
    await expect(series).toContainText("Every 1 year");
    await series.getByText("Mark done").click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Mark done" })
      .click();
    await expect(series).toHaveCount(2);
    await expect(
      series.filter({ hasText: "estimate" }).locator("time"),
    ).toHaveAttribute("datetime", "2100-03-01");
    await page.reload();
    await expect(page.getByText("My reminders · 0 unread")).toBeVisible();
    await button("Sign out").click();
    await login(3);
    await expect(button("Mark read")).toBeVisible();
    const download = page.waitForEvent("download");
    await policy.getByText("Add to calendar").click();
    const file = await download;
    expect(file.suggestedFilename()).toBe("homedue-" + todayIST() + ".ics");
    const stream = await file.createReadStream();
    let contents = "";
    for await (const chunk of stream) contents += chunk;
    expect(contents).toContain(
      "DTSTART;VALUE=DATE:" + todayIST().replaceAll("-", ""),
    );
    expect(contents).not.toMatch(/Entry|DEMO|Insurance|71000/);
    await page.evaluate(() => {
      Object.defineProperty(Notification, "requestPermission", {
        value: async () => "denied",
      });
    });
    await button("Enable device alerts").click();
    await expect(page.getByText(/Notifications are off/)).toBeVisible();
    await expect(button("Mark read")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const settings = page.getByText("Home and account settings", {
      exact: true,
    });
    await settings.click();
    await expect(button("Delete home")).toHaveCount(0);
    await button("Sign out").click();
    await login(1);
    await settings.click();
    await button("Delete account").click();
    await expect(
      page.getByText(/Transfer ownership or delete each home/),
    ).toBeVisible();
    await button("Cancel").click();
    await button("Transfer ownership").click();
    await page.getByLabel("New Owner").selectOption(id(2));
    await field("Confirm home name").fill("Pune");
    await button("Confirm transfer").click();
    await expect(page.getByText(/Ownership transferred/)).toBeVisible();
    await button("Sign out").click();
    await login(2);
    await settings.click();
    await button("Delete home").click();
    await field("Confirm home name").fill("Other");
    await expect(button("Permanently delete home")).toBeDisabled();
    await field("Confirm home name").fill("Pune");
    await button("Permanently delete home").click();
    await expect(button("Create home")).toBeVisible();
    await settings.click();
    await button("Delete account").click();
    await field("Confirm email").fill("member2@example.com");
    await button("Permanently delete account").click();
    await expect(button("Sign in")).toBeVisible();
  } finally {
    server.closeAllConnections();
    server.close();
    await queue;
    await db.close();
  }
});
