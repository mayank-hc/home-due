import { useEffect, useRef, useState } from "react";
import { type Item, kinds, todayIST, units } from "../../lib/items";
import { message, request } from "./request";
import styles from "./Homes.module.css";

type Dialog =
  | { change: "create"; id: string }
  | { change: "edit" | "complete" | "delete"; item: Item };
const rupees = (value: number) =>
  "₹" + (value / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const date = (value: string) =>
  new Date(value).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
  });

function Fields({ item }: { item?: Item }) {
  const [unit, setUnit] = useState<string>(item?.unit ?? "");
  return (
    <>
      <label>
        Category
        <select name="kind" defaultValue={item?.kind}>
          {Object.entries(kinds).map(([k, label]) => (
            <option key={k} value={k}>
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
          defaultValue={item?.title}
          placeholder="Electricity bill"
        />
      </label>
      <label>
        Appliance or label (optional)
        <input
          name="subject"
          maxLength={80}
          defaultValue={item?.subject ?? ""}
          placeholder="Kitchen RO"
        />
      </label>
      <small>
        Everyone in this home can read these fields. Leave out ID and policy
        numbers.
      </small>
      <div className={styles.pair}>
        <label>
          Due date
          <input
            type="date"
            min="1900-01-01"
            max="9999-12-31"
            name="due"
            required
            defaultValue={item?.due}
          />
        </label>
        <label>
          Amount (₹, optional)
          <input
            name="amount"
            inputMode="decimal"
            placeholder="0.00"
            defaultValue={item?.amount == null ? "" : String(item.amount / 100)}
          />
        </label>
      </div>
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
        <p>Interval saved for reference. Future dates aren’t generated yet.</p>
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
    create: "Add item",
    edit: "Edit item",
    complete: "Mark done",
    delete: "Delete item",
  }[change];
  useEffect(() => {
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
          <Fields item={dialog.change === "edit" ? dialog.item : undefined} />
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
            Permanently delete “{dialog.item.title}” and its due date for
            everyone in this home?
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

export function Items({ home }: { home: { id: string; role: string } }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState("");
  const [dialog, open] = useState<Dialog | null>(null);
  const [revision, reload] = useState(0);
  const canWrite = home.role !== "Viewer";
  useEffect(() => {
    let active = true;
    request({ action: "items", home: home.id })
      .then((data) => {
        if (active) {
          setItems(data);
          setError("");
        }
      })
      .catch((e) => {
        if (active) {
          setItems(null);
          setError(message(e));
        }
      });
    return () => {
      active = false;
    };
  }, [home, revision]);
  async function save(fields: FormData) {
    if (!dialog) return;
    try {
      await request({
        action: "item",
        home: home.id,
        change: dialog.change,
        target: dialog.change === "create" ? dialog.id : dialog.item.id,
        version: dialog.change === "create" ? 0 : dialog.item.version,
        fields: Object.fromEntries(fields),
      });
      open(null);
    } finally {
      reload((v) => v + 1);
    }
  }
  return (
    <section className={styles.items}>
      <div className={styles.row}>
        <h2>Due dates</h2>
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
        items.map((item) => (
          <article key={item.id}>
            <div className={styles.row}>
              <small>{kinds[item.kind]}</small>
              <time dateTime={item.due}>{date(item.due)}</time>
            </div>
            <h3>{item.title}</h3>
            {item.subject && <div>{item.subject}</div>}
            {item.amount !== null && (
              <div>Scheduled · {rupees(item.amount)}</div>
            )}
            {item.unit && (
              <div>
                Every {item.count}{" "}
                {item.count === 1 ? item.unit.slice(0, -1) : item.unit} from{" "}
                {item.basis === "completion" ? "completion" : "due date"}
              </div>
            )}
            {item.completed && <strong>✓ Done · {date(item.completed)}</strong>}
            {item.paid !== null && item.paidOn && (
              <div>
                Paid {rupees(item.paid)} on {date(item.paidOn)}
              </div>
            )}
            {canWrite && (
              <div className={styles.row}>
                {item.status === "open" && (
                  <button onClick={() => open({ change: "complete", item })}>
                    Mark done
                  </button>
                )}
                <button onClick={() => open({ change: "edit", item })}>
                  Edit
                </button>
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
        ))
      )}
      {dialog && canWrite && (
        <ItemDialog dialog={dialog} save={save} close={() => open(null)} />
      )}
    </section>
  );
}
