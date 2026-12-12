// Vitest loads a file as plain text through the `?raw` suffix. Core is built
// without Vite's client types (and without Node's), so the shape is declared here.
declare module "*.txt?raw" {
  const text: string;
  export default text;
}
