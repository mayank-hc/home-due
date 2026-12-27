import { useLayoutEffect, useRef, useState } from "react";
import type { BillDraft, BillScan } from "../../lib/scan";
import { recognizeBill } from "./recognize";
import styles from "./Homes.module.css";

type Result = BillScan & { key: string };
export function ScanBill({
  home,
  close,
  review,
}: {
  home: string;
  close: () => void;
  review: (draft: BillDraft) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [scan, setScan] = useState<Result | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [attempted, setAttempted] = useState(false);
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => {
      controller.current?.abort();
      el.close();
    };
  }, []);
  async function start(file: File) {
    const control = new AbortController();
    controller.current = control;
    setScan(null);
    setBusy(true);
    setNotice("Preparing your bill…");
    setConsent(false);
    setRemaining(null);
    setAttempted(false);
    const timer = setTimeout(() => control.abort(), 120000);
    try {
      const result = await recognizeBill(file, control.signal, setNotice);
      control.signal.throwIfAborted();
      if (result.blocked) {
        setNotice(
          "Use only bills or receipts. Documents, policies and warranties aren’t eligible.",
        );
        return;
      }
      setScan({ ...result, key: crypto.randomUUID() });
      setNotice("Read on this device. Check the details before saving.");
      if (result.excerpt) {
        const response = await fetch("/api/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "status", home }),
          signal: control.signal,
        });
        if (response.ok) {
          const status = await response.json();
          if (status.enabled) setRemaining(status.remaining);
        }
      }
    } catch {
      setNotice(
        "Couldn’t finish reading the bill. Try a clearer file or enter it by hand.",
      );
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }
  async function cloud() {
    if (!scan?.excerpt || !consent || busy || attempted) return;
    const control = new AbortController();
    controller.current = control;
    setBusy(true);
    setAttempted(true);
    setNotice("Checking the reviewed lines…");
    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "scan",
          home,
          key: scan.key,
          excerpt: scan.excerpt,
          consent: true,
        }),
        signal: control.signal,
      });
      if (!response.ok) throw Error("unavailable");
      const result = await response.json();
      const next = { ...scan.draft };
      for (const k of ["amount", "due", "biller", "type"] as const)
        if (!next[k]) next[k] = result.draft[k];
      setScan({ ...scan, draft: next, excerpt: null });
      setNotice(
        "Check the suggestions before saving. " +
          result.remaining +
          " Gemini scans left this month.",
      );
    } catch {
      setNotice(
        "Try again later or enter it by hand. Your local draft is still available.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby="scan-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <h2 id="scan-title">Scan a bill or receipt</h2>
      <p>
        English text recognition runs on your device. Choose a JPEG, PNG or PDF
        up to 8 MB and five pages. Keep IDs, policies and warranties out.
      </p>
      <label>
        Choose bill or receipt
        <input
          type="file"
          accept="image/jpeg,image/png,application/pdf"
          disabled={busy}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (file) void start(file);
          }}
        />
      </label>
      <p role="status">{notice}</p>
      {scan && (
        <>
          <div className={styles.summary}>
            <div>
              Amount ·{" "}
              <strong>
                {scan.draft.amount ? "₹" + scan.draft.amount : "Enter by hand"}
              </strong>
            </div>
            <div>
              Due date · <strong>{scan.draft.due || "Enter by hand"}</strong>
            </div>
            {scan.draft.biller && <div>Biller · {scan.draft.biller}</div>}
            {scan.draft.type && <div>Bill type · {scan.draft.type}</div>}
          </div>
          {scan.excerpt &&
            remaining !== null &&
            !attempted &&
            (remaining === 0 ? (
              <p>
                No Gemini scans left this month. Resets on the 1st at midnight
                IST.
              </p>
            ) : (
              <fieldset className={styles.photos}>
                <legend>Optional Gemini check · {remaining} of 10 left</legend>
                <p>
                  Only these lines will leave your device. Google may use them
                  to improve its products. Even failed requests count.
                </p>
                <pre>{scan.excerpt}</pre>
                <label className={styles.consent}>
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  I confirm this bill or receipt excerpt contains no personal,
                  confidential or sensitive information and agree to send it.
                </label>
                <button disabled={!consent || busy} onClick={cloud}>
                  Send these lines to Gemini
                </button>
              </fieldset>
            ))}
        </>
      )}
      <div className={styles.row}>
        <button
          className={styles.primary}
          disabled={busy}
          onClick={() =>
            review(scan?.draft ?? { amount: "", due: "", biller: "", type: "" })
          }
        >
          {scan ? "Review and edit" : "Enter by hand"}
        </button>
        <button onClick={close}>Cancel</button>
      </div>
    </dialog>
  );
}
