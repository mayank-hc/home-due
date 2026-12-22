"use client";
import { createClient } from "@supabase/supabase-js";
import { useState, type FormEvent } from "react";
import styles from "./Signup.module.css";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const auth =
  url && key
    ? createClient(url, key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      }).auth
    : null;

export default function Signup({ onSignIn }: { onSignIn: () => void }) {
  const [step, setStep] = useState<"signup" | "verify" | "done">("signup");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !auth) return;
    const form = new FormData(event.currentTarget);
    const address = email.trim().toLowerCase();
    setBusy(true);
    setMessage("");
    try {
      if (!/^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(address)) {
        setMessage("Enter a valid email address.");
        return;
      }
      if (step === "signup") {
        const { data, error } = await auth.signUp({
          email: address,
          password: String(form.get("password")),
        });
        if (error) throw error;
        if (data.session || !data.user) {
          await auth.signOut({ scope: "local" });
          setMessage(
            "Email verification isn’t configured. Contact HomeDue before retrying.",
          );
          return;
        }
        setEmail(address);
        setStep("verify");
        setShow(false);
      } else if (
        (event.nativeEvent as SubmitEvent).submitter?.getAttribute("name") ===
        "resend"
      ) {
        const { error } = await auth.resend({ type: "signup", email: address });
        if (error) throw error;
        setMessage("Check your inbox for a new code.");
      } else {
        const { data, error } = await auth.verifyOtp({
          type: "email",
          email: address,
          token: String(form.get("code")).trim(),
        });
        if (error) throw error;
        if (!data.user?.email_confirmed_at) throw Error();
        await auth.signOut({ scope: "local" });
        setStep("done");
      }
    } catch (e) {
      const err = e as { status?: number; message?: string; code?: string };
      if (err.status === 429)
        setMessage("Please wait a minute before trying again.");
      else if (err.message?.includes("permanent email"))
        setMessage(
          "Temporary email addresses aren’t supported. Use a permanent email address.",
        );
      else if (
        err.code === "otp_expired" ||
        (step === "verify" && err.status === 403)
      )
        setMessage(
          "That code is invalid or expired. Check it or request another.",
        );
      else
        setMessage(
          "We couldn’t complete that request. Check your connection and try again.",
        );
    } finally {
      setBusy(false);
    }
  }
  function restart() {
    setStep("signup");
    setMessage("");
    setShow(false);
  }
  return (
    <div className={styles.panel}>
      <div className={styles.progress} aria-hidden>
        <i />
        <i className={step !== "signup" ? styles.active : undefined} />
      </div>
      <div aria-live="polite">
        <h1>
          {step === "signup"
            ? "Create your account"
            : step === "verify"
              ? "Check your email"
              : "Email verified"}
        </h1>
        <p>
          {step === "signup" ? (
            "Use an email address you’ll keep. We’ll send you a verification code."
          ) : step === "verify" ? (
            <>
              Enter the code we sent to <strong>{email}</strong>.
            </>
          ) : (
            "Your HomeDue account is ready. Sign in to continue."
          )}
        </p>
      </div>
      {step !== "done" && (
        <form key={step} onSubmit={submit} method="post">
          {step === "signup" ? (
            <>
              <label htmlFor="email">Email address</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                readOnly={busy}
              />
              <label htmlFor="password">Password</label>
              <div className={styles.password}>
                <input
                  id="password"
                  name="password"
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={10}
                  maxLength={72}
                  required
                  aria-describedby="hint"
                  readOnly={busy}
                />
                <button type="button" onClick={() => setShow(!show)}>
                  {show ? "Hide" : "Show"}
                </button>
              </div>
              <small id="hint">Use at least 10 characters.</small>
            </>
          ) : (
            <>
              <label htmlFor="code">Verification code</label>
              <input
                id="code"
                name="code"
                type="text"
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{8}"
                maxLength={8}
                placeholder="8-digit code"
                required
              />
            </>
          )}
          <button className={styles.cta} disabled={!auth || busy}>
            {busy
              ? "Please wait…"
              : step === "signup"
                ? "Send verification code"
                : "Verify email"}{" "}
            <span aria-hidden>→</span>
          </button>
          {step === "verify" && (
            <div className={styles.links}>
              <button name="resend" formNoValidate disabled={busy}>
                Resend code
              </button>
              <button type="button" disabled={busy} onClick={restart}>
                Change email
              </button>
            </div>
          )}
          {!auth && <p role="status">Signup is waiting for Supabase setup.</p>}
          {message && <p role="alert">{message}</p>}
        </form>
      )}
      <div className={styles.links}>
        <button disabled={busy} onClick={onSignIn}>
          {step === "done" ? "Sign in" : "Back to sign in"}
        </button>
      </div>
    </div>
  );
}
