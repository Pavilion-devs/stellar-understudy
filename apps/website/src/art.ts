// The bigger pictures: stitched clouds, the wallet the page is built around, and the 75 small ones.
import { html, type Html } from "../../../packages/understudy/ui/html.js";

/** A line of stitches that follows the edge of whatever it lies on, 14 pixels inside it. */
export const stitches = (radius: number) =>
  html`<svg class="stitches" aria-hidden="true"><rect x="14" y="14" rx="${radius - 14}"/></svg>`;

const CLOUDS = {
  wide: "M66 170a46 46 0 0 1-8-91 62 62 0 0 1 108-34 78 78 0 0 1 138 18 50 50 0 0 1 78 34 37 37 0 0 1-6 73Z",
  small: "M50 128a37 37 0 0 1-4-73 54 54 0 0 1 98-19 45 45 0 0 1 72 28 32.500 32.500 0 0 1-4 64Z",
};

/** A cloud cut from felt and sewn on. `place` is the class that puts it somewhere. */
export const cloud = (shape: keyof typeof CLOUDS, place: string): Html => {
  const [width, height] = shape === "wide" ? [424, 180] : [256, 138];
  const [x, y] = [width / 2, height * 0.56];
  return html`<svg class="cloud ${place}" viewBox="0 0 ${width} ${height}" aria-hidden="true"><path d="${CLOUDS[shape]}" fill="#fff"/><path d="${CLOUDS[shape]}" transform="translate(${x} ${y}) scale(${shape === "wide" ? ".93 .86" : ".9 .84"}) translate(${-x} ${-y})" fill="none" stroke="#a5c9ef" stroke-width="2.2" stroke-dasharray="7 6" stroke-linecap="round"/></svg>`;
};

/** One of the 75 small wallets. Its card goes away when that wallet can't do what you asked for. */
export const small = (kind: "theirs" | "ours", style: string): Html =>
  html`<svg class="small-wallet ${kind}" style="${style}" viewBox="0 0 64 54"><rect class="back" x="7" y="14" width="48" height="32" rx="7"/><g class="slip"><rect x="16" y="3" width="30" height="25" rx="4"/><path d="M22 11h18M22 16.500h12"/></g><path class="front" d="M4 29a5 5 0 0 1 5-5h44a5 5 0 0 1 5 5v14a7 7 0 0 1-7 7H11a7 7 0 0 1-7-7Z"/><path class="thread" d="M8 30.500a2.500 2.500 0 0 1 2.500-2.500h41a2.500 2.500 0 0 1 2.500 2.500v11.500a4 4 0 0 1-4 4h-38a4 4 0 0 1-4-4Z"/><path class="strap" d="M61 32.500H51.500a4.500 4.500 0 0 0 0 9H61Z"/></svg>`;

/** The place in line of each of the 74, always in the same mixed order. The first few can do the most. */
export function mixed(count: number): number[] {
  const order = Array.from({ length: count }, (_, index) => index).sort((a, b) => ((a * 47 + 13) % count) - ((b * 47 + 13) % count));
  return order.map((_, index) => order.indexOf(index));
}
