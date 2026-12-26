import { defineConfig } from "@playwright/test";

const url = "http://localhost:4310";

// These play for real, on Stellar's test network, against the page as it will be published.
export default defineConfig({
  testDir: "test",
  forbidOnly: !!process.env.CI,
  fullyParallel: true,
  workers: 6, // a play mostly waits, so this doesn't strain the computer
  timeout: 90_000,
  use: { baseURL: url },
  webServer: { command: "npm run build && npx vite preview --port 4310 --strictPort", url, reuseExistingServer: !process.env.CI },
});
