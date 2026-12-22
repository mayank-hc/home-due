import { randomBytes } from "node:crypto";
import { expect, test, vi, afterEach } from "vitest";
import { insuranceValues, revealPolicy } from "../src/server/insurance";
import { dashboard, rupees } from "../src/lib/dashboard";
import { type Item, todayIST } from "../src/lib/items";
import { itemDatabase } from "./item-db";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});
const fields = {
  insurer: "Example",
  cover: "500000",
  policy: "EXAMPLE-123",
  people: "Person A",
};
test("IST month boundary, separate payments and due amounts, missing amounts and INR", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-03-31T18:29:59Z"));
  expect(todayIST()).toBe("2027-03-31");
  const items = [
    {
      kind: "insurance",
      due: "2027-04-01",
      amount: 7100000,
      cover: 50000000,
      status: "done",
      paid: 7000000,
      paidOn: "2027-03-30",
    },
    { due: "2027-04-01", amount: null, status: "open" },
    { due: "2027-03-31", amount: 0, status: "open" },
  ] as Item[];
  expect(dashboard(items)).toMatchObject({
    paid: BigInt(7000000),
    scheduled: BigInt(0),
    missing: 0,
  });
  vi.advanceTimersByTime(1000);
  const d = dashboard(items);
  expect(d.missing).toBe(1);
  expect(rupees(d.scheduled)).toBe("₹71,000");
  expect(rupees(d.paid)).toBe("₹0");
  expect(d.upcoming).toEqual([items[1]]);
  expect(d.overdue).toEqual([items[2]]);
  expect(rupees(50000005)).toBe("₹5,00,000.05");
});
test("insurance is authenticated for each home, item and field", () => {
  vi.stubEnv("INSURANCE_KEY_V1", "");
  expect(() => insuranceValues("h", "i", fields, true)).toThrow();
  vi.stubEnv("INSURANCE_KEY_V1", randomBytes(32).toString("hex"));
  const enc = insuranceValues("h", "i", fields, true)!;
  expect(enc.policyCipher).not.toBe(
    insuranceValues("h", "i", fields, true)?.policyCipher,
  );
  const row = {
    version: 1,
    policy: enc.policyCipher!,
    people: enc.peopleCipher!,
  };
  expect(() =>
    revealPolicy("h", "i", { ...row, policy: row.people }),
  ).toThrow();
  expect(() => revealPolicy("other", "i", row)).toThrow();
  expect(() => revealPolicy("h", "other", row)).toThrow();
  expect(() => revealPolicy("h", "i", { ...row, version: 2 })).toThrow();
});
test("one policy, identical member dashboard, fresh RLS checks and no duplicate premium", async () => {
  vi.stubEnv("INSURANCE_KEY_V1", randomBytes(32).toString("hex"));
  const { db, value, home, actor, id } = await itemDatabase();
  try {
    const item = id(5);
    const data = {
      kind: "insurance",
      title: "Family plan",
      due: "2027-04-01",
      amount: 7100000,
      ...insuranceValues(home, item, fields, true),
    };
    const save = (action: string, details: object) =>
      value("change_item($1,$2,$3,1,$4)", [
        home,
        action,
        item,
        JSON.stringify(details),
      ]);
    const list = () => value("list_items($1)", [home]);
    const read = () => value("read_policy($1,$2,1)", [home, item]);
    await save("create", data);
    await expect(save("create", data)).rejects.toThrow();
    const owner = await list();
    expect(owner).toMatchObject([
      { cover: 50000000, amount: 7100000, insurer: "Example" },
    ]);
    expect(JSON.stringify(owner)).not.toContain("Cipher");
    const row = await read();
    expect(JSON.stringify(row)).not.toContain(fields.policy);
    await actor(3);
    expect(await list()).toEqual(owner);
    expect(
      revealPolicy(
        home,
        item,
        (await read()) as unknown as Parameters<typeof revealPolicy>[2],
      ),
    ).toEqual({ policy: fields.policy, people: fields.people });
    await expect(save("edit", data)).rejects.toThrow("access_denied");
    await actor(1);
    await value("manage_member($1,$2,'remove')", [home, id(3)]);
    await actor(3);
    await expect(read()).rejects.toThrow("access_denied");
    expect(await value("(select count(*)::int from insurance_details)")).toBe(
      0,
    );
    await actor(2);
    await expect(save("edit", { ...data, kind: "bill" })).rejects.toThrow(
      "protected_policy",
    );
    await save("edit", {
      ...data,
      insurer: "Changed",
      policyCipher: undefined,
      peopleCipher: undefined,
    });
    expect(await value("read_policy($1,$2,2)", [home, item])).toEqual(row);
  } finally {
    await db.close();
  }
});
