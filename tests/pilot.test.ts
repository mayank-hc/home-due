import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { expect, test, vi } from "vitest";
import { insuranceValues, revealPolicy } from "../src/server/insurance";
import { itemDatabase } from "./item-db";

test("restore a synthetic encrypted snapshot, recover policy access and replay a removal", async () => {
  const { db, home, id, value } = await itemDatabase();
  const policyKey = randomBytes(32).toString("hex");
  const item = id(5);
  const fields = {
    policy: "DEMO-123",
    people: "Example Person",
    insurer: "Example",
    cover: "500000",
  };
  let archive: ArrayBuffer;
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const algorithm = {
    name: "AES-GCM",
    iv: crypto.getRandomValues(new Uint8Array(12)),
  };
  try {
    vi.stubEnv("INSURANCE_KEY_V1", policyKey);
    await value("change_item($1,'create',$2,1,$3)", [
      home,
      item,
      JSON.stringify({
        kind: "insurance",
        title: "Example plan",
        due: "2030-12-25",
        amount: 125050,
        ...insuranceValues(home, item, fields, true),
      }),
    ]);
    await db.exec("reset role");
    const snapshot = await db.dumpDataDir();
    archive = await crypto.subtle.encrypt(
      algorithm,
      key,
      await snapshot.arrayBuffer(),
    );
    // A deletion after the backup must survive recovery.
    await db.query("delete from auth.users where id=$1", [id(3)]);
  } finally {
    vi.unstubAllEnvs();
    await db.close();
  }
  const broken = archive.slice(0);
  new Uint8Array(broken)[0] ^= 1;
  await expect(crypto.subtle.decrypt(algorithm, key, broken)).rejects.toThrow();
  const snapshot = await crypto.subtle.decrypt(algorithm, key, archive);
  const restored = new PGlite({
    extensions: { pgcrypto },
    loadDataDir: new Blob([snapshot]),
  });
  try {
    const erase = "delete from auth.users where id=$1 returning id";
    expect((await restored.query(erase, [id(3)])).rows).toHaveLength(1);
    expect((await restored.query(erase, [id(3)])).rows).toHaveLength(0);
    expect(
      (await restored.query("select 1 from members where user_id=$1", [id(3)]))
        .rows,
    ).toHaveLength(0);
    await restored.exec(
      "set role authenticated;set request.jwt.claim.sub='" + id(2) + "'",
    );
    const row = (
      await restored.query<{ data: Parameters<typeof revealPolicy>[2] }>(
        "select read_policy($1,$2,1) data",
        [home, item],
      )
    ).rows[0].data;
    vi.stubEnv("INSURANCE_KEY_V1", randomBytes(32).toString("hex"));
    expect(() => revealPolicy(home, item, row)).toThrow();
    vi.stubEnv("INSURANCE_KEY_V1", policyKey);
    expect(revealPolicy(home, item, row)).toEqual({
      policy: fields.policy,
      people: fields.people,
    });
    expect(
      (await restored.query("select list_items($1) items", [home])).rows[0],
    ).toMatchObject({ items: [{ amount: 125050, due: "2030-12-25" }] });
  } finally {
    vi.unstubAllEnvs();
    await restored.close();
  }
}, 90000);

test("deny direct household deletion, preserve other homes and queue photo purge during administrative removal", async () => {
  const { db, actor, id, value, home } = await itemDatabase();
  try {
    const other = await value("create_home('Other')");
    for (const role of [1, 3, 2]) {
      await actor(role);
      await expect(
        db.query("delete from homes where id=$1", [home]),
      ).rejects.toThrow("permission denied");
    }
    await value("change_item($1,'create',$2,1,$3)", [
      home,
      id(5),
      JSON.stringify({
        kind: "bill",
        title: "Example",
        due: "2030-12-25",
        amount: 125050,
      }),
    ]);
    await db.exec("reset role");
    await db.query(
      "insert into attachments(home_id,item_id,sequence,bytes,uploaded_by,state) values($1,$2,1,42,$3,'ready')",
      [home, id(5), id(2)],
    );
    const erase = "delete from auth.users where id=$1 returning id";
    for (const user of [1, 2])
      await expect(db.query(erase, [id(user)])).rejects.toThrow(/foreign key/);
    await db.query("delete from homes where id=$1", [home]);
    for (const table of [
      "members",
      "invitations",
      "items",
      "occurrences",
      "attachments",
    ]) {
      expect(
        (await db.query("select 1 from " + table + " where home_id=$1", [home]))
          .rows,
      ).toHaveLength(0);
    }
    expect(
      (
        await db.query(
          "select bytes from homedue_private.photo_purges where home_id=$1",
          [home],
        )
      ).rows,
    ).toEqual([{ bytes: 42 }]);
    expect((await db.query(erase, [id(2)])).rows).toHaveLength(1);
    await actor(1);
    expect(await value("home_list()")).toMatchObject([{ id: other }]);
  } finally {
    await db.close();
  }
}, 60000);
