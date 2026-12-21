import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
test("the database hook enforces signup even without the web client", async () => {
  const db = new PGlite();
  const read = (file: string) => readFileSync("supabase/" + file, "utf8");
  await db.exec(
    "create role anon; create role authenticated; create role supabase_auth_admin;",
  );
  await db.exec(read("migrations/202612210001_signup.sql"));
  const check = async (email: string) => {
    const { rows } = await db.query<{
      result: { error?: { http_code: number } };
    }>("select public.check_signup_domain($1::jsonb) result", [
      JSON.stringify({ user: { email } }),
    ]);
    return rows[0].result.error?.http_code ?? 200;
  };
  try {
    expect(await check("ok@example.com")).toBe(503);
    await db.exec(read("seed.sql"));
    await db.exec("set role supabase_auth_admin");
    for (const address of [
      "a@MAILINATOR.COM",
      "a@x.y.mailinator.com",
      "a@10minutemail.com",
      "a@yopmail.com",
    ])
      expect(await check(address), address).toBe(403);
    expect(await check("malformed")).toBe(400);
    expect(await check("a@mailinator.com.")).toBe(400);
    expect(await check("a@homedue-test-mailinator.com")).toBe(200);
    expect(await check("a+tag@gmail.com")).toBe(200);
    for (const role of ["anon", "authenticated"]) {
      await db.exec("reset role; set role " + role);
      await expect(check("a@gmail.com")).rejects.toThrow(/permission denied/);
      await expect(
        db.exec("delete from public.blocked_domains"),
      ).rejects.toThrow(/permission denied/);
    }
  } finally {
    await db.close();
  }
});
