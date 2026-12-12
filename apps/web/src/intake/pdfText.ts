/** A piece of a page's text as pdf.js gives it, or a marker it puts between pieces. */
export type PdfTextPiece = { str: string; hasEOL: boolean } | { type: string };

// A page's text in the lines the PDF lays out: pdf.js marks where a line ends,
// and the pieces of one line are joined as they come. Space inside a line is
// kept to one, and more than one empty line in a row to one.
export const pdfPageText = (pieces: readonly PdfTextPiece[]): string => {
  const parts: string[] = [];
  for (const piece of pieces) {
    if (!("str" in piece)) continue;
    parts.push(piece.str);
    if (piece.hasEOL) parts.push("\n");
  }
  return parts
    .join("")
    .split("\n")
    .map((line) => line.replace(/[ \t ]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
};
