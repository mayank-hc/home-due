import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync } from "node:fs";
export async function itemDatabase() {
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
  await db.exec(`create role service_role;create role anon; create role authenticated; create role supabase_auth_admin;
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz);
create function auth.uid() returns uuid language sql as $$select current_setting('request.jwt.claim.sub', true)::uuid$$;`);
  for (let i = 1; i <= 4; i++)
    await db.query(
      "insert into auth.users(id,email,email_confirmed_at) values ($1,$2,$3)",
      [id(i), "member" + i + "@example.com", i === 4 ? null : new Date()],
    );
  await db.exec(read("202612210001_signup"));
  await db.exec("insert into public.blocked_domains values ('mailinator.com')");
  await db.exec(read("202612220001_family_homes"));
  await db.exec(read("202612220002_manual_items"));
  await db.exec(read("202612230001_insurance"));
  await db.exec(read("202612230002_rollover"));
  await db.exec(read("202612240001_push"));
  await db.exec(read("202612250001_attachments"));
  await db.exec(read("202612260001_scans"));
  await db.exec(read("202612270001_lifecycle"));
  await actor(1);
  const home = await value("create_home('Pune')");
  for (const n of [2, 3]) {
    await actor(1);
    await value("invite_member($1,$2,$3,$4)", [
      home,
      "member" + n + "@example.com",
      n === 2 ? "Editor" : "Viewer",
      String(n).repeat(64),
    ]);
    await actor(n);
    await value("accept_invite($1)", [String(n).repeat(64)]);
  }
  await actor(1);
  return { db, home, id, actor, value };
}
