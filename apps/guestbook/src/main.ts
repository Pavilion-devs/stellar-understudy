import { showEntries } from "./page.js";

// Open the page with ?careless to see the first draft.
if (new URLSearchParams(location.search).has("careless")) await import("./careless.js");
else await import("./careful.js");

await showEntries();
