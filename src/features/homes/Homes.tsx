"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import styles from "./Homes.module.css";
import { request, message } from "./request";
import { Lifecycle } from "./Lifecycle";
import { Items } from "./Items";

type Role = "Owner" | "Editor" | "Viewer";
type Home = {
  id: string;
  name: string;
  role: Role;
  members: { id: string; self: boolean; label: string; role: Role }[];
  pending: { id: string; hint: string; role: Role; expires: string }[];
};
type RequestData = Record<string, string>;
function leaveDeletedAccount() {
  try {
    localStorage.setItem("homedue-session-change", String(Date.now()));
  } catch {
    /* Storage may be disabled. */
  }
  window.location.replace("/");
}
export function Homes({
  email,
  signOut,
}: {
  email: string;
  signOut: ReactNode;
}) {
  const [homes, setHomes] = useState<Home[] | null>(null);
  const [photoRevision, invalidatePhotos] = useState(0);
  const [selected, select] = useState("");
  const [creating, setCreating] = useState(false);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const generation = useRef(0);
  const home = homes?.find((h) => h.id === selected) ?? homes?.[0];
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    try {
      const list = await request({ action: "list" });
      if (generation.current === current) {
        setHomes(list);
        setError("");
      }
    } catch (e) {
      if (generation.current === current) {
        setHomes(null);
        setError(message(e));
      }
    }
  }, []);
  useEffect(() => {
    function sync() {
      void refresh();
    }
    function readLink() {
      setToken(new URLSearchParams(location.hash.slice(1)).get("invite") ?? "");
    }
    readLink();
    sync();
    window.addEventListener("hashchange", readLink);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("focus", sync);
      window.removeEventListener("hashchange", readLink);
    };
  }, [refresh]);
  function dismiss() {
    history.replaceState(history.state, "", location.pathname);
    setToken("");
    setError("");
  }
  async function save(
    body: RequestData,
    success: string,
    form?: HTMLFormElement,
  ) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const id = await request(body);
      if (body.action === "eraseAccount") return leaveDeletedAccount();
      if (body.action === "deleteHome") {
        select("");
        setCreating(false);
      }
      if (body.action === "accept") dismiss();
      if (body.action === "create" || body.action === "accept") {
        select(id);
        setCreating(false);
      }
      form?.reset();
      setNotice(success);
      await refresh();
    } catch (e) {
      await refresh();
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  function manage(target: string, change: string, label: string) {
    if (
      (change === "remove" || change === "revoke") &&
      !confirm(
        (change === "remove"
          ? "Remove access for "
          : "Revoke the invitation for ") +
          label +
          "?",
      )
    )
      return;
    void save(
      { action: "manage", home: home!.id, target, change },
      "Family access updated.",
    );
  }
  return (
    <main className={styles.dashboard}>
      <header>
        <div className={styles.row}>
          <strong className={styles.brand}>HomeDue</strong>
          <span>{email}</span>
          {signOut}
        </div>
      </header>
      <div className={styles.content}>
        <nav className={styles.row}>
          {homes && homes.length > 1 && (
            <select
              aria-label="Switch home"
              value={home?.id}
              disabled={busy}
              onChange={(e) => {
                select(e.target.value);
                setCreating(false);
                setNotice("");
                setError("");
              }}
            >
              {homes.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} · {h.role}
                </option>
              ))}
            </select>
          )}
          {home && (
            <button onClick={() => setCreating(!creating)} disabled={busy}>
              {creating ? "Cancel" : "+ New home"}
            </button>
          )}
          <button
            disabled={busy}
            onClick={() => {
              setNotice("");
              invalidatePhotos((v) => v + 1);
              void refresh();
            }}
          >
            Refresh
          </button>
        </nav>
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
        {token && (
          <section>
            <h2>Family invitation</h2>
            <p>
              Only accept if you expected this invitation. The Owner will see
              your email address. If you used another address, sign out and sign
              in with the invited one.
            </p>
            <div className={styles.row}>
              <button
                className={styles.primary}
                disabled={busy}
                onClick={() =>
                  save({ action: "accept", token }, "You joined the home.")
                }
              >
                Accept invitation
              </button>
              <button disabled={busy} onClick={dismiss}>
                Dismiss
              </button>
            </div>
          </section>
        )}
        {!homes && !error && <p role="status">Loading your homes…</p>}
        {homes && (!home || creating) && !token ? (
          <section className={styles.hero}>
            <h1>{home ? "New home" : "Create your home"}</h1>
            <p>
              Give your household a name. You’ll be its Owner and can invite
              family next.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save(
                  {
                    action: "create",
                    name: String(new FormData(e.currentTarget).get("name")),
                  },
                  "Home created.",
                );
              }}
            >
              <label>
                Home name
                <input
                  name="name"
                  required
                  maxLength={60}
                  placeholder="Our Pune home"
                />
              </label>
              <button disabled={busy}>Create home</button>
            </form>
          </section>
        ) : (
          home && (
            <div key={home.id} className={styles.grid}>
              <div className={styles.left}>
                <section className={styles.hero}>
                  <small>{home.role}</small>
                  <h1>{home.name}</h1>
                </section>
                <Items home={home} photoRevision={photoRevision} />
              </div>
              <section>
                <h2>Family · {home.members.length}</h2>
                {home.members.map((member) => (
                  <div className={styles.member} key={member.id}>
                    <strong>{member.self ? "You" : member.label}</strong>
                    {home.role === "Owner" && member.role !== "Owner" ? (
                      <>
                        <select
                          disabled={busy}
                          aria-label={"Role for " + member.label}
                          value={member.role}
                          onChange={(e) =>
                            manage(member.id, e.target.value, member.label)
                          }
                        >
                          <option>Viewer</option>
                          <option>Editor</option>
                        </select>
                        <button
                          disabled={busy}
                          onClick={() =>
                            manage(member.id, "remove", member.label)
                          }
                        >
                          Remove
                        </button>
                      </>
                    ) : (
                      <span>{member.role}</span>
                    )}
                  </div>
                ))}
                {home.role === "Owner" && (
                  <>
                    <h2>Invite family</h2>
                    <p>
                      Everyone can see all household items, spending and full
                      insurance details, including policy numbers and people
                      covered. Editors can also add, edit and mark items done.
                    </p>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        const data = new FormData(form);
                        void save(
                          {
                            action: "invite",
                            home: home.id,
                            email: String(data.get("email")).trim(),
                            role: String(data.get("role")),
                          },
                          "Invitation sent. It expires in 48 hours.",
                          form,
                        );
                      }}
                    >
                      <label>
                        Family member’s email
                        <input
                          type="email"
                          name="email"
                          required
                          maxLength={254}
                          autoComplete="off"
                        />
                      </label>
                      <div className={styles.row}>
                        <select name="role" aria-label="Invitation role">
                          <option>Viewer</option>
                          <option>Editor</option>
                        </select>
                        <button className={styles.primary} disabled={busy}>
                          Send invitation
                        </button>
                      </div>
                    </form>
                    {home.pending.length > 0 && <h2>Pending invitations</h2>}
                    {home.pending.map((i) => (
                      <div className={styles.member} key={i.id}>
                        <span>
                          {i.hint} · {i.role}
                          <br />
                          Expires{" "}
                          {new Date(i.expires).toLocaleString("en-IN", {
                            timeZone: "Asia/Kolkata",
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}{" "}
                          IST
                        </span>
                        <button
                          disabled={busy}
                          onClick={() => manage(i.id, "revoke", i.hint)}
                        >
                          Revoke
                        </button>
                      </div>
                    ))}
                  </>
                )}
              </section>
            </div>
          )
        )}
        {homes && !token && !creating && (
          <Lifecycle
            key={(home?.id ?? "") + home?.role}
            home={home}
            owned={homes.filter((h) => h.role === "Owner").map((h) => h.name)}
            email={email}
            busy={busy}
            save={save}
          />
        )}
      </div>
    </main>
  );
}
