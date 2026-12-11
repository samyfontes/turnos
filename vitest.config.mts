import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    env: {
      BOOKING_LINK_SECRET: "test-secret",
      DATABASE_URL: "postgresql://turnos:turnos@localhost:5433/turnos_test?schema=public",
      APP_URL: "http://test.local",
    },
    fileParallelism: false,
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "server-only": path.resolve(import.meta.dirname, "tests/stubs/server-only.ts"),
    },
  },
});
