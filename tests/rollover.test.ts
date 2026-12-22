import { expect, test } from "vitest";
import { itemDatabase } from "./item-db";

test("fixed anchors, early completion, service intervals and personal reminders", async () => {
  const { db, home, id, value, actor } = await itemDatabase();
  const add = async (
    n: number,
    due: string,
    kind = "bill",
    unit: string | null = "months",
  ) =>
    value("change_item($1,'create',$2,0,$3)", [
      home,
      id(n),
      JSON.stringify({
        kind,
        title: "Test",
        due,
        unit,
        count: unit ? 1 : null,
        amount: 500,
      }),
    ]);
  const run = async (time: string) => {
    await db.exec("reset role");
    await value("homedue_private.run_daily($1)", [time + "+05:30"]);
  };
  const dates = async (n: number) =>
    value(
      "(select string_agg(due_on::text,',' order by sequence) from public.occurrences where item_id=$1)",
      [id(n)],
    );
  try {
    await add(1, "2031-01-31");
    await add(2, "2028-02-29", "insurance", "years");
    await add(3, "2031-01-01", "service");
    await add(4, "2031-02-07", "document", null);
    await run("2031-01-31 23:59");
    expect(await dates(2)).toBe("2028-02-29");
    await actor(3);
    await expect(value("enable_rollover($1)", [home])).rejects.toThrow(
      "owner_required",
    );
    await expect(value("homedue_private.run_daily()")).rejects.toThrow(
      /permission/,
    );
    await expect(db.exec("select * from public.notifications")).rejects.toThrow(
      /permission/,
    );
    await db.exec("reset role; update public.homes set rollover_enabled=true");
    await run("2031-01-08 08:59");
    const alerts = () =>
      value(
        "(select string_agg(offset_days::text,',' order by offset_days desc) from public.notifications join public.occurrences on occurrences.id=occurrence_id where user_id=$1 and item_id=$2)",
        [id(1), id(4)],
      );
    expect(await alerts()).toBeNull();
    await run("2031-01-08 09:00");
    expect(await alerts()).toBe("30");
    await run("2031-01-31 23:59");
    expect(await dates(1)).toBe("2031-01-31");
    expect(await alerts()).toBe("30,7");
    await run("2031-02-01 00:00");
    await run("2031-02-01 00:00");
    expect(await dates(1)).toBe("2031-01-31,2031-02-28");
    await run("2031-02-07 09:01");
    expect(await alerts()).toBe("7,0"); // the first alert expired one minute ago;
    await run("2031-03-01 00:00");
    expect(await dates(1)).toBe("2031-01-31,2031-02-28,2031-03-31");
    expect(await dates(2)).toBe(
      "2028-02-29,2029-02-28,2030-02-28,2031-02-28,2032-02-29",
    );
    expect(await dates(3)).toBe("2031-01-01");
    await db.exec(
      "update public.occurrences set status='done',completed_at='2031-03-04 20:00+00' where item_id='" +
        id(3) +
        "'",
    );
    await run("2031-03-06 09:00");
    expect(await dates(3)).toBe("2031-01-01,2031-04-05");

    await actor(1);
    await add(5, "2099-04-30");
    const complete = () =>
      value("change_item($1,'complete',$2,1,'{}')", [home, id(5)]);
    await complete();
    await expect(complete()).rejects.toThrow("item_changed");
    await db.exec("reset role");
    expect(await dates(5)).toBe("2099-04-30,2099-05-30");
    const due = await value(
      "((now() at time zone 'Asia/Kolkata')::date-1)::text",
    );
    await actor(1);
    await add(6, due, "bill", null);
    const nid = await value(
      "(select r->>'id' from jsonb_array_elements(due_dashboard($1)->'reminders') r where r->>'due'=$2 limit 1)",
      [home, due],
    );
    const read = () => value("mark_reminder_read($1,$2)", [home, nid]);
    await actor(3);
    await expect(read()).rejects.toThrow("access_denied");
    await actor(1);
    await read();
    await read();
    await value("change_item($1,'edit',$2,1,$3)", [
      home,
      id(6),
      JSON.stringify({ kind: "bill", title: "Moved", due: "2099-01-01" }),
    ]);
    await expect(read()).rejects.toThrow("access_denied");
  } finally {
    await db.close();
  }
}, 60000);
