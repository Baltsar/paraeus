import { SourceDocumentSchema, type SourceDocument } from "../model";

/**
 * The same note reaches Paraeus twice when both exporters are used. The id is
 * content-based, so the later copy only fills fields the first copy lacked.
 */
export const mergeDocuments = (...lists: SourceDocument[][]): SourceDocument[] => {
  const merged: SourceDocument[] = [];
  const byId = new Map<string, number>();

  for (const document of lists.flat()) {
    const seenAt = byId.get(document.id);
    if (seenAt === undefined) {
      byId.set(document.id, merged.length);
      merged.push(document);
      continue;
    }

    const existing = merged[seenAt];
    if (existing === undefined) {
      continue;
    }
    merged[seenAt] = {
      ...existing,
      title: existing.title ?? document.title,
      author: existing.author ?? document.author,
      issuer: existing.issuer ?? document.issuer,
      receivedAt: existing.receivedAt ?? document.receivedAt,
    };
  }

  return merged.map((document) => SourceDocumentSchema.parse(document));
};
