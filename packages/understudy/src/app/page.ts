// The page itself. The dashboard serves its parts one by one, and a report card holds them all in one file.
import { readFileSync } from "node:fs";
import type { State } from "./state.js";

/** `ui/build.mjs` puts them here. */
const part = (name: string) => readFileSync(new URL(`../../dist/ui/${name}`, import.meta.url), "utf8");

export const pageScript = () => part("app.js");
export const pageStyle = () => part("app.css");

const ICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 38 38'%3E%3Crect x='3' y='8' width='32' height='26' rx='8' fill='%232b2f2f'/%3E%3Cpath d='M35 16h-8a5 5 0 0 0 0 10h8Z' fill='%23d4ee24'/%3E%3C/svg%3E";

const page = (style: string, script: string) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#a9d3fb">
<title>Understudy</title>
<link rel="icon" href="${ICON}">
${style}
</head>
<body>
<div id="app" class="app"></div>
<noscript>Understudy needs JavaScript to show your results.</noscript>
${script}
</body>
</html>
`;

export const servedPage = () => page(`<link rel="stylesheet" href="/app.css">`, `<script src="/app.js"></script>`);

/** Everything in one file, so it can be mailed or kept by a build server. */
export function reportCard(state: State): string {
  // What the tested page said is in here, so it must not be able to end the script early.
  const data = JSON.stringify(state).replace(/</g, "\\u003c");
  const code = pageScript().replace(/<\/script/gi, "<\\/script");
  return page(`<style>${pageStyle()}</style>`, `<script type="application/json" id="state">${data}</script>\n<script>${code}</script>`);
}
