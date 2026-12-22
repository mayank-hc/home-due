"use client";
import { useEffect, useState, type FormEvent } from "react";
import { disconnectDevice } from "../homes/DeviceAlerts";
import { Homes } from "../homes/Homes";
import frame from "../../app/page.module.css";
import Signup from "./Signup";
import styles from "./Signup.module.css";

type Screen = "signin" | "signup" | "recover" | "reset" | "account";
type Action = "session" | "logout" | "signin" | "recover" | "reset";
const titles = {
  signin: "Welcome back",
  recover: "Forgot your password?",
  reset: "Choose a new password",
};
const labels = {
  signin: "Sign in",
  recover: "Send reset code",
  reset: "Update password",
};
async function call(action: Action, values: Record<string, string> = {}) {
  const response = await fetch("/api/account", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...values }),
    cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || "Please try again.");
  return result as { message: string; email?: string };
}
export function Account({ children }: { children: React.ReactNode }) {
  const [screen, setScreen] = useState<Screen>("signin");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  function go(next: Screen, message = "") {
    setScreen(next);
    setNotice(message);
    setError("");
    setVisible(false);
  }
  useEffect(() => {
    let active = true;
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
    call("session")
      .then(({ email }) => {
        if (active && email) {
          setEmail(email);
          setScreen("account");
        }
      })
      .catch(() => {
        if (active)
          setError("Couldn’t check your session. Reload or sign in again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    function sync(event: StorageEvent) {
      if (event.key === "homedue-session-change") window.location.reload();
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener("storage", sync);
    window.addEventListener("pageshow", restore);
    return () => {
      active = false;
      window.removeEventListener("storage", sync);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || screen === "signup") return;
    const fields = new FormData(event.currentTarget);
    const resend =
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute("name") ===
      "resend";
    const action = resend
      ? "recover"
      : screen === "account"
        ? "logout"
        : screen;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const password = String(fields.get("password") ?? "");
      if (action === "reset" && password !== fields.get("repeat")) {
        setError("The passwords don’t match.");
        return;
      }
      if (action === "logout")
        await disconnectDevice().catch(() => {
          /* Never block sign-out on a push provider. */
        });
      const result = await call(
        action,
        action === "logout"
          ? {}
          : action === "recover"
            ? { email }
            : { email, password, code: String(fields.get("code") ?? "") },
      );
      if (action === "recover") {
        go("reset", resend ? "Check your inbox for a new code." : "");
        return;
      }
      if (action === "reset") {
        go("signin", result.message);
        return;
      }
      if (action === "signin" && result.email) {
        setEmail(result.email);
        go("account");
      } else {
        setEmail("");
        go("signin", result.message);
      }
      try {
        localStorage.setItem("homedue-session-change", String(Date.now()));
      } catch {
        /* Cookies still work if local storage is disabled. */
      }
    } catch (e) {
      setError(
        e instanceof Error &&
          !(e instanceof TypeError) &&
          !(e instanceof SyntaxError)
          ? e.message
          : "Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (screen === "account")
    return (
      <Homes
        email={email}
        signOut={
          <form onSubmit={submit}>
            {error && <p role="alert">{error}</p>}
            <button disabled={busy}>Sign out</button>
          </form>
        }
      />
    );
  return (
    <main className={frame.shell}>
      {children}
      <section className={frame.right}>
        {loading ? (
          <p role="status">Checking your account…</p>
        ) : screen === "signup" ? (
          <Signup onSignIn={() => go("signin")} />
        ) : (
          <div className={styles.panel}>
            <div aria-live="polite">
              <h1>{titles[screen]}</h1>
              <p>
                {screen === "signin" ? (
                  "Sign in to your HomeDue account."
                ) : screen === "recover" ? (
                  "Enter your account email to request a reset code."
                ) : (
                  <>
                    If an account exists for <strong>{email}</strong>, enter the
                    eight-digit code from your email within 15 minutes.
                  </>
                )}
              </p>
              {notice && <p role="status">{notice}</p>}
            </div>
            <form key={screen} method="post" onSubmit={submit}>
              {(screen === "signin" || screen === "recover") && (
                <>
                  <label htmlFor="account-email">Email address</label>
                  <input
                    id="account-email"
                    type="email"
                    name="email"
                    autoComplete="username"
                    placeholder="you@example.com"
                    required
                    maxLength={254}
                    value={email}
                    readOnly={busy}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </>
              )}
              {screen === "reset" && (
                <>
                  <label htmlFor="reset-code">Reset code</label>
                  <input
                    id="reset-code"
                    name="code"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    pattern="[0-9]{8}"
                    maxLength={8}
                    required
                  />
                </>
              )}
              {(screen === "signin" || screen === "reset") && (
                <>
                  <label htmlFor="account-password">
                    {screen === "reset" ? "New password" : "Password"}
                  </label>
                  <div className={styles.password}>
                    <input
                      id="account-password"
                      type={visible ? "text" : "password"}
                      autoComplete={
                        screen === "signin"
                          ? "current-password"
                          : "new-password"
                      }
                      name="password"
                      minLength={10}
                      maxLength={72}
                      required
                      readOnly={busy}
                    />
                    <button type="button" onClick={() => setVisible(!visible)}>
                      {visible ? "Hide" : "Show"}
                    </button>
                  </div>
                  {screen === "reset" && (
                    <>
                      <small>Use 10 to 72 characters.</small>
                      <label htmlFor="repeat">Confirm new password</label>
                      <input
                        id="repeat"
                        name="repeat"
                        type="password"
                        autoComplete="new-password"
                        minLength={10}
                        maxLength={72}
                        required
                        readOnly={busy}
                      />
                    </>
                  )}
                </>
              )}
              {error && <p role="alert">{error}</p>}
              <button className={styles.cta} disabled={busy}>
                {busy ? "Please wait…" : labels[screen]}
                <span aria-hidden>→</span>
              </button>
              <div className={styles.links}>
                {screen === "signin" ? (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => go("recover")}
                    >
                      Forgot password?
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => go("signup")}
                    >
                      Create account
                    </button>
                  </>
                ) : (
                  <>
                    {screen === "reset" && (
                      <button name="resend" formNoValidate disabled={busy}>
                        Resend code
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => go("signin")}
                    >
                      Back to sign in
                    </button>
                  </>
                )}
              </div>
            </form>
          </div>
        )}
      </section>
    </main>
  );
}
