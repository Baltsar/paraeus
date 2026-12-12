/**
 * hisham-stack converts 1177's HTML with markdownify, which escapes characters
 * such as * and _ with a backslash and writes links as [text](url). Plain text
 * must match what VictorStaflin's exporter reads off the same page, or the same
 * note would get two ids.
 */
export const markdownToPlain = (md: string): string =>
  md
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*/g, "")
    .replace(/__/g, "")
    // Only the marker and its separating space go; a line break after it stays.
    .replace(/^#+[ \t]?/gm, "")
    .replace(/\\([\\`*_{}[\]()#+\-.!>|~])/g, "$1");
