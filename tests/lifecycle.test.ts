import { expect, test } from "vitest";
import { itemDatabase } from "./item-db";

test("a handover preserves the bill, revokes pending invitations and frees the creator's account", async () => {
  const { home, id, actor, value, db } = await itemDatabase();
  const transfer = (target: string, typed = "Pune") =>
    value("home_lifecycle($1,'transfer',$2,$3)", [home, typed, target]);
  const erase = () => value("erase_my_account('member1@example.com')");
  const remove = (typed: string) =>
    value("home_lifecycle($1,'deleteHome',$2)", [home, typed]);
  try {
    await expect(erase()).rejects.toThrow("owns_home");
    await expect(transfer(id(4))).rejects.toThrow("invalid_change");
    await expect(transfer(id(2), "Wrong")).rejects.toThrow(
      "confirmation_failed",
    );
    await expect(remove("pune")).rejects.toThrow("confirmation_failed");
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
    await value("invite_member($1,'guest@example.com','Viewer',$2)", [
      home,
      "7".repeat(64),
    ]);
    for (const n of [2, 3]) {
      await actor(n);
      await expect(remove("Pune")).rejects.toThrow("owner_required");
      await expect(transfer(id(3))).rejects.toThrow("owner_required");
      await expect(
        value("erase_my_account('member1@example.com')"),
      ).rejects.toThrow("confirmation_failed");
    }
    await actor(1);
    await transfer(id(2));
    expect(await value("home_list()")).toMatchObject([{ role: "Editor" }]);
    await expect(remove("Pune")).rejects.toThrow("owner_required");
    await expect(
      value("invite_member($1,'guest2@example.com','Viewer',$2)", [
        home,
        "6".repeat(64),
      ]),
    ).rejects.toThrow("owner_required");
    await actor(2);
    expect(await value("home_list()")).toMatchObject([
      { role: "Owner", pending: [] },
    ]);
    await value("manage_member($1,$2,'remove')", [home, id(1)]);
    await actor(1);
    await erase();
    await expect(value("home_list()")).rejects.toThrow(
      "verified_account_required",
    );
    await actor(2);
    expect(await value("list_items($1)", [home])).toMatchObject([
      { title: "Example" },
    ]);
    await db.exec("reset role");
    expect((await db.query("select created_by from items")).rows).toEqual([
      { created_by: id(2) },
    ]);
    expect(
      (await db.query("select id from auth.users where id=$1", [id(1)])).rows,
    ).toHaveLength(0);
    await actor(2);
    await remove("Pune");
    await value("erase_my_account('member2@example.com')");
  } finally {
    await db.close();
  }
}, 60000);

test("retention removes only aged data, totals once and counts cascading erasures", async () => {
  const { home, id, value, db, actor } = await itemDatabase();
  try {
    await expect(value("homedue_private.rollup_scans()")).rejects.toThrow(
      /permission denied/,
    );
    await value("invite_member($1,'later@example.com','Viewer',$2)", [
      home,
      "9".repeat(64),
    ]);
    await db.exec("reset role");
    await db.exec(`update invitations set expires_at=now()-interval '31 days' where accepted_at is not null;
insert into homedue_private.scan_events(user_id,home_id,request_key,month_ist,environment,state,input_tokens,output_tokens,started_at,settled_at)
select '${id(3)}','${home}',gen_random_uuid(),date '2025-01-01','preview','success',20,4,now()-interval '92 days',now()-age from (values(interval '91 days'),(interval '91 days'),(interval '89 days')) v(age);
select homedue_private.expire_invitations();
select homedue_private.rollup_scans();
select homedue_private.rollup_scans();`);
    expect(await value("(select count(*)::int from invitations)")).toBe(1);
    expect(
      await value("(select count(*)::int from homedue_private.scan_events)"),
    ).toBe(1);
    const totals = () =>
      db.query(
        "select requests::int,input_tokens::int,output_tokens::int,incomplete_usage::int from homedue_private.scan_totals",
      );
    expect((await totals()).rows).toEqual([
      { requests: 2, input_tokens: 40, output_tokens: 8, incomplete_usage: 2 },
    ]);
    await actor(3);
    await value("erase_my_account('member3@example.com')");
    await db.exec("reset role");
    expect((await totals()).rows).toMatchObject([
      { requests: 3, input_tokens: 60 },
    ]);
  } finally {
    await db.close();
  }
}, 60000);
