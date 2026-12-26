/** Text that is already HTML. Everything else gets escaped, so what a tested page said can do no harm. */
export class Html {
  constructor(readonly text: string) {}
}

/** Write HTML with values in it: `` html`<b>${name}</b>` ``. Lists are joined; `false` and nothing leave no trace. */
export function html(parts: TemplateStringsArray, ...values: unknown[]): Html {
  return new Html(parts.reduce((text, part, index) => text + asText(values[index - 1]) + part));
}

function asText(value: unknown): string {
  if (value instanceof Html) return value.text;
  if (Array.isArray(value)) return value.map(asText).join("");
  if (value === undefined || value === null || value === false) return "";
  return String(value).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);
}
