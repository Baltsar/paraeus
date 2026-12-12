import type { MaskKind, MaskedNote } from "@paraeus/core";

export type Segment = { text: string } | { masked: MaskKind };

/**
 * The sent text cut into plain text and masked spans, so the yes sheet can
 * draw each masked number as a dark bar that names its kind. Only the spans
 * masking made become bars; a "[personnummer]" the writer typed stays text.
 */
export const maskedSegments = (note: MaskedNote): Segment[] => {
  const segments: Segment[] = [];
  let cursor = 0;
  note.masked.forEach((span, index) => {
    const start = note.starts[index];
    if (start === undefined || start < cursor) return;
    if (start > cursor) segments.push({ text: note.text.slice(cursor, start) });
    segments.push({ masked: span.kind });
    cursor = start + span.replacement.length;
  });
  if (cursor < note.text.length) segments.push({ text: note.text.slice(cursor) });
  return segments;
};
