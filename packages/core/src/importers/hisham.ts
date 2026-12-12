import { normalizeDate } from "../dates";
import type { SourceDocument } from "../model";
import { asItem, createDocument, createOccurrenceCounter, emptyToNull, readString } from "./common";
import { markdownToPlain } from "./markdown";

const CONNECTOR = "hisham-json";
const MALFORMED_MESSAGE = `${CONNECTOR}: expected an array of notes with date, record_type, author, facility, record_id and content_md`;

/**
 * Reads the array that hisham-stack's anteckningar.py writes. Unknown keys are
 * ignored, because the exporter may add fields without warning.
 */
export const importHisham = (json: unknown, file: string): SourceDocument[] => {
  if (!Array.isArray(json)) {
    throw new Error(MALFORMED_MESSAGE);
  }

  const occurrenceOf = createOccurrenceCounter();
  return json.map((rawItem, index) => {
    const item = asItem(rawItem, MALFORMED_MESSAGE);
    const text = markdownToPlain(readString(item, "content_md", MALFORMED_MESSAGE));
    const date = normalizeDate(readString(item, "date", MALFORMED_MESSAGE));

    const title = emptyToNull(readString(item, "record_type", MALFORMED_MESSAGE));
    return createDocument({
      title,
      author: emptyToNull(readString(item, "author", MALFORMED_MESSAGE)),
      issuer: emptyToNull(readString(item, "facility", MALFORMED_MESSAGE)),
      date,
      text,
      connector: CONNECTOR,
      file,
      index,
      externalId: emptyToNull(readString(item, "record_id", MALFORMED_MESSAGE)),
      occurrence: occurrenceOf(date, title, text),
    });
  });
};
