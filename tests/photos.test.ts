import { test, expect } from "vitest";
import sharp from "sharp";
import { cleanPhoto, checkedDownload, validPath } from "../src/server/photos";
import { itemDatabase } from "./item-db";

test("photo validation, metadata removal and membership change during download", async () => {
  const image = sharp({
    create: { width: 120, height: 80, channels: 3, background: "#ffffff" },
  });
  const jpeg = await image
    .withExif({ IFD0: { Copyright: "Private" } })
    .jpeg()
    .toBuffer();
  expect((await sharp(jpeg).metadata()).exif).toBeDefined();
  expect(
    (await sharp(await cleanPhoto(jpeg, "image/jpeg")).metadata()).exif,
  ).toBeUndefined();
  const png = await image.png().toBuffer();
  expect(
    (await sharp(await cleanPhoto(png, "image/png")).metadata()).format,
  ).toBe("jpeg");
  for (const body of [
    Buffer.from("<svg/>"),
    Buffer.from("%PDF"),
    png,
    Buffer.alloc(2000001),
    jpeg.subarray(0, 12),
  ])
    await expect(cleanPhoto(body, "image/jpeg")).rejects.toThrow();
  const huge = await sharp({
    create: { width: 10001, height: 1, channels: 3, background: "#fff" },
  })
    .png()
    .toBuffer();
  await expect(cleanPhoto(huge, "image/png")).rejects.toThrow();
  expect(validPath("../guessed.jpg")).toBe(false);
  let allowed = true;
  await expect(
    checkedDownload(
      async () => {
        if (!allowed) throw Error("removed");
        return "80000000-0000-4000-8000-000000000001.jpg";
      },
      async () => {
        allowed = false;
        return new Blob(["photo"], { type: "image/jpeg" });
      },
    ),
  ).rejects.toThrow("removed");
});

test("private files, role checks, quotas, abandoned uploads and retry leases", async () => {
  const { actor, db, id, value, home } = await itemDatabase();
  try {
    const item = id(5);
    await value("change_item($1,'create',$2,0,$3)", [
      home,
      item,
      JSON.stringify({ kind: "bill", title: "Receipt", due: "2030-07-01" }),
    ]);
    await expect(value("photo_ticket($1)", [id(1)])).rejects.toThrow(
      /permission/,
    );
    await expect(db.exec("select * from public.attachments")).rejects.toThrow(
      /permission/,
    );
    let ticket = "";
    async function login(n: number) {
      await db.exec("reset role;set role service_role");
      ticket = await value("photo_ticket($1)", [id(n)]);
      await actor(n);
    }
    const op = async (action: string, photo = id(9), bytes = 2000000) =>
      value("photo_action($1,$2,$3,$4,1,$5,$6)", [
        ticket,
        action,
        home,
        item,
        photo,
        String(bytes),
      ]) as unknown as Promise<{ id: string; path: string }>;
    await login(2);
    const first = await op("reserve");
    expect(validPath(first.path)).toBe(true);
    expect(await op("list")).toEqual([]);
    await op("finish", first.id);
    await expect(op("remove", first.id)).rejects.toThrow("access_denied");
    await actor(3);
    await expect(op("list")).rejects.toThrow("access_denied");
    await login(3);
    await expect(op("reserve")).rejects.toThrow("access_denied");
    await expect(op("open")).rejects.toThrow("access_denied");
    expect(await op("open", first.id)).toEqual({ path: first.path });
    expect(await op("list")).toEqual([{ id: first.id, bytes: 2000000 }]);
    await login(1);
    for (let i = 0; i < 9; i++) await op("reserve");
    await expect(op("reserve")).rejects.toThrow("photo_limit");
    await op("remove", first.id);
    await expect(op("open", first.id)).rejects.toThrow("access_denied");
    await expect(op("reserve")).rejects.toThrow("photo_limit");
    await db.exec("reset role");
    const queue = () => value("photo_cleanup(null)");
    expect(await queue()).toEqual([first.path]);
    expect(await queue()).toEqual([]);
    await db.exec("update homedue_private.photo_purges set retry_at=now()");
    expect(await queue()).toEqual([first.path]);
    await value("photo_cleanup($1)", [first.path]);
    await db.exec(
      "update public.attachments set created_at=now()-interval '16 minutes'",
    );
    expect(await queue()).toHaveLength(9);
    expect(await value("(select count(*)::int from public.attachments)")).toBe(
      0,
    );
    await login(1);
    const last = await op("reserve");
    await op("finish", last.id);
    await value("change_item($1,'delete',$2,1,'{}')", [home, item]);
    await db.exec("reset role");
    expect(await queue()).toEqual([last.path]);
  } finally {
    await db.close();
  }
}, 60000);
