/** What a file put in is, as far as Paraeus can tell before reading it. */
export type IntakeKind = "record" | "saved" | "text" | "pdf" | "image" | "audio" | "other";

/** What can be read today, all of it in the browser. The others are recognised and said so, never guessed at. */
export const READABLE: ReadonlySet<IntakeKind> = new Set<IntakeKind>(["record", "saved", "text", "pdf", "image"]);

const IMAGE = new Set(["jpg", "jpeg", "png", "heic", "heif", "webp", "gif", "tif", "tiff"]);
const AUDIO = new Set(["m4a", "mp3", "wav", "aac", "ogg", "oga", "opus", "caf"]);

// The type first, then the name: a phone often gives a file no type.
export const kindOf = (file: { name: string; type: string }): IntakeKind => {
  const extension = file.name.toLowerCase().split(".").pop() ?? "";
  const type = file.type.toLowerCase();
  if (type === "application/pdf" || extension === "pdf") return "pdf";
  if (type.startsWith("image/") || IMAGE.has(extension)) return "image";
  if (type.startsWith("audio/") || AUDIO.has(extension)) return "audio";
  if (type === "application/zip" || type === "application/x-zip-compressed" || extension === "zip") return "saved";
  if (type === "application/json" || extension === "json") return "record";
  if (type === "text/plain" || extension === "txt") return "text";
  return "other";
};
