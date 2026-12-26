import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  resolve: {
    alias: { "@creit.tech/stellar-wallets-kit": fileURLToPath(new URL("src/no-kit.ts", import.meta.url)) },
  },
});
