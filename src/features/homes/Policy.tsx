import { useEffect, useRef, useState } from "react";
import type { Item } from "../../lib/items";
import { rupees } from "../../lib/dashboard";
import { request, message } from "./request";
import styles from "./Homes.module.css";

export function PolicyFields({ item }: { item?: Item }) {
  const existing = Boolean(item?.insurer);
  return (
    <fieldset className={styles.policy}>
      <legend>Insurance details</legend>
      <label>
        Insurer
        <input
          required
          name="insurer"
          maxLength={100}
          defaultValue={item?.insurer ?? ""}
        />
      </label>
      <label>
        Cover amount (₹)
        <input
          required
          name="cover"
          inputMode="decimal"
          defaultValue={item?.cover ? String(item.cover / 100) : ""}
        />
      </label>
      <small>
        Only the premium counts towards spend. Members can reveal the protected
        fields below.
        {existing ? " Leave either blank to keep its current value." : ""}
      </small>
      <label>
        Policy number
        <input
          required={!existing}
          name="policy"
          maxLength={120}
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      <label>
        People covered
        <input
          required={!existing}
          name="people"
          maxLength={500}
          autoComplete="off"
          spellCheck={false}
        />
      </label>
    </fieldset>
  );
}

export function Policy({ home, item }: { home: string; item: Item }) {
  const [details, setDetails] = useState<{
    policy: string;
    people: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  useEffect(() => {
    function hide() {
      generation.current++;
      setDetails(null);
      setBusy(false);
    }
    window.addEventListener("blur", hide);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("blur", hide);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  async function reveal() {
    if (details) {
      setDetails(null);
      return;
    }
    const current = ++generation.current;
    setBusy(true);
    setError("");
    try {
      const result = await request({
        action: "policy",
        home,
        target: item.id,
        version: item.version,
      });
      if (current === generation.current) setDetails(result);
    } catch (e) {
      if (current === generation.current) setError(message(e));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }
  if (!item.insurer || item.cover == null)
    return <small>Policy details haven’t been added yet.</small>;
  return (
    <div className={styles.policy}>
      <div>Insurer · {item.insurer}</div>
      <div>Cover · {rupees(item.cover)}</div>
      <div>Policy number · {details?.policy ?? "••••••"}</div>
      <div>People covered · {details?.people ?? "••••••"}</div>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} aria-expanded={Boolean(details)} onClick={reveal}>
        {details ? "Hide details" : "Reveal details"}
      </button>
    </div>
  );
}
