import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { paise } from "../lib/items";

function key() {
  const hex = process.env.INSURANCE_KEY_V1;
  if (!hex || !/^[a-f0-9]{64}$/i.test(hex))
    throw new Error("Insurance key unavailable");
  return Buffer.from(hex, "hex");
}
function context(home: string, item: string, field: "policy" | "people") {
  return Buffer.from(
    JSON.stringify([
      "HomeDue",
      1,
      home.toLowerCase(),
      item.toLowerCase(),
      field,
    ]),
  );
}
function seal(text: string, aad: Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(aad);
  return Buffer.concat([
    iv,
    cipher.update(text, "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
function open(encoded: string, aad: Buffer) {
  const data = Buffer.from(encoded, "base64");
  const cipher = createDecipheriv("aes-256-gcm", key(), data.subarray(0, 12));
  cipher.setAAD(aad);
  cipher.setAuthTag(data.subarray(-16));
  return Buffer.concat([
    cipher.update(data.subarray(12, -16)),
    cipher.final(),
  ]).toString("utf8");
}

export function insuranceValues(
  home: string,
  id: string,
  fields: Record<string, unknown>,
  creating: boolean,
) {
  const { insurer, policy, people } = fields;
  const cover = paise(fields.cover);
  if (
    !cover ||
    typeof insurer !== "string" ||
    !insurer.trim() ||
    insurer.length > 100 ||
    typeof policy !== "string" ||
    policy.length > 120 ||
    typeof people !== "string" ||
    people.length > 500 ||
    (creating && (!policy.trim() || !people.trim()))
  )
    return null;
  return {
    insurer: insurer.trim(),
    cover,
    keyVersion: 1,
    policyCipher: policy.trim()
      ? seal(policy.trim(), context(home, id, "policy"))
      : undefined,
    peopleCipher: people.trim()
      ? seal(people.trim(), context(home, id, "people"))
      : undefined,
  };
}
export function revealPolicy(
  home: string,
  id: string,
  row: { version: number; policy: string; people: string },
) {
  if (row.version !== 1) throw new Error("Unsupported key version");
  return {
    policy: open(row.policy, context(home, id, "policy")),
    people: open(row.people, context(home, id, "people")),
  };
}
