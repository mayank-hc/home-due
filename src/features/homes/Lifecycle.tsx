import { useState } from "react";
import styles from "./Homes.module.css";

type Props = {
  home?: {
    id: string;
    name: string;
    role: string;
    members: { id: string; label: string; self: boolean }[];
  };
  owned: string[];
  email: string;
  busy: boolean;
  save: (body: Record<string, string>, success: string) => Promise<void>;
};

export function Lifecycle({ home, owned, email, busy, save }: Props) {
  const [mode, setMode] = useState<
    "transfer" | "deleteHome" | "eraseAccount" | null
  >(null);
  const [typed, setTyped] = useState("");
  const [target, setTarget] = useState("");
  const recipient = home?.members.find((m) => !m.self && m.id === target);
  const account = mode === "eraseAccount";
  const confirmation = account ? email : home?.name;
  const blocked = account && owned.length > 0;
  function reset() {
    setMode(null);
    setTyped("");
    setTarget("");
  }
  const ready =
    !busy &&
    !blocked &&
    !!confirmation &&
    typed === confirmation &&
    (mode !== "transfer" || !!recipient);
  return (
    <details
      className={styles.settings}
      onToggle={(event) => {
        if (!event.currentTarget.open) reset();
      }}
    >
      <summary>Home and account settings</summary>
      {!mode ? (
        <div className={styles.row}>
          {home?.role === "Owner" && (
            <>
              <button disabled={busy} onClick={() => setMode("transfer")}>
                Transfer ownership
              </button>
              <button disabled={busy} onClick={() => setMode("deleteHome")}>
                Delete home
              </button>
            </>
          )}
          <button disabled={busy} onClick={() => setMode("eraseAccount")}>
            Delete account
          </button>
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!ready) return;
            if (account)
              void save(
                { action: "eraseAccount", email: typed },
                "Account deleted.",
              );
            else if (home)
              void save(
                { action: mode, home: home.id, name: typed, target },
                mode === "transfer"
                  ? "Ownership transferred. You are now an Editor."
                  : "Home deleted. Photo cleanup is queued.",
              );
            reset();
          }}
        >
          {account ? (
            blocked ? (
              <p role="alert">
                Transfer ownership or delete each home you own first. Select the
                home above to manage it. Homes you own include{" "}
                {owned.join(", ")}.
              </p>
            ) : (
              <p>
                Permanently delete your account and leave all homes. Shared
                items and photos will stay with each home’s Owner. You will lose
                access on all devices.
              </p>
            )
          ) : mode === "transfer" ? (
            <>
              <p>
                You’ll become an Editor and lose Owner controls. Pending
                invitations will be revoked. Only the new Owner can transfer
                this home back.
              </p>
              {home && home.members.length > 1 ? (
                <label>
                  New Owner
                  <select
                    required
                    value={target}
                    onChange={(e) => {
                      setTarget(e.target.value);
                      setTyped("");
                    }}
                  >
                    <option value="">Choose a member</option>
                    {home.members
                      .filter((m) => !m.self)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                  </select>
                </label>
              ) : (
                <p>
                  Invite someone and wait for them to join before transferring
                  ownership.
                </p>
              )}
            </>
          ) : (
            <p>
              Permanently delete this home for everyone, including items,
              policies, reminders, photos and invitations. Stored photos will be
              queued for removal. This cannot be undone.
            </p>
          )}
          {!blocked && (mode !== "transfer" || recipient) && (
            <label>
              Type <strong>{confirmation}</strong> to confirm
              <input
                aria-label={account ? "Confirm email" : "Confirm home name"}
                autoComplete="off"
                spellCheck={false}
                required
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
              />
            </label>
          )}
          <div className={styles.row}>
            <button type="button" disabled={busy} onClick={reset}>
              Cancel
            </button>
            {!blocked && (
              <button
                className={styles.destructive}
                type="submit"
                disabled={!ready}
              >
                {account
                  ? "Permanently delete account"
                  : mode === "transfer"
                    ? "Confirm transfer"
                    : "Permanently delete home"}
              </button>
            )}
          </div>
        </form>
      )}
    </details>
  );
}
