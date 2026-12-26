import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { build } from "esbuild";

type Library = typeof import("@stellar/varial-sdk");
declare global {
  interface Window {
    libraries: Record<string, Library>;
    lobstr: Record<string, typeof import("@lobstrco/signer-extension-api")>;
    metamask: typeof import("@metamask/connect-stellar");
    stellar: typeof import("@stellar/stellar-sdk");
  }
}

export const ORIGIN = "http://localhost";

let bundle: Promise<string> | undefined;

/** Open a blank page that has the wallet makers' own libraries loaded. */
export async function openLibraryPage(page: Page): Promise<void> {
  await serve(page, "");
  await page.goto(`${ORIGIN}/`);
}

/** Answer every request to `ORIGIN` with this page, which has the libraries loaded. */
export async function serve(page: Page, body: string): Promise<void> {
  const file = (name: string) => fileURLToPath(new URL(`page/${name}`, import.meta.url));
  bundle ??= build({
    entryPoints: [file("wallets.ts")],
    alias: { "@creit.tech/stellar-wallets-kit": file("no-kit.ts") },
    bundle: true,
    write: false,
    format: "iife",
    define: { global: "window" },
    logLevel: "error",
  }).then((result) => result.outputFiles[0]!.text);
  const script = await bundle;

  await page.route(`${ORIGIN}/**`, (route) =>
    route.request().url().endsWith("/app.js")
      ? route.fulfill({ contentType: "text/javascript", body: script })
      : route.fulfill({ contentType: "text/html", body: `<!doctype html><meta charset="utf-8"><title>test</title><script src="/app.js"></script>${body}` }),
  );
}
