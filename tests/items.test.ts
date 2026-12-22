import { expect, test } from "vitest";
import { itemDatabase } from "./item-db";
import { paise, itemValues } from "../src/lib/items";
test("decimal rupees, real dates and schedules", () => {
  expect(paise("0.07")).toBe(7);
  expect(paise("71000.5")).toBe(7100050);
  for (const x of ["1.123", "1e3", "-1", "0x10", 2])
    expect(paise(x)).toBeUndefined();
  const item = {
    title: "AC",
    subject: "",
    amount: "",
    due: "2028-02-29",
    kind: "service",
    unit: "months",
    count: "6",
  };
  expect(itemValues("create", item)).toMatchObject({ amount: null, count: 6 });
  for (const invalid of [
    { due: "2027-02-29" },
    { count: "0" },
    { title: " " },
    { kind: "other" },
  ])
    expect(itemValues("edit", { ...item, ...invalid })).toBeUndefined();
  expect(
    itemValues("complete", { paid: "100", paidOn: "9999-01-01" }),
  ).toBeUndefined();
});
test("scoped items, version conflicts, independent occurrences and owner deletion", async () => {
  const { db, actor, id, home, value } = await itemDatabase();
  const item = {
    kind: "service",
    title: "RO",
    subject: "Kitchen",
    due: "2027-01-31",
    count: 3,
    unit: "months",
    amount: 5000,
  };
  const change = (
    action: string,
    v = 1,
    data: object = item,
    h = home,
    key = id(5),
  ) =>
    value("change_item($1,$2,$3,$4,$5)", [
      h,
      action,
      key,
      String(v),
      JSON.stringify(data),
    ]);
  const list = () => value("list_items($1)", [home]);
  try {
    const other = await value("create_home('Private')");
    await actor(3);
    await expect(value("list_items($1)", [other])).rejects.toThrow(
      "access_denied",
    );
    await expect(change("create")).rejects.toThrow("access_denied");
    await actor(2);
    await expect(db.exec("insert into items default values")).rejects.toThrow(
      "permission denied",
    );
    await expect(db.exec("update occurrences set sequence=2")).rejects.toThrow(
      "permission denied",
    );
    await expect(
      change("create", 1, { ...item, amount: -1 }),
    ).rejects.toThrow();
    expect(await list()).toEqual([]);
    await change("create");
    await change(
      "create",
      1,
      { ...item, title: "Filter", count: 6, due: "2027-04-01" },
      home,
      id(6),
    );
    await actor(1);
    await expect(change("edit", 1, item, other)).rejects.toThrow(
      "item_changed",
    );
    await actor(2);
    const results = await Promise.allSettled([change("edit"), change("edit")]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await expect(change("delete", 2)).rejects.toThrow("access_denied");
    await change("complete", 2, { paid: 4000, paidOn: "2026-01-01" });
    await expect(change("complete", 3, {})).rejects.toThrow("item_changed");
    await actor(3);
    expect(await list()).toMatchObject([
      { title: "Filter", count: 6, status: "open" },
      {
        version: 3,
        amount: 5000,
        paid: 4000,
        status: "done",
        basis: "completion",
      },
    ]);
    await actor(1);
    await change("delete", 3);
    await db.exec("reset role");
    expect(await value("(select count(*)::int from occurrences)")).toBe(1);
  } finally {
    await db.close();
  }
});
