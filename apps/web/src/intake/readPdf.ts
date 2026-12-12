import { getDocument, GlobalWorkerOptions, type PDFDocumentLoadingTask } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { pdfPageText } from "./pdfText";

// Loaded only when a PDF is put in. The worker is one of the app's own files.
GlobalWorkerOptions.workerSrc = workerUrl;

export type PdfOutcome = { ok: true; text: string } | { ok: false; reason: "locked" | "unreadable" };

/** The text layer of a PDF, read in the browser. A scanned PDF has none and gives empty text. */
export const readPdf = async (file: File): Promise<PdfOutcome> => {
  let task: PDFDocumentLoadingTask | null = null;
  try {
    // Text needs no fonts and no WebAssembly image decoders, so none are loaded.
    task = getDocument({ data: new Uint8Array(await file.arrayBuffer()), useWasm: false, disableFontFace: true, useSystemFonts: false });
    const pdf = await task.promise;
    const pages: string[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = await pdf.getPage(number);
      pages.push(pdfPageText((await page.getTextContent()).items));
      page.cleanup();
    }
    return { ok: true, text: pages.filter((page) => page !== "").join("\n\n") };
  } catch (error) {
    return { ok: false, reason: error instanceof Error && error.name === "PasswordException" ? "locked" : "unreadable" };
  } finally {
    await task?.destroy();
  }
};
