import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { type Item, kinds, todayIST, units } from "../../lib/items";
import { message, request } from "./request";
import styles from "./Homes.module.css";

import { downloadCalendar } from "../../lib/calendar";
import { dashboard, rupees } from "../../lib/dashboard";
import { Inbox, type DueDashboard } from "./Inbox";
import { ScanBill } from "./ScanBill";
import type { BillDraft } from "../../lib/scan";
import { Photos } from "./Photos";
import { Policy, PolicyFields } from "./Policy";

type Dialog =
  | { change: "create"; id: string; draft?: BillDraft }
  | { change: "edit" | "complete" | "delete"; item: Item };
const date = (value: string) =>
  new Date(value).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
  });

function Fields({ item, draft }: { item?: Item; draft?: BillDraft }) {
  const [kind, setKind] = useState<string>(item?.kind ?? "bill");
  const insurance = kind === "insurance";
  const [unit, setUnit] = useState<string>(item?.unit ?? "");
  return (
    <>
      <label>
        Category
        <select
          name="kind"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          {Object.entries(kinds).map(([k, label]) => (
            <option
              key={k}
              value={k}
              disabled={Boolean(item?.insurer) && k !== "insurance"}
            >
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Title
        <input
          name="title"
          required
          maxLength={100}
          defaultValue={item?.title ?? draft?.biller}
          placeholder="Electricity bill"
        />
      </label>
      <label>
        {draft
          ? "Bill type or label (optional)"
          : "Appliance or label (optional)"}
        <input
          name="subject"
          maxLength={80}
          defaultValue={item?.subject ?? draft?.type ?? ""}
          placeholder="Kitchen RO"
        />
      </label>
      <small>
        Everyone in this home can read these fields. Leave out ID and policy
        numbers.
      </small>
      <div className={styles.pair}>
        <label>
          {insurance ? "Renewal date" : "Due date"}
          <input
            type="date"
            min="1900-01-01"
            max="9999-12-31"
            name="due"
            required
            defaultValue={item?.due ?? draft?.due}
          />
        </label>
        <label>
          {insurance ? "Premium (₹, optional)" : "Amount (₹, optional)"}
          <input
            name="amount"
            inputMode="decimal"
            placeholder="0.00"
            defaultValue={
              item?.amount == null
                ? (draft?.amount ?? "")
                : String(item.amount / 100)
            }
          />
        </label>
      </div>
      {insurance && <PolicyFields item={item} />}
      <div className={styles.pair}>
        <label>
          Schedule
          <select
            name="unit"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
          >
            <option value="">One time</option>
            {units.map((u) => (
              <option key={u} value={u}>
                {u[0].toUpperCase() + u.slice(1)}
              </option>
            ))}
          </select>
        </label>
        {unit && (
          <label>
            Every (in {unit})
            <input
              type="number"
              name="count"
              min="1"
              max="999"
              required
              defaultValue={item?.count ?? 1}
            />
          </label>
        )}
      </div>
      {unit && (
        <p>
          With rollover enabled, dates repeat from{" "}
          {kind === "service" ? "completion" : "the scheduled date"}.
        </p>
      )}
    </>
  );
}

function ItemDialog({
  dialog,
  close,
  save,
}: {
  dialog: Dialog;
  close: () => void;
  save: (fields: FormData) => Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { change } = dialog;
  const label = {
    create:
      dialog.change === "create" && dialog.draft
        ? "Review scanned bill"
        : "Add item",
    edit: "Edit item",
    complete: "Mark done",
    delete: "Delete item",
  }[change];
  // Close before React detaches the dialog so the browser restores focus.
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className={styles.dialog}
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <h2 id="dialog-title">{label}</h2>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError("");
          try {
            await save(new FormData(e.currentTarget));
          } catch (e) {
            setError(message(e));
            setBusy(false);
          }
        }}
      >
        {dialog.change === "create" || dialog.change === "edit" ? (
          <>
            {dialog.change === "create" && dialog.draft && (
              <p>
                Check every field before saving. Enter any missing details by
                hand. The scanned file won’t be attached.
              </p>
            )}
            <Fields
              draft={dialog.change === "create" ? dialog.draft : undefined}
              item={dialog.change === "edit" ? dialog.item : undefined}
            />
          </>
        ) : dialog.change === "complete" ? (
          <>
            <p>
              {dialog.item.title} · {date(dialog.item.due)}
            </p>
            <label>
              Amount paid (₹, optional)
              <input
                name="paid"
                inputMode="decimal"
                placeholder="Leave blank if no payment"
              />
            </label>
            <label>
              Payment date
              <input
                name="paidOn"
                type="date"
                min="1900-01-01"
                max={todayIST()}
                defaultValue={todayIST()}
              />
            </label>
            <small>Without an amount, only completion is recorded.</small>
          </>
        ) : (
          <p>
            Permanently delete “{dialog.item.title}” and all its dates, photos,
            payments and reminders for everyone in this home?
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <div className={styles.row}>
          <button
            className={change === "delete" ? styles.danger : styles.primary}
            disabled={busy}
          >
            {busy
              ? "Saving…"
              : change === "create" || change === "edit"
                ? "Save item"
                : label}
          </button>
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function Items({
  home,
  photoRevision,
}: {
  home: { id: string; role: string };
  photoRevision: number;
}) {
  const [data, setData] = useState<DueDashboard | null>(null);
  const items = data?.items;
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);
  const [dialog, open] = useState<Dialog | null>(null);
  const [revision, reload] = useState(0);
  const [day, setDay] = useState(todayIST);
  const canWrite = home.role !== "Viewer";
  useEffect(() => {
    let active = true;
    request({ action: "dashboard", home: home.id })
      .then((data) => {
        if (active) {
          setData(data);
          setError("");
        }
      })
      .catch((e) => {
        if (active) {
          setData(null);
          setError(message(e));
        }
      });
    return () => {
      active = false;
    };
  }, [home, revision, day]);
  async function save(fields: FormData) {
    if (!dialog) return;
    try {
      await request({
        action: "item",
        home: home.id,
        change: dialog.change,
        target: dialog.change === "create" ? dialog.id : dialog.item.id,
        version: dialog.change === "create" ? 0 : dialog.item.version,
        sequence: dialog.change === "create" ? 1 : dialog.item.sequence,
        fields: Object.fromEntries(fields),
      });
      open(null);
    } finally {
      reload((v) => v + 1);
    }
  }

  useEffect(() => {
    let slot = Math.floor((Date.now() - 12600000) / 86400000);
    const tick = () => {
      setDay(todayIST());
      const next = Math.floor((Date.now() - 12600000) / 86400000);
      if (slot !== next) {
        slot = next;
        reload((v) => v + 1);
      }
    };
    const timer = setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);
  const today = day;
  const summary = dashboard(items ?? [], today);
  const month = new Date(today).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  return (
    <section className={styles.items}>
      {data && (
        <Inbox home={home} data={data} refresh={() => reload((v) => v + 1)} />
      )}
      {items && (
        <div className={styles.summary}>
          <h2>{month} · IST</h2>
          <div className={styles.pair}>
            <div>
              Scheduled<strong>{rupees(summary.scheduled)}</strong>
            </div>
            <div>
              Paid<strong>{rupees(summary.paid)}</strong>
            </div>
          </div>
          {summary.missing > 0 && (
            <small>{summary.missing} due this month without an amount</small>
          )}
        </div>
      )}
      <div className={styles.row}>
        <h2>Due dates</h2>
        {canWrite && (
          <button onClick={() => setScanning(true)}>Scan bill</button>
        )}
        {canWrite && (
          <button
            className={styles.primary}
            onClick={() => open({ change: "create", id: crypto.randomUUID() })}
          >
            Add item
          </button>
        )}
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : !items ? (
        <p>Loading due dates…</p>
      ) : items.length === 0 ? (
        <p>No due dates yet.</p>
      ) : (
        (
          [
            ["Overdue", summary.overdue],
            ["Upcoming", summary.upcoming],
            ["Completed", summary.done],
          ] as const
        ).map(
          ([title, group]) =>
            group.length > 0 && (
              <div key={title} data-group={title} className={styles.group}>
                <h3>
                  {title} · {group.length}
                </h3>
                {group.map((item) => (
                  <article key={item.id + ":" + item.sequence}>
                    <div className={styles.row}>
                      <small>{kinds[item.kind]}</small>
                      <time dateTime={item.due}>
                        {item.kind === "insurance" ? "Renewal · " : ""}
                        {date(item.due)}
                      </time>
                    </div>
                    <h3>{item.title}</h3>
                    {item.subject && <div>{item.subject}</div>}
                    <div>
                      {item.kind === "insurance" ? "Premium" : "Scheduled"} ·{" "}
                      {item.amount === null
                        ? "Not entered"
                        : rupees(item.amount)}
                      {item.estimated && " (estimate)"}
                    </div>
                    {item.kind === "insurance" && (
                      <Policy
                        home={home.id}
                        item={item}
                        key={item.version + ":" + revision}
                      />
                    )}
                    {item.unit && (
                      <div>
                        Every {item.count}{" "}
                        {item.count === 1 ? item.unit.slice(0, -1) : item.unit}{" "}
                        from{" "}
                        {item.basis === "completion"
                          ? "completion"
                          : "due date"}
                      </div>
                    )}
                    {["bill", "warranty", "service"].includes(item.kind) && (
                      <Photos
                        key={[
                          item.version,
                          revision,
                          home.role,
                          photoRevision,
                        ].join(":")}
                        item={item}
                        home={home}
                      />
                    )}
                    {item.completed && (
                      <strong>✓ Done · {date(item.completed)}</strong>
                    )}
                    {item.paid !== null && item.paidOn && (
                      <div>
                        Paid {rupees(item.paid)} on {date(item.paidOn)}
                      </div>
                    )}
                    {item.status === "open" && (
                      <div className={styles.row}>
                        <button onClick={() => downloadCalendar(item)}>
                          Add to calendar
                        </button>
                        <small>
                          One-time .ics file · export again if the date changes
                        </small>
                      </div>
                    )}
                    {canWrite && (
                      <div className={styles.row}>
                        {item.status === "open" && (
                          <button
                            onClick={() => open({ change: "complete", item })}
                          >
                            Mark done
                          </button>
                        )}
                        {item.latest !== false && (
                          <button
                            onClick={() => open({ change: "edit", item })}
                          >
                            Edit
                          </button>
                        )}
                        {home.role === "Owner" && (
                          <button
                            className={styles.danger}
                            onClick={() => open({ change: "delete", item })}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            ),
        )
      )}
      {scanning && canWrite && (
        <ScanBill
          home={home.id}
          close={() => setScanning(false)}
          review={(draft) => {
            setScanning(false);
            open({ change: "create", id: crypto.randomUUID(), draft });
          }}
        />
      )}
      {dialog && canWrite && (
        <ItemDialog dialog={dialog} save={save} close={() => open(null)} />
      )}
    </section>
  );
}
