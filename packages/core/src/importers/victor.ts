import { normalizeDate } from "../dates";
import type { SourceDocument } from "../model";
import { asItem, createDocument, createOccurrenceCounter, emptyToNull, readString } from "./common";

const CONNECTOR = "victor-json";
const MALFORMED_MESSAGE = `${CONNECTOR}: expected an array of notes with title, date, author and body`;

/**
 * Reads the array that VictorStaflin's entriesToJSON writes. Unknown keys are
 * ignored, because the exporter may add fields without warning.
 */
export const importVictor = (json: unknown, file: string): SourceDocument[] => {
  if (!Array.isArray(json)) {
    throw new Error(MALFORMED_MESSAGE);
  }

  const occurrenceOf = createOccurrenceCounter();
  return json.map((rawItem, index) => {
    const item = asItem(rawItem, MALFORMED_MESSAGE);
    const text = readString(item, "body", MALFORMED_MESSAGE);
    const date = normalizeDate(readString(item, "date", MALFORMED_MESSAGE));

    const title = emptyToNull(readString(item, "title", MALFORMED_MESSAGE));
    return createDocument({
      title,
      author: emptyToNull(readString(item, "author", MALFORMED_MESSAGE)),
      issuer: null,
      date,
      text,
      connector: CONNECTOR,
      file,
      index,
      externalId: null,
      occurrence: occurrenceOf(date, title, text),
    });
  });
};
