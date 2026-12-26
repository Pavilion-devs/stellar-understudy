import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import { docs, docsAsMarkdown } from "./src/docs/page.js";
import { home, lost } from "./src/page.js";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const nothing = here("src/not-here.ts");

/** Puts the words and pictures into the HTML while building, so the page is complete before any script runs. */
const written: Plugin = {
  name: "written",
  transformIndexHtml: {
    order: "pre",
    handler: (html) =>
      html
        .replace("<!-- home -->", () => home().text)
        .replace("<!-- docs -->", () => docs().text)
        .replace("<!-- lost -->", () => lost().text)
        .replace("<!-- guestbook -->", () => /<main>.*<\/main>/s.exec(readFileSync(here("../guestbook/index.html"), "utf8"))![0]),
  },
  configureServer: ({ middlewares }) => {
    middlewares.use("/docs.md", (_, response) => response.setHeader("content-type", "text/markdown; charset=utf-8").end(docsAsMarkdown()));
  },
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "docs.md", source: docsAsMarkdown() });
  },
};

export default defineConfig({
  plugins: [written],
  resolve: {
    alias: { "@metamask/connect-stellar": nothing, "@lobstrco/signer-extension-api": nothing },
  },
  build: {
    target: ["chrome120", "firefox121", "safari17"],
    chunkSizeWarningLimit: 1_500, // Stellar's own library, which loads after the page is there
    rolldownOptions: { input: [here("index.html"), here("docs/index.html"), here("stage.html"), here("404.html")] },
  },
});
