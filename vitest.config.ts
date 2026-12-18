import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "tests/api/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary"],
      include: ["src/client/**/*.{ts,tsx}", "src/server/**/*.ts", "src/shared/**/*.ts"],
      exclude: [
        "**/*.test.{ts,tsx}",
        "src/client/main.tsx",
        "src/client/test-setup.ts",
        "src/server/index.ts",
        "src/server/data/**",
        "src/shared/types.ts",
      ],
      thresholds: {
        lines: 80,
        functions: 80,
        statements: 80,
        branches: 80,
      },
    },
  },
});
