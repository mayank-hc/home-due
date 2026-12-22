import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { sendNotification, type PushSubscription } from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";

export const pushEnvironment = () =>
  process.env.VERCEL_ENV === "production" ? "production" : "preview";

function config() {
  const { publicKey, privateKey, encryptionKey } = JSON.parse(
    process.env.PUSH_CONFIG ?? "{}",
  );
  if (
    !/^[\w-]{87}$/.test(publicKey) ||
    !/^[\w-]{43}$/.test(privateKey) ||
    !/^[0-9a-f]{64}$/.test(encryptionKey)
  )
    throw new Error("Missing push settings");
  return {
    publicKey: String(publicKey),
    privateKey: String(privateKey),
    key: Buffer.from(encryptionKey, "hex"),
  };
}

export function pushPublicKey() {
  try {
    return config().publicKey;
  } catch {
    return null;
  }
}

export function subscription(input: unknown): PushSubscription {
  const { endpoint, keys } = (input ?? {}) as PushSubscription;
  if (
    typeof endpoint !== "string" ||
    endpoint.length > 2048 ||
    !/^https:\/\/(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)?push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\/[\w\-.:/?=&%+~]+$/.test(
      endpoint,
    ) ||
    typeof keys?.p256dh !== "string" ||
    !/^B[\w-]{86}$/.test(keys.p256dh) ||
    typeof keys?.auth !== "string" ||
    !/^[-\w]{22}$/.test(keys.auth)
  )
    throw new Error("Invalid device");
  return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

export function deviceParams(action: string, owner: string, input: unknown) {
  const sub = subscription(input);
  const hash = createHash("sha256").update(sub.endpoint).digest("hex");
  const env = pushEnvironment();
  let cipher = null;
  if (action === "pushOn") {
    const iv = randomBytes(12);
    const box = createCipheriv("aes-256-gcm", config().key, iv);
    box.setAAD(Buffer.from([env, owner, hash].join("/")));
    cipher = Buffer.concat([
      iv,
      box.update(JSON.stringify(sub)),
      box.final(),
      box.getAuthTag(),
    ]).toString("base64");
  }
  return {
    p_action:
      action === "pushOn"
        ? "register"
        : action === "pushOff"
          ? "remove"
          : "status",
    p_hash: hash,
    p_env: env,
    p_cipher: cipher,
  };
}

type Delivery = {
  cipher: string;
  owner: string;
  hash: string;
  notification: string;
};
export async function sendDevice(job: Delivery, send = sendNotification) {
  let sub: PushSubscription;
  const { key, publicKey, privateKey } = config();
  try {
    const bytes = Buffer.from(job.cipher, "base64");
    const box = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
    box.setAAD(Buffer.from([pushEnvironment(), job.owner, job.hash].join("/")));
    box.setAuthTag(bytes.subarray(-16));
    sub = subscription(
      JSON.parse(
        Buffer.concat([
          box.update(bytes.subarray(12, -16)),
          box.final(),
        ]).toString(),
      ),
    );
  } catch {
    return 400;
  }
  try {
    await send(sub, job.notification, {
      TTL: 3600,
      timeout: 8000,
      vapidDetails: {
        subject: "https://homedue.hostingcultures.com",
        publicKey,
        privateKey,
      },
    });
    return 201;
  } catch (e) {
    const code = (e as { statusCode?: number })?.statusCode;
    return typeof code === "number" && code >= 400 ? code : 0;
  }
}

export async function dispatch(db: SupabaseClient, ticket: string | null) {
  config();
  type Lease = { id: string; lease: string };
  async function call(action: string, row?: Lease, code?: number) {
    const { data, error } = await db.rpc("process_push", {
      p_action: action,
      p_ticket: ticket,
      p_id: row?.id ?? null,
      p_lease: row?.lease ?? null,
      p_code: code ?? null,
    });
    if (error) throw new Error("Worker unavailable");
    return data;
  }
  const jobs: Lease[] = await call("claim");
  const results = await Promise.all(
    jobs.map(async (row) => {
      const delivery = await call("check", row);
      if (!delivery) return false;
      const code = await sendDevice(delivery);
      await call("finish", row, code);
      return code === 201;
    }),
  );
  return results.filter(Boolean).length;
}
