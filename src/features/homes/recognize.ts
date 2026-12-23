import type { Worker as OCRWorker } from "tesseract.js";
import { parseBill } from "../../lib/scan";

const maxPages = 5;
async function pages(
  file: File,
  signal: AbortSignal,
  read: (canvas: HTMLCanvasElement, n: number, total: number) => Promise<void>,
) {
  if (file.size < 1 || file.size > 8000000) throw Error("size");
  const canvas = document.createElement("canvas");
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (
    file.type === "application/pdf" &&
    String.fromCharCode(...head.slice(0, 5)) === "%PDF-"
  ) {
    const url = "/ocr/pdf.mjs";
    const pdf: typeof import("pdfjs-dist") = await import(
      /* webpackIgnore: true */ url
    );
    pdf.GlobalWorkerOptions.workerSrc = "/ocr/pdf.worker.mjs";
    const task = pdf.getDocument({
      data: await file.arrayBuffer(),
      useWasm: false,
      useWorkerFetch: false,
      useSystemFonts: true,
      maxImageSize: 20000000,
      enableXfa: false,
      verbosity: 0,
    });
    const stop = () => {
      void task.destroy();
    };
    signal.addEventListener("abort", stop, { once: true });
    try {
      task.onPassword = stop;
      const doc = await task.promise;
      if (doc.numPages > maxPages) throw Error("pages");
      for (let i = 1; i <= doc.numPages; i++) {
        signal.throwIfAborted();
        const page = await doc.getPage(i);
        const view = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: Math.min(3, 2200 / Math.max(view.width, view.height)),
        });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvas, viewport }).promise;
        await read(canvas, i, doc.numPages);
        page.cleanup();
      }
    } finally {
      signal.removeEventListener("abort", stop);
      await task.destroy();
    }
    return;
  }
  if (!(
    (file.type === "image/png" && head[0] === 137 && head[1] === 80) ||
    (file.type === "image/jpeg" && head[0] === 255 && head[1] === 216)
  ))
    throw Error("type");
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 20000000) throw Error("pixels");
    const ratio = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.round(bitmap.width * ratio);
    canvas.height = Math.round(bitmap.height * ratio);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }
  await read(canvas, 1, 1);
}

export async function recognizeBill(
  file: File,
  signal: AbortSignal,
  progress: (text: string) => void,
) {
  let worker: OCRWorker | undefined;
  const texts: string[] = [];
  let rejectStop: () => void;
  const stopped = new Promise<never>((_, reject) => {
    rejectStop = () => reject(Error("cancelled"));
  });
  void stopped.catch(() => {});
  const stop = () => {
    rejectStop();
    void worker?.terminate();
  };
  signal.addEventListener("abort", stop, { once: true });
  try {
    await pages(file, signal, async (canvas, n, total) => {
      signal.throwIfAborted();
      if (!worker) {
        progress("Loading English text recognition…");
        const { createWorker, OEM } = await import("tesseract.js");
        worker = await createWorker("eng", OEM.LSTM_ONLY, {
          workerPath: "/ocr/worker.min.js",
          corePath: "/ocr/tesseract-core-lstm.wasm.js",
          langPath: "/ocr",
          workerBlobURL: false,
          cacheMethod: "none",
          errorHandler: () => {},
        });
      }
      signal.throwIfAborted();
      progress("Reading page " + n + " of " + total + " on this device…");
      const { data } = await Promise.race([worker.recognize(canvas), stopped]);
      texts.push(data.text);
    });
    return parseBill(texts.join("\n"));
  } finally {
    signal.removeEventListener("abort", stop);
    await worker?.terminate();
  }
}
