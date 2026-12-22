import { randomBytes, createECDH } from "node:crypto";
import { generateVAPIDKeys, generateRequestDetails } from "web-push";
import { expect, test, vi } from "vitest";
import { deviceParams, sendDevice, subscription } from "../src/server/push";
import { itemDatabase } from "./item-db";

test("encrypted browser registration, generic Web Push, retries and removal during dispatch", async () => {
  const { db, home, id, value, actor } = await itemDatabase();
  const vapid = generateVAPIDKeys();
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv(
    "PUSH_CONFIG",
    JSON.stringify({
      ...vapid,
      encryptionKey: randomBytes(32).toString("hex"),
    }),
  );
  try {
    const sub = {
      endpoint: "https://fcm.googleapis.com/fcm/send/example",
      keys: {
        p256dh: createECDH("prime256v1").generateKeys().toString("base64url"),
        auth: randomBytes(16).toString("base64url"),
      },
    };
    expect(() =>
      subscription({ ...sub, endpoint: "https://untrusted.invalid/" }),
    ).toThrow();
    const params = deviceParams("pushOn", id(3), sub);
    expect(params.p_cipher).not.toContain(sub.endpoint);
    const register = () =>
      value("push_device('register',$1,'preview',$2)", [
        params.p_hash,
        params.p_cipher!,
      ]);
    await actor(3);
    await register();
    await register();
    await expect(
      db.exec("select * from homedue_private.push_subscriptions"),
    ).rejects.toThrow(/permission/);
    await actor(1);
    await expect(register()).rejects.toThrow("access_denied");
    await value("enable_rollover($1)", [home]);
    const add = async (n: number) =>
      value(
        "change_item($1,'create',$2,0,jsonb_build_object('kind','bill','title','Private','due',case when (now() at time zone 'Asia/Kolkata')::time<time '09:00' then (now() at time zone 'Asia/Kolkata')::date-1 else (now() at time zone 'Asia/Kolkata')::date end))",
        [home, id(n)],
      );
    await add(5);
    const claim = () =>
      value("process_push('claim',null,null,null,null)") as unknown as Promise<
        { id: string; lease: string }[]
      >;
    expect(await claim()).toEqual([]);
    await actor(3);
    const [row] = await claim();
    expect(await claim()).toEqual([]);
    const check = (r: typeof row) =>
      value("process_push('check',null,$1,$2,null)", [
        r.id,
        r.lease,
      ]) as unknown as Promise<Parameters<typeof sendDevice>[0]>;
    const job = await check(row);
    const fake = vi.fn(async () => {
      throw { statusCode: 429 };
    });
    expect(await sendDevice(job, fake)).toBe(429);
    expect(fake).toHaveBeenCalledWith(
      sub,
      job.notification,
      expect.objectContaining({ TTL: 3600 }),
    );
    const request = generateRequestDetails(sub, job.notification, {
      vapidDetails: {
        ...vapid,
        subject: "https://homedue.hostingcultures.com",
      },
    });
    expect(request.headers.Authorization).toBeTruthy();
    expect(await sendDevice({ ...job, owner: id(2) }, fake)).toBe(400);
    expect(fake).toHaveBeenCalledTimes(1);
    await value("process_push('finish',null,$1,$2,429)", [row.id, row.lease]);
    expect(await claim()).toEqual([]);
    await db.exec(
      "reset role;update homedue_private.push_deliveries set retry_at=now()",
    );
    await actor(3);
    const [retry] = await claim();
    expect(retry.lease).not.toBe(row.lease);
    expect(await check(row)).toBeNull();
    await value("process_push('finish',null,$1,$2,410)", [
      retry.id,
      retry.lease,
    ]);
    expect(
      await value("push_device('status',$1,'preview',null)", [params.p_hash]),
    ).toBe(false);
    await register();
    await actor(1);
    await add(6);
    await actor(3);
    const [pending] = await claim();
    await actor(1);
    await value("manage_member($1,$2,'remove')", [home, id(3)]);
    await actor(3);
    expect(await check(pending)).toBeNull();
  } finally {
    vi.unstubAllEnvs();
    await db.close();
  }
}, 60000);
