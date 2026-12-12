import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    // .night/ and .claude/ hold local night evidence and worktrees, excluded from git.
    ignores: [".night/**", ".claude/**", "tools/**", "**/dist/**", "**/dist-local/**", "**/dist-online/**", "**/dist-byok/**", "**/node_modules/**"],
  },
  ...tseslint.configs.recommended,
  {
    files: ["**/*.ts", "**/*.tsx"],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      // A leading underscore marks a parameter that is unused on purpose.
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    },
  },
);
