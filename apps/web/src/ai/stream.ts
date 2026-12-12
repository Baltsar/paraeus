/** A chunk can end in the middle of a line. Only lines the sender finished are returned. */
export const splitFinished = (buffer: string): { finished: string[]; rest: string } => {
  const lines = buffer.split(/\r?\n/u);
  const rest = lines.pop() ?? "";
  return { finished: lines, rest };
};
