import { copyFile, mkdir } from "node:fs/promises";

// Serve only pinned, local assets. No bill bytes or URLs go to a CDN.
await mkdir("public/ocr", { recursive: true });
for (const [name, path] of Object.entries({
  "worker.min.js": "tesseract.js/dist/worker.min.js",
  "tesseract-core-lstm.wasm.js":
    "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "eng.traineddata.gz":
    "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
  "pdf.mjs": "pdfjs-dist/build/pdf.min.mjs",
  "pdf.worker.mjs": "pdfjs-dist/build/pdf.worker.min.mjs",
  "pdf-license.txt": "pdfjs-dist/LICENSE",
  "ocr-license.txt": "tesseract.js/LICENSE.md",
  "core-license.txt": "tesseract.js-core/LICENSE",
  "worker-license.txt": "tesseract.js/dist/worker.min.js.LICENSE.txt",
}))
  await copyFile("node_modules/" + path, "public/ocr/" + name);
