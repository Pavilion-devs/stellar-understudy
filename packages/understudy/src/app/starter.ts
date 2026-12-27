// Writes a project's first test from a few answers. The page shows the same text before anything is saved.
import type { WalletName } from "../understudy.js";

export interface Answers {
  app: string;
  wallets: WalletName[];
  /** What the buttons say, and what shows once it worked. */
  connect: string;
  /** Whether the app then shows a list of wallets to pick from. */
  picks: boolean;
  sign: string;
  success: string;
  address: string;
  /** The command that starts the app. Empty when the developer starts it. */
  start: string;
}

export interface StarterFile {
  name: string;
  text: string;
}

/** What to look for in an app's list of wallets, as code. Freighter became Varial in October 2026, and lists use either name. */
const LISTED: Record<WalletName, string> = { freighter: "/Freighter|Varial/i", varial: "/Freighter|Varial/i", metamask: '"MetaMask"', lobstr: '"LOBSTR"' };

/** The answers end up in code, so they always go in as quoted text. */
const quoted = (text: string) => JSON.stringify(text);

export function starterFiles(answers: Answers): StarterFile[] {
  const slug = answers.app.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "app";
  return [
    { name: `${slug}.understudy.ts`, text: testFile(answers) },
    { name: "understudy.config.ts", text: configFile(answers) },
  ];
}

function testFile({ app, wallets, connect, picks, sign, success }: Answers): string {
  const button = `page.getByRole("button", { name: ${quoted(connect)} })`;
  const names = wallets.map((wallet) => `  ${wallet}: ${LISTED[wallet]},`).join("\n");
  const connecting = picks
    ? `{
      button: (page) => ${button},
      steps: async (page) => {
        await ${button}.click();
        await page.getByText(NAMES[wallet]).first().click();
      },
    }`
    : `{ button: (page) => ${button} }`;
  return `import { rehearse } from "stellar-understudy";

${picks ? `const NAMES = {\n${names}\n};\n\n` : ""}for (const wallet of [${wallets.map(quoted).join(", ")}] as const) {
  rehearse(${quoted(app)}, {
    wallet,
    connect: ${connecting},
    // If a user fills something in first, add \`steps\` here as well.
    sign: { button: (page) => page.getByRole("button", { name: ${quoted(sign)} }) },
    success: (page) => page.getByText(${quoted(success)}),
  });
}
`;
}

function configFile({ address, start }: Answers): string {
  const server = `
  webServer: {
    command: ${quoted(start)},
    url: ${quoted(address)},
    reuseExistingServer: true,
  },`;
  return `import { defineConfig } from "@playwright/test";

export default defineConfig({
  testMatch: "**/*.understudy.ts",
  fullyParallel: true,
  workers: 8, // these tests mostly wait, so this doesn't strain the computer
  reporter: [["list"], ["stellar-understudy/reporter"]],
  use: { baseURL: ${quoted(address)} },${start ? server : ""}
});
`;
}
