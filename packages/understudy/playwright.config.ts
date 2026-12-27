import { availableParallelism } from "node:os";
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "test",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  timeout: 90_000,
  expect: { timeout: 30_000 }, // the dashboard starts Playwright, which takes a small computer a while
  workers: Math.min(8, availableParallelism() * 2), // the tests mostly wait, so this doesn't strain the computer
  reporter: "list",
});
