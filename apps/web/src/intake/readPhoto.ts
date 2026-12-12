import { createWorker, OEM } from "tesseract.js";

// The engine, its worker and the Swedish model are the app's own files (see
// vite.config.ts), so a photo is read here and nothing is fetched from elsewhere.
const FOLDER = `${import.meta.env.BASE_URL}${import.meta.env.VITE_PARAEUS_OCR ?? ""}`;
// The long side a photo is brought down to before it is read: sharp enough for
// printed text, and a phone's 12 MP photo is read in seconds instead of a minute.
const LONGEST_SIDE = 2400;

export type PhotoOutcome = { ok: true; text: string; confidence: number } | { ok: false; reason: "format" | "unreadable" };

export type PhotoReader = {
  read: (file: File, progress: (share: number) => void) => Promise<PhotoOutcome>;
  stop: () => Promise<void>;
};

// The photo as the browser shows it, turned the right way up and no larger than
// it needs to be. Null when this browser cannot open the format (HEIC in Chrome).
const drawn = async (file: File): Promise<HTMLCanvasElement | null> => {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return null;
  }
  const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (context !== null) context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return context === null ? null : canvas;
};

/** One OCR engine for a batch of photos, started on demand and stopped after. */
export const openPhotoReader = async (): Promise<PhotoReader> => {
  let report: (share: number) => void = () => undefined;
  const worker = await createWorker("swe", OEM.LSTM_ONLY, {
    workerPath: `${FOLDER}/worker.min.js`,
    corePath: FOLDER,
    langPath: FOLDER,
    // A blob worker would fall outside the CSP's worker-src 'self'.
    workerBlobURL: false,
    // Nothing is kept in IndexedDB; the service worker caches the files instead.
    cacheMethod: "none",
    logger: (message) => {
      if (message.status === "recognizing text") report(message.progress);
    },
  });
  return {
    read: async (file, progress) => {
      const canvas = await drawn(file);
      if (canvas === null) return { ok: false, reason: "format" };
      report = progress;
      try {
        const { data } = await worker.recognize(canvas);
        return { ok: true, text: data.text.trim(), confidence: data.confidence };
      } catch {
        return { ok: false, reason: "unreadable" };
      } finally {
        report = () => undefined;
      }
    },
    stop: async () => {
      await worker.terminate();
    },
  };
};
