import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "test",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  timeout: 60_000,
  expect: { timeout: 15_000 }, // the dashboard starts Playwright, which takes a small computer a while
  workers: 8, // the tests mostly wait, so this doesn't strain the computer
  reporter: "list",
});
