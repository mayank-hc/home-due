import { useEffect, useState } from "react";
import { request } from "./request";
import styles from "./Homes.module.css";

async function device() {
  const registration = await navigator.serviceWorker?.getRegistration("/");
  return registration?.pushManager?.getSubscription();
}
export async function disconnectDevice() {
  const sub = await device();
  if (!sub) return;
  try {
    await request({ action: "pushOff", fields: sub.toJSON() });
  } finally {
    await sub.unsubscribe();
  }
}

export function DeviceAlerts() {
  const [preview, setPreview] = useState(false);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    let active = true;
    async function check() {
      if (!(
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window
      )) {
        setNote(
          "Use a supported browser. On iPhone or iPad, add HomeDue to your Home Screen and open it there.",
        );
        return;
      }
      setSupported(true);
      const sub = await device();
      if (sub && active) {
        const status = await request({
          action: "pushStatus",
          fields: sub.toJSON(),
        });
        if (active) {
          setOn(status?.active === true);
          setPreview(status?.preview === true);
        }
      }
    }
    check().catch(() => {
      if (active) setNote("Couldn’t check this device.");
    });
    return () => {
      active = false;
    };
  }, []);
  async function toggle() {
    setBusy(true);
    setNote("");
    try {
      if (on) {
        await disconnectDevice();
        setOn(false);
        return;
      }
      if ((await Notification.requestPermission()) !== "granted") {
        setNote(
          "Notifications are off. You can still use your inbox. To try again, allow notifications in browser settings.",
        );
        return;
      }
      const key = await request({ action: "pushKey" });
      if (!key) {
        setNote(
          "Device alerts aren’t configured here yet. Your inbox still works.",
        );
        return;
      }
      await navigator.serviceWorker.register("/sw.js");
      const manager = (await navigator.serviceWorker.ready).pushManager;
      const previous = await manager.getSubscription();
      if (previous) await previous.unsubscribe();
      const sub = await manager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key,
      });
      try {
        const result = await request({
          action: "pushOn",
          fields: sub.toJSON(),
        });
        setPreview(result.preview === true);
      } catch (e) {
        await sub.unsubscribe();
        throw e;
      }
      setOn(true);
    } catch {
      setNote(
        "Couldn’t update alerts. Try again later. Your inbox still works.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={styles.policy}>
      {supported && (
        <>
          <button disabled={busy} onClick={toggle}>
            {on ? "Turn off device alerts" : "Enable device alerts"}
          </button>
          <p>
            Generic notifications for all your homes with reminders enabled.
            Sign out to disconnect this browser.
          </p>
        </>
      )}
      {on && preview && (
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const sent = await request({ action: "pushFlush" });
              setNote(
                sent
                  ? "Sent to the push service."
                  : "No new alerts sent. Add a due item after enabling alerts, or retry later.",
              );
            } catch {
              setNote("Unable to check alerts. Try again later.");
            } finally {
              setBusy(false);
            }
          }}
        >
          Send pending preview alerts
        </button>
      )}
      {note && <p role="status">{note}</p>}
    </div>
  );
}
