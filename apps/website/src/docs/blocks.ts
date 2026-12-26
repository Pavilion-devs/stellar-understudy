// The docs are written once, in these blocks, and come out as a web page and as Markdown.
import { html, Html } from "../../../../packages/understudy/ui/html.js";
import { icon } from "../../../../packages/understudy/ui/icons.js";
import { coloured } from "../frame.js";

/** Words may hold `code`, **strong words** and [links](#somewhere). */
export type Words = string;

export type Block =
  | Words
  /** A file when it has a name, otherwise something to run in a terminal. */
  | { code: string; name?: string }
  | { heading: string }
  | { steps: Words[] }
  | { terms: [term: string, meaning: Words][] }
  | { table: Words[][] }
  /** Something the page shows in its own way. */
  | { page: Html; markdown: string };

export interface Section {
  id: string;
  title: string;
  blocks: Block[];
}

export const inline = (words: Words): Html =>
  new Html(
    html`${words}`.text
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>'),
  );

export function toHtml(block: Block): Html {
  if (typeof block === "string") return html`<p>${inline(block)}</p>`;
  if ("code" in block) return codeBlock(block);
  if ("heading" in block) return html`<h3>${block.heading}</h3>`;
  if ("steps" in block) return html`<ol class="steps">${block.steps.map((step) => html`<li><span>${inline(step)}</span></li>`)}</ol>`;
  if ("terms" in block) return html`<dl class="terms">${block.terms.map(([term, meaning]) => html`<div><dt>${inline(term)}</dt><dd>${inline(meaning)}</dd></div>`)}</dl>`;
  if ("table" in block) {
    const [head, ...rows] = block.table;
    return html`<div class="wide" tabindex="0" role="region" aria-label="Table"><table>
      <thead><tr>${head!.map((cell) => html`<th scope="col">${inline(cell)}</th>`)}</tr></thead>
      <tbody>${rows.map(([first, ...cells]) => html`<tr><th scope="row">${inline(first!)}</th>${cells.map((cell) => html`<td>${inline(cell)}</td>`)}</tr>`)}</tbody>
    </table></div>`;
  }
  return block.page;
}

function codeBlock({ code, name }: { code: string; name?: string }): Html {
  const copy = html`<button class="copy" type="button" data-copy="${code}" aria-label="Copy ${name ?? code}">${icon("copy")}<span>Copy</span></button>`;
  if (!name) return html`<div class="run"><code>${code.split(" ").map((word) => html`<span>${word}</span> `)}</code>${copy}</div>`;
  return html`<figure class="file"><figcaption>${name}</figcaption>${copy}<pre tabindex="0"><code>${coloured(code)}</code></pre></figure>`;
}

export function toMarkdown(block: Block): string {
  if (typeof block === "string") return block;
  if ("code" in block) {
    const { code, name } = block;
    if (!name) return `\`\`\`bash\n${code}\n\`\`\``;
    return `\`${name}\`\n\n\`\`\`${name.split(".").at(-1)}\n${code}\n\`\`\``;
  }
  if ("heading" in block) return `### ${block.heading}`;
  if ("steps" in block) return block.steps.map((step, index) => `${index + 1}. ${step}`).join("\n");
  if ("terms" in block) return block.terms.map(([term, meaning]) => `- ${term}: ${meaning}`).join("\n");
  if ("table" in block) {
    const [head, ...rows] = block.table.map((cells) => `| ${cells.join(" | ")} |`);
    return [head, `|${" --- |".repeat(block.table[0]!.length)}`, ...rows].join("\n");
  }
  return block.markdown;
}
