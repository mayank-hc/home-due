import { useState } from "react";
import type { Item } from "../../lib/items";
import { message, request } from "./request";
import { DeviceAlerts } from "./DeviceAlerts";
import styles from "./Homes.module.css";

export type DueDashboard = {
  enabled: boolean;
  items: Item[];
  reminders: {
    id: string;
    title: string;
    due: string;
    offset: number;
    read: boolean;
  }[];
};
export function Inbox({
  data,
  home,
  refresh,
}: {
  data: DueDashboard;
  home: { id: string; role: string };
  refresh: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function change(target?: string) {
    setBusy(true);
    setError("");
    try {
      await request({
        home: home.id,
        action: target ? "read" : "enable",
        target,
      });
      refresh();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={styles.inbox} aria-label="Reminders">
      {data.enabled ? (
        <>
          <h2>
            My reminders · {data.reminders.filter((r) => !r.read).length} unread
          </h2>
          <DeviceAlerts />
          {data.reminders.length === 0 && (
            <p>No reminders yet. Alerts start at 9 am IST.</p>
          )}
          {data.reminders.map((r) => (
            <div key={r.id} className={styles.row}>
              <div>
                <strong>{r.title}</strong>
                <br />
                <small>
                  Due{" "}
                  {new Date(r.due).toLocaleDateString("en-IN", {
                    dateStyle: "medium",
                    timeZone: "Asia/Kolkata",
                  })}{" "}
                  ·{" "}
                  {r.offset === 0 ? "Due date alert" : r.offset + "-day alert"}
                </small>
              </div>
              {r.read ? (
                <small>Read</small>
              ) : (
                <button disabled={busy} onClick={() => change(r.id)}>
                  Mark read
                </button>
              )}
            </div>
          ))}
        </>
      ) : (
        <>
          <h2>Rollover and reminders</h2>
          <p>
            Enabling this for the whole home adds repeating dates, including
            missed ones, and personal reminders. Missed dates stay open until
            marked done.
          </p>
          {home.role === "Owner" ? (
            <button disabled={busy} onClick={() => change()}>
              Enable rollover
            </button>
          ) : (
            <small>Only the Owner can enable this.</small>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
