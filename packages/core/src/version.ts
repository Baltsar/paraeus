// The folder format is unstable until a second connector works on it.
// 0.2.0 adds the "paste-text" connector value. 0.3.0 adds `about` to an
// annotation, which says whom a mention is about when it is not the person, and
// `unexplained` and `answeredBy` to a question. The documents themselves have the
// same shape in all three, and the rest is recomputed on load, so older folders
// still open (see readFolder).
export const FORMAT_VERSION = "0.3.0";
