import { Html, html } from "./html.js";

/** Drawn for Understudy on a 24 by 24 grid, all with the same line. */
const PATHS = {
  overview: '<rect x="3" y="3" width="7" height="11" rx="2"/><rect x="14" y="3" width="7" height="6" rx="2"/><rect x="3" y="18" width="7" height="3" rx="1.5"/><rect x="14" y="13" width="7" height="8" rx="2"/>',
  results: '<path d="M9.5 6H21M9.5 12H21M9.5 18H21M3 6l1.4 1.4L7 4.8M3 12l1.4 1.4L7 10.8M3.4 16.6l2.8 2.8M6.2 16.6l-2.8 2.8"/>',
  runs: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.4M3.5 3.8v4.6h4.6M12 7.5V12l3.2 1.9"/>',
  wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H17a2 2 0 0 1 2 2v1.5M4 7.5V17a3 3 0 0 0 3 3h11a2.5 2.5 0 0 0 2.5-2.5v-6A2.5 2.5 0 0 0 18 9H5.5A1.5 1.5 0 0 1 4 7.5Z"/><path d="M16.5 14.5h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  pass: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  fail: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>',
  look: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><path d="M12 12h.01"/>',
  error: '<path d="M12 5.5v7.5M12 18h.01"/>',
  skipped: '<path d="M6 12h12"/>',
  play: '<path d="M8 5.5v13l10.5-6.5Z"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2.5"/>',
  again: '<path d="M20 12a8 8 0 1 1-2.5-5.8L20 8.5M20 4v4.5h-4.5"/>',
  copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="3"/><path d="M15.5 5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20c.8-4 3.7-6 7.5-6s6.7 2 7.5 6"/>',
  page: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M3 9.5h18"/>',
  wait: '<path d="M12 3a9 9 0 1 1-9 9"/>',
};

export type IconName = keyof typeof PATHS;

export const drawing = (name: IconName) => new Html(PATHS[name]);

export const icon = (name: IconName) => html`<svg class="ic ${name === "wait" && "spin"}" viewBox="0 0 24 24" aria-hidden="true">${drawing(name)}</svg>`;

export const LOGO = new Html(
  '<svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true"><rect x="9" y="4" width="26" height="22" rx="7" fill="#8aa6c4"/><rect x="3" y="11" width="28" height="23" rx="7.5" fill="#2b2f2f"/><path d="M31 18h-6a4.5 4.5 0 0 0 0 9h6Z" fill="#d4ee24"/><circle cx="25.3" cy="22.5" r="1.5" fill="#2b2f2f"/></svg>',
);
