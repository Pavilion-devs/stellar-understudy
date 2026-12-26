// Where we are lives in the address, so that reloading, bookmarks and the back button all work.
export type PageName = "overview" | "results" | "runs" | "situations" | "play" | "add" | "setup";

export interface Route {
  page: PageName;
  project?: string;
  app?: string;
  wallet?: string;
  number?: number;
  run?: string;
}

const PAGES: PageName[] = ["overview", "results", "runs", "situations", "play", "add", "setup"];

export function readRoute(hash: string): Route {
  const [name = "", query] = hash.replace(/^#/, "").split("?");
  const values = new URLSearchParams(query);
  const route: Route = { page: PAGES.find((page) => page === name) ?? "overview" };
  for (const key of ["project", "app", "wallet", "run"] as const) {
    const value = values.get(key);
    if (value) route[key] = value;
  }
  const number = Number(values.get("situation"));
  if (number >= 1 && number <= 7) route.number = number;
  return route;
}

export function to({ page, number, ...rest }: Route): string {
  const values = new URLSearchParams(Object.entries(rest).filter(([, value]) => value));
  if (number) values.set("situation", String(number));
  const query = values.toString();
  return `#${page}${query && `?${query}`}`;
}
