// The dashboard's own small server. It listens on this computer only.
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import type { InHand, Order } from "../rehearsal/by-hand.js";
import { pageScript, pageStyle, servedPage } from "./page.js";
import { describe, idOf, knownFolders } from "./projects.js";
import { Runner } from "./runner.js";
import { pictureFile, readRuns, runIds } from "./runs.js";
import { starterFiles, type Answers } from "./starter.js";
import type { Project, State, Wanted } from "./state.js";

/** How often to look for runs that were started from a terminal, in milliseconds. */
const TIME_BETWEEN_LOOKS = 1_000;
const LONGEST_REQUEST = 1_000_000;

/** Nothing may load from elsewhere, and no other page may put this one in a frame. */
const POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** Something the page asked for that can't be done, with words a person can use. */
class Refused extends Error {}

export class Dashboard {
  readonly runner = new Runner(() => this.#announce());
  readonly #server: Server;
  readonly #listeners = new Set<ServerResponse>();
  /** Only the window we opened ourselves knows this, so nothing else can pose as the wallet. */
  #door = "";
  #looking: NodeJS.Timeout | undefined;
  #seen = "";
  /** What each project lacked when its tests were last listed. */
  readonly #listed = new Map<string, string>();
  #announcing = false;

  constructor() {
    this.#server = createServer((request, response) => {
      this.#answer(request, response).catch((error: unknown) => {
        if (response.headersSent) return void response.end();
        const ours = error instanceof Refused;
        send(response, ours ? 400 : 500, { problem: ours ? error.message : `Something broke in Understudy: ${String(error)}` });
      });
    });
  }

  get address(): string {
    return `http://localhost:${this.#port}`;
  }

  get #port(): number {
    return (this.#server.address() as AddressInfo).port;
  }

  /** Fails with `EADDRINUSE` when something else has the port. 0 takes any that is free. */
  async open(port: number): Promise<void> {
    await new Promise<void>((done, fail) => {
      this.#server.once("error", fail);
      this.#server.listen(port, "127.0.0.1", done);
    });
    const look = () => void this.#lookForChanges().catch(complain);
    this.#looking = setInterval(look, TIME_BETWEEN_LOOKS);
    look();
  }

  async close(): Promise<void> {
    clearInterval(this.#looking);
    this.runner.stop();
    for (const listener of this.#listeners) listener.end();
    this.#server.closeAllConnections();
    await new Promise((done) => this.#server.close(done));
  }

  async state(): Promise<State> {
    const folders = await knownFolders();
    const projects = await Promise.all(
      folders.map(async (folder): Promise<Project> => {
        const id = idOf(folder);
        return { id, folder, ...(await describe(folder)), ...this.runner.learned.get(id), runs: await readRuns(folder) };
      }),
    );
    return { projects, ...(this.runner.busy && { busy: this.runner.busy }) };
  }

  // --- Requests ---

  async #answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const { method = "GET", headers } = request;
    // A site on the internet can point its own name at this computer, so check what we were called.
    const names = [`localhost:${this.#port}`, `127.0.0.1:${this.#port}`];
    if (!names.includes(headers.host ?? "")) return send(response, 403, { problem: "Understudy only answers to this computer." });
    const { pathname } = new URL(request.url ?? "/", this.address);

    if (method === "GET") return this.#give(pathname, request, response);
    if (method !== "POST") return send(response, 405, { problem: "Understudy can’t do that." });
    if (this.#door && pathname === this.#door) {
      return send(response, 200, this.runner.handOver(JSON.parse(await read(request)) as InHand));
    }
    // Any page can send a request here, but the browser always says which page it was.
    if (!names.some((name) => headers.origin === `http://${name}`)) return send(response, 403, { problem: "Only Understudy’s own page can do that." });
    return send(response, 200, (await this.#obey(pathname, JSON.parse(await read(request)))) ?? {});
  }

  async #give(path: string, request: IncomingMessage, response: ServerResponse): Promise<void> {
    const text = (type: string, body: string) =>
      void response.writeHead(200, { "content-type": `${type}; charset=utf-8`, "cache-control": "no-store", "content-security-policy": POLICY, "x-content-type-options": "nosniff" }).end(body);

    if (path === "/") return text("text/html", servedPage());
    if (path === "/app.js") return text("text/javascript", pageScript());
    if (path === "/app.css") return text("text/css", pageStyle());
    if (path === "/api/hello") return send(response, 200, { understudy: true });
    if (path === "/api/news") return this.#listen(request, response);

    const [, folder, project, run = "", name = ""] = path.split("/");
    if (folder === "pictures") {
      const found = (await knownFolders()).find((each) => idOf(each) === project);
      const file = found && pictureFile(found, run, name);
      const picture = file && (await readFile(file).catch(() => undefined));
      if (picture) return void response.writeHead(200, { "content-type": "image/png", "cache-control": "max-age=31536000, immutable", "x-content-type-options": "nosniff" }).end(picture);
    }
    send(response, 404, { problem: "There is nothing here." });
  }

  async #obey(path: string, order: unknown): Promise<object | void> {
    switch (path) {
      case "/api/run": {
        const wanted = order as Wanted;
        const folders = wanted.project ? [await this.#folder(wanted.project)] : await knownFolders();
        this.#mustBeFree();
        return void this.runner.run(folders, wanted).catch(complain);
      }
      case "/api/play": {
        const wanted = order as Wanted;
        const folder = await this.#folder(wanted.project);
        this.#mustBeFree();
        this.#door = `/hand/${randomUUID()}`;
        return void this.runner.play(folder, wanted, `http://127.0.0.1:${this.#port}${this.#door}`).catch(complain);
      }
      case "/api/order":
        return this.runner.order(order as Order);
      case "/api/stop":
        return this.runner.stop();
      case "/api/start":
        return this.#start(order as { project: string; answers: Answers });
      default:
        throw new Refused("Understudy can’t do that.");
    }
  }

  /** Write a project's first test, without ever touching a file that is already there. */
  async #start({ project, answers }: { project: string; answers: Answers }): Promise<object> {
    const folder = await this.#folder(project);
    const files = starterFiles(answers);
    for (const { name, text } of files) {
      await writeFile(join(folder, name), text, { flag: "wx" }).catch((error: NodeJS.ErrnoException) => {
        throw new Refused(error.code === "EEXIST" ? `There already is a file called ${name}, so nothing was changed in it.` : `${name} could not be saved. ${error.message}`);
      });
    }
    this.#listed.set(folder, JSON.stringify((await describe(folder)).needs)); // or we would notice our own files and list them twice
    await this.runner.list(folder);
    return { files: files.map(({ name }) => name) };
  }

  async #folder(id: string | undefined): Promise<string> {
    const folder = (await knownFolders()).find((each) => idOf(each) === id);
    if (!folder) throw new Refused("That project is no longer there.");
    return folder;
  }

  #mustBeFree(): void {
    if (this.runner.busy) throw new Refused("Something is already playing. Stop it first, or wait until it’s done.");
  }

  // --- News for open pages ---

  async #listen(request: IncomingMessage, response: ServerResponse): Promise<void> {
    response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
    this.#listeners.add(response);
    request.on("close", () => this.#listeners.delete(response));
    response.write(event(await this.state()));
  }

  /** Several changes in quick succession become one piece of news. */
  #announce(): void {
    if (this.#announcing) return;
    this.#announcing = true;
    setTimeout(async () => {
      this.#announcing = false;
      if (this.#listeners.size === 0) return;
      const news = event(await this.state());
      for (const listener of this.#listeners) listener.write(news);
    }, 50);
  }

  /** Notice new projects, runs from a terminal, and what gets installed along the way. */
  async #lookForChanges(): Promise<void> {
    const folders = await knownFolders();
    const seen = await Promise.all(folders.map(async (folder) => ({ folder, needs: JSON.stringify((await describe(folder)).needs), runs: await runIds(folder) })));
    const now = JSON.stringify(seen);
    if (now === this.#seen) return;
    this.#seen = now;
    this.#announce();
    for (const { folder, needs } of seen) {
      if (this.#listed.get(folder) === needs) continue;
      this.#listed.set(folder, needs);
      await this.runner.list(folder);
    }
  }
}

const event = (state: State) => `data: ${JSON.stringify(state)}\n\n`;
const complain = (error: unknown) => console.error(error);

function send(response: ServerResponse, status: number, body: object): void {
  response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(body));
}

async function read(request: IncomingMessage): Promise<string> {
  let text = "";
  for await (const chunk of request.setEncoding("utf8")) {
    text += chunk;
    if (text.length > LONGEST_REQUEST) throw new Refused("That is too much at once.");
  }
  return text;
}
