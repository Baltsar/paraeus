import { defineConfig } from "vitest/config";

// Set A is measured, not unit-tested. This config runs only the eval files, so
// `pnpm run eval` never drags in the normal suite, and the normal suite does
// not have to have the labelled corpus.
export default defineConfig({
  test: {
    include: ["apps/web/eval/**/*.eval.ts"],
  },
});
