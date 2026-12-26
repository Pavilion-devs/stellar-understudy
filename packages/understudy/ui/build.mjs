// Bundles the page into dist/ui: one script, one stylesheet with the fonts and sky inside, and the fonts' licences.
// It also makes the command runnable, which the TypeScript compiler doesn't.
import { chmod, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const FONTS = ["wix-madefor-display", "atkinson-hyperlegible-mono"];

await build({
  entryPoints: { app: here("main.ts"), "app-style": here("style.css") },
  outdir: here("../dist/ui"),
  entryNames: "app",
  bundle: true,
  minify: true,
  target: ["chrome120", "firefox121", "safari17"],
  loader: { ".woff2": "dataurl", ".webp": "dataurl" },
  logLevel: "warning",
});

const licences = await Promise.all(
  FONTS.map((font) => readFile(fileURLToPath(new URL("LICENSE", import.meta.resolve(`@fontsource-variable/${font}/package.json`))), "utf8")),
);
await writeFile(here("../dist/ui/FONT-LICENSES.txt"), licences.join("\n\n"));
await chmod(here("../dist/app/cli.js"), 0o755);
