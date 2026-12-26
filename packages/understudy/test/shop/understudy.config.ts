import { defineConfig } from "@playwright/test";

export default defineConfig({
  testMatch: "**/*.understudy.ts",
  fullyParallel: true,
  reporter: [["list"], ["stellar-understudy/reporter"]],
});
