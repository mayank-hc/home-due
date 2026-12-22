import { Account } from "../features/signup/Account";
import styles from "./page.module.css";
export default function Page() {
  return (
    <main className={styles.shell}>
      <section className={styles.scene}>
        <div className={styles.brand}>
          <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden>
            <path
              d="M5 17 20 5 35 17V34H5Z"
              fill="none"
              stroke="#ffc673"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path
              d="m13 22 5 5 10-11"
              stroke="white"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </svg>
          HomeDue
        </div>
        <div className={styles.pitch}>
          <h2>
            Every due date,
            <br />
            <em>under one roof.</em>
          </h2>
          <p>
            Keep bills, renewals and service dates together for your whole
            household.
          </p>
        </div>
      </section>
      <section className={styles.right}>
        <Account />
      </section>
    </main>
  );
}
