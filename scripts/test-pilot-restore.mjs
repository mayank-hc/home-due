// Recovery rehearsal on a disposable GitHub runner only. Never link or read a hosted project.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

assert.equal(process.env.GITHUB_ACTIONS, "true");
assert.equal(process.env.RUNNER_ENVIRONMENT, "github-hosted");
const container = "supabase_db_home-due";
function postgres(args, input) {
  return execFileSync("docker", ["exec", "-i", container, ...args], {
    input,
    stdio: ["pipe", "pipe", "pipe"],
  });
}
function sql(query) {
  return postgres(
    [
      "psql",
      "-XqAt",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres",
      "-d",
      "postgres",
    ],
    query,
  )
    .toString()
    .trim();
}
const tables = [
  "auth.users",
  "public.homes",
  "public.members",
  "public.items",
  "public.occurrences",
  "public.attachments",
];
for (const table of tables)
  assert.equal(sql("select count(*) from " + table), "0");
const config = execFileSync(
  "node_modules/.bin/supabase",
  ["status", "-o", "env"],
  { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
);
const secret = /^(?:SERVICE_ROLE_KEY|SECRET_KEY)="?([^"\r\n]+)"?$/m.exec(
  config,
)?.[1];
if (!secret) throw Error("Local Storage credential unavailable");
const bucket = createClient("http://127.0.0.1:54321", secret, {
  auth: { persistSession: false, autoRefreshToken: false },
}).storage.from("home-photos");
const user = randomUUID(),
  home = randomUUID(),
  item = randomUUID(),
  path = randomUUID() + ".jpg";
const jpeg = await sharp({
  create: { width: 4, height: 4, channels: 3, background: "white" },
})
  .jpeg()
  .toBuffer();
async function upload(bytes) {
  const { error } = await bucket.upload(path, bytes, {
    contentType: "image/jpeg",
  });
  if (error) throw Error("Fixture upload failed");
}
async function download() {
  const { data, error } = await bucket.download(path);
  if (error) throw Error("Fixture download failed");
  return Buffer.from(await data.arrayBuffer());
}
await upload(jpeg);
sql(`begin;
insert into auth.users(id,email,email_confirmed_at) values ('${user}','recovery@example.com',now());
insert into homes(id,name,created_by) values ('${home}','Recovery fixture','${user}');
insert into members(home_id,user_id,role) values ('${home}','${user}','Owner');
insert into items(id,home_id,created_by,kind,title,anchor_date) values ('${item}','${home}','${user}','bill','Example','2030-12-25');
insert into occurrences(home_id,item_id,due_on,amount_paise) values ('${home}','${item}','2030-12-25',125050);
insert into attachments(home_id,item_id,sequence,object_key,uploaded_by,bytes,state)
 values ('${home}','${item}',1,'${path}','${user}',${jpeg.length},'ready');
commit;`);
const key = await crypto.subtle.generateKey(
  { name: "AES-GCM", length: 256 },
  false,
  ["encrypt", "decrypt"],
);
async function seal(bytes) {
  const params = { name: "AES-GCM", iv: randomBytes(12) };
  const encrypted = await crypto.subtle.encrypt(params, key, bytes);
  return async () =>
    Buffer.from(await crypto.subtle.decrypt(params, key, encrypted));
}
const restoreRows = await seal(
  postgres([
    "pg_dump",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "--data-only",
    "--no-owner",
    "--no-acl",
    ...tables.flatMap((t) => ["-t", t]),
  ]),
);
const restoreFile = await seal(await download());
const session = `set role authenticated; set request.jwt.claim.sub='${user}';`;
const erase = `${session} select home_lifecycle('${home}','deleteHome','Recovery fixture'); select erase_my_account('recovery@example.com');`;
sql(erase);
assert.equal(sql("select count(*) from auth.users"), "0");
assert.equal(
  sql(
    `select count(*) from homedue_private.photo_purges where object_key='${path}'`,
  ),
  "1",
);
if ((await bucket.remove([path])).error) throw Error("Storage removal failed");
assert.ok((await bucket.download(path)).error);
sql(`delete from homedue_private.photo_purges where object_key='${path}'`);
sql(await restoreRows());
await upload(await restoreFile());
assert.equal(
  sql(`${session} select list_items('${home}')->0->>'amount'`),
  "125050",
);
assert.equal(
  sql(`select object_key from attachments where item_id='${item}'`),
  path,
);
assert.deepEqual(await download(), jpeg);
sql(erase);
if ((await bucket.remove([path])).error) throw Error("Cleanup failed");
sql(`delete from homedue_private.photo_purges where object_key='${path}'`);
for (const table of tables)
  assert.equal(sql("select count(*) from " + table), "0");
console.log("Synthetic rows and private JPEG restored and deletion replayed");
