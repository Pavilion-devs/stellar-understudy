import { defineConfig } from "@playwright/test";

const url = "http://localhost:4180";

export default defineConfig({
  testDir: "test",
  forbidOnly: !!process.env.CI,
  fullyParallel: true,
  workers: 10, // a rehearsal mostly waits, so this doesn't strain the computer
  reporter: [["list"], ["stellar-understudy/reporter"]],
  use: { baseURL: url },
  webServer: {
    command: "npx vite --port 4180 --strictPort --bypass-lock", // in some containers a stopped Vite still looks alive
    url,
    reuseExistingServer: !process.env.CI,
    stderr: "ignore", // Vite repeats every error in the page, and the report card covers those
  },
});
