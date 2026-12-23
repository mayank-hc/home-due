import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Item } from "../../lib/items";
import styles from "./Homes.module.css";

type Photo = { id: string; bytes: number };
export function Photos({
  home,
  item,
}: {
  home: { id: string; role: string };
  item: Item;
}) {
  const [files, setFiles] = useState<Photo[] | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<Blob | null>(null);
  const image = useRef<HTMLImageElement>(null);
  const visibility = useRef(0);
  const label = item.kind === "warranty" ? "Warranty photos" : "Receipt photos";
  useEffect(() => {
    // Invalidate a pending download even if focus returns before it finishes.
    const hide = () => {
      visibility.current++;
      setView(null);
    };
    window.addEventListener("blur", hide);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("blur", hide);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  useEffect(() => {
    if (!view || !image.current) return;
    const url = URL.createObjectURL(view);
    image.current.src = url;
    const timeout = setTimeout(() => setView(null), 60000);
    return () => {
      clearTimeout(timeout);
      URL.revokeObjectURL(url);
    };
  }, [view]);
  async function api(action: string, id?: string, body?: File) {
    const result = await fetch("/api/photos", {
      method: "POST",
      cache: "no-store",
      headers: {
        "x-home": home.id,
        "x-item": item.id,
        "x-sequence": String(item.sequence),
        "x-action": action,
        ...(id ? { "x-photo": id } : {}),
        ...(body ? { "x-confirm-photo": "yes" } : {}),
      },
      body,
    });
    if (result.ok && action === "open") return result.blob();
    const response = await result.json();
    if (!result.ok) throw new Error(response.message);
    return response.data;
  }
  async function run(action: string, id?: string, file?: File) {
    setBusy(true);
    setNotice("");
    setView(null);
    try {
      if (action === "open") {
        const start = visibility.current;
        const photo = await api("open", id);
        if (start === visibility.current && !document.hidden) setView(photo);
      } else {
        if (action !== "list") await api(action, id, file);
        setFiles(await api("list"));
        if (action !== "list")
          setNotice(action === "upload" ? "Photo saved." : "Photo removed.");
      }
    } catch (e) {
      if (action === "list") setFiles(null);
      setNotice(
        e instanceof Error &&
          !(e instanceof TypeError || e instanceof SyntaxError)
          ? e.message
          : "Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("image");
    if (
      !(file instanceof File) ||
      !["image/jpeg", "image/png"].includes(file.type) ||
      !file.size ||
      file.size > 2000000
    ) {
      setNotice("Choose a JPEG or PNG up to 2 MB.");
      return;
    }
    form.reset();
    void run("upload", undefined, file);
  }
  return (
    <section className={styles.photos}>
      <button
        aria-expanded={!!files}
        disabled={busy}
        onClick={() => {
          if (files) {
            setFiles(null);
            setView(null);
            setNotice("");
          } else void run("list");
        }}
      >
        {files ? "Close photos" : label}
      </button>
      {files && (
        <>
          {files.length === 0 && <p>No photos yet.</p>}
          {files.map(({ id, bytes }, i) => (
            <div className={styles.row} key={id}>
              <button disabled={busy} onClick={() => run("open", id)}>
                Open photo {i + 1}
              </button>
              <small>{Math.ceil(bytes / 1000)} KB</small>
              {home.role === "Owner" && (
                <button
                  disabled={busy}
                  className={styles.danger}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Remove photo " +
                          (i + 1) +
                          " for everyone in this home?",
                      )
                    )
                      void run("remove", id);
                  }}
                >
                  Remove photo {i + 1}
                </button>
              )}
            </div>
          ))}
          {view && (
            <>
              {/* Blob URLs must stay in this browser and bypass image optimization. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={image}
                alt={
                  item.kind === "warranty" ? "Warranty photo" : "Receipt photo"
                }
              />
              <button onClick={() => setView(null)}>Hide photo</button>
            </>
          )}
          {home.role !== "Viewer" && (
            <form onSubmit={upload}>
              <label>
                Choose {item.kind === "warranty" ? "warranty" : "receipt"} photo
                <input
                  type="file"
                  name="image"
                  accept="image/jpeg,image/png"
                  required
                />
              </label>
              <small>
                JPEG or PNG · 2 MB each · 20 MB per home. Everyone in this home
                can open the photo.
              </small>
              <label className={styles.consent}>
                <input type="checkbox" required />
                This is a receipt or warranty photo. It contains no ID document
                or insurance policy.
              </label>
              <button disabled={busy}>Save photo</button>
            </form>
          )}
        </>
      )}
      <div role="status">{busy ? "Working…" : notice}</div>
    </section>
  );
}
