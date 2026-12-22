import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
test("membership boundaries and single-use family invitations", async () => {
  const db = new PGlite({ extensions: { pgcrypto } });
  const read = (name: string) =>
    readFileSync("supabase/migrations/" + name + ".sql", "utf8");
  const id = (n: number) => "00000000-0000-4000-8000-00000000000" + n;
  async function actor(n: number) {
    await db.exec(
      "reset role;set role authenticated;set request.jwt.claim.sub='" +
        id(n) +
        "'",
    );
  }
  async function value(sql: string, params: string[] = []) {
    return (await db.query<{ v: string }>("select " + sql + " as v", params))
      .rows[0].v;
  }
  const list = () => value("public.home_list()");
  const token = (n: number) => String(n).repeat(64);
  try {
    await db.exec(`create role anon; create role authenticated; create role supabase_auth_admin;
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz);
create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub', true)::uuid$$;`);
    for (let i = 1; i <= 4; i++)
      await db.query(
        "insert into auth.users(id,email,email_confirmed_at) values ($1,$2,$3)",
        [id(i), "member" + i + "@example.com", i === 4 ? null : new Date()],
      );
    await db.exec(read("202612210001_signup"));
    await db.exec(
      "insert into public.blocked_domains values ('mailinator.com')",
    );
    await db.exec(read("202612220001_family_homes"));
    await db.exec("set role anon");
    await expect(list()).rejects.toThrow(/permission denied/);
    await actor(4);
    await expect(list()).rejects.toThrow(/verified_account_required/);
    await actor(1);
    await expect(value("create_home('  ')")).rejects.toThrow();
    const home = await value("create_home('Pune')");
    const invite = (n: number, addr = "member2@example.com", role = "Viewer") =>
      value("invite_member($1,$2,$3,$4)", [home, addr, role, token(n)]);
    const accept = (n: number) => value("accept_invite($1)", [token(n)]);
    const change = (target: string, action: string) =>
      value("manage_member($1,$2,$3)", [home, target, action]);
    expect(await list()).toMatchObject([
      { role: "Owner", members: [{ self: true, role: "Owner" }] },
    ]);
    await expect(change(id(1), "remove")).rejects.toThrow("invalid_change");
    await expect(change(id(1), "Editor")).rejects.toThrow("invalid_change");
    await expect(invite(1, "user@sub.mailinator.com")).rejects.toThrow(
      "invalid_invitation",
    );
    await expect(invite(1, "member2@example.com", "Owner")).rejects.toThrow(
      "invalid_invitation",
    );
    const revoked = await invite(1);
    await expect(invite(2)).rejects.toThrow("already_invited");
    await change(revoked, "revoke");
    await invite(2);
    await db.exec(
      "reset role; update public.invitations set expires_at=now()-interval '1 second'",
    );
    await actor(2);
    await expect(accept(1)).rejects.toThrow("invite_unavailable");
    await expect(accept(2)).rejects.toThrow("invite_unavailable");
    await actor(1);
    await invite(3, "MEMBER2@example.com");
    await actor(3);
    await value("create_home('Delhi')");
    await expect(accept(3)).rejects.toThrow("invite_unavailable");
    await expect(change(id(1), "remove")).rejects.toThrow("owner_required");
    await actor(2);
    expect(await list()).toEqual([]);
    const results = await Promise.allSettled([accept(3), accept(3)]);
    expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    await expect(accept(3)).rejects.toThrow("invite_unavailable");
    expect(await list()).toMatchObject([
      { name: "Pune", role: "Viewer", pending: [] },
    ]);
    await expect(change(id(2), "Editor")).rejects.toThrow("owner_required");
    await expect(
      db.exec("update public.members set role='Owner'"),
    ).rejects.toThrow("permission denied");
    await expect(db.exec("select * from public.invitations")).rejects.toThrow(
      "permission denied",
    );
    await actor(1);
    await change(id(2), "Editor");
    await actor(2);
    expect(await list()).toMatchObject([{ role: "Editor" }]);
    await expect(invite(4, "a@example.com")).rejects.toThrow("owner_required");
    await expect(change(id(1), "remove")).rejects.toThrow("owner_required");
    await actor(1);
    await change(id(2), "remove");
    await actor(2);
    expect(await list()).toEqual([]);
    await actor(1);
    for (let n = 4; n <= 9; n++) await invite(n, "guest" + n + "@example.com");
    await invite(0, "another@example.com", "Editor");
    await expect(invite(4, "limited@example.com")).rejects.toThrow(
      "invite_limit",
    );
    await db.exec("reset role");
    await expect(
      db.query("delete from auth.users where id=$1", [id(1)]),
    ).rejects.toThrow(/foreign key/);
  } finally {
    await db.close();
  }
});
