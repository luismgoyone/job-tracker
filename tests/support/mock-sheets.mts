/**
 * In-memory stand-in for the Google Sheets REST API: only the calls src/lib/sheets/client.ts
 * makes. Shared by unit tests (startMockSheets) and Playwright (run as a script).
 *
 *   POST /__reset  { tabs: { Applications: string[][], Timeline: string[][] } }  seed tabs
 *   POST /__fail   { status: 429 }   the next API call fails with that status
 *   GET  /__state  current tabs
 */
import { createServer, type Server } from "node:http";

type Tabs = Record<string, string[][]>;

export type MockSheets = {
  url: string;
  reset(tabs: Tabs): Promise<void>;
  failNext(status: number): Promise<void>;
  state(): Promise<Tabs>;
  close(): Promise<void>;
};

function colIndex(letters: string): number {
  return [...letters].reduce((n, ch) => n * 26 + (ch.charCodeAt(0) - 64), 0) - 1;
}

function parseRange(raw: string): { tab: string; row?: number; col?: number } {
  const m = decodeURIComponent(raw).match(/^'?(.+?)'?(?:!([A-Z]+)(\d*)(?::[A-Z]*\d*)?)?$/);
  if (!m) throw new Error(`bad range ${raw}`);
  return {
    tab: m[1],
    col: m[2] ? colIndex(m[2]) : undefined,
    row: m[3] ? Number(m[3]) : undefined,
  };
}

export function createMockSheets(): Server {
  let tabs: Tabs = { Applications: [], Timeline: [] };
  let failNext: number | undefined;

  return createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
    const url = new URL(req.url ?? "/", "http://mock");
    const send = (status: number, data: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };

    if (url.pathname === "/health") return send(200, { ok: true });
    if (url.pathname === "/__reset") {
      tabs = structuredClone(body.tabs ?? { Applications: [], Timeline: [] });
      failNext = undefined;
      return send(200, { ok: true });
    }
    if (url.pathname === "/__fail") {
      failNext = Number(body.status);
      return send(200, { ok: true });
    }
    if (url.pathname === "/__state") return send(200, tabs);

    if (failNext) {
      const status = failNext;
      failNext = undefined;
      return send(status, { error: { code: status, message: "mock failure" } });
    }

    // /<sheetId>[...]
    const [, , ...rest] = url.pathname.split("/");
    const path = rest.join("/");

    if (path === "" && req.method === "GET" && !url.pathname.includes(":")) {
      return send(200, { sheets: Object.keys(tabs).map((title) => ({ properties: { title } })) });
    }
    if (url.pathname.endsWith(":batchUpdate") && !url.pathname.endsWith("/values:batchUpdate")) {
      for (const r of body.requests ?? []) {
        const title = r.addSheet?.properties?.title;
        if (title && !tabs[title]) tabs[title] = [];
      }
      return send(200, {});
    }

    if (url.pathname.endsWith("/values:batchUpdate")) {
      for (const { range, values } of body.data ?? []) {
        const { tab, row = 1, col = 0 } = parseRange(range);
        tabs[tab] ??= [];
        const grid = tabs[tab];
        (values as string[][]).forEach((cells, i) => {
          while (grid.length <= row - 1 + i) grid.push([]);
          const current = grid[row - 1 + i];
          cells.forEach((cell, j) => {
            while (current.length < col + j) current.push("");
            current[col + j] = cell;
          });
        });
      }
      return send(200, {});
    }

    const valuesMatch = path.match(/^values\/(.+?)(:append)?$/);
    if (valuesMatch) {
      const { tab, row, col = 0 } = parseRange(valuesMatch[1]);
      tabs[tab] ??= [];
      const grid = tabs[tab];
      if (req.method === "GET") {
        if (row) return send(200, { values: grid.slice(row - 1, row) });
        return send(200, { values: grid });
      }
      if (valuesMatch[2]) {
        grid.push(...(body.values as string[][]));
        return send(200, { updates: { updatedRange: `'${tab}'!A${grid.length}` } });
      }
      if (req.method === "PUT" && row) {
        (body.values as string[][]).forEach((cells, i) => {
          const r = row - 1 + i;
          while (grid.length <= r) grid.push([]);
          const current = grid[r];
          cells.forEach((cell, j) => (current[col + j] = cell));
        });
        return send(200, {});
      }
    }
    send(404, { error: `unhandled ${req.method} ${url.pathname}` });
  });
}

export async function startMockSheets(port = 0): Promise<MockSheets> {
  const server = createMockSheets();
  await new Promise<void>((resolve) => server.listen(port, resolve));
  const address = server.address();
  const url = `http://localhost:${typeof address === "object" && address ? address.port : port}`;
  const post = (path: string, body: unknown) =>
    fetch(`${url}${path}`, { method: "POST", body: JSON.stringify(body) }).then(() => undefined);
  return {
    url,
    reset: (tabs) => post("/__reset", { tabs }),
    failNext: (status) => post("/__fail", { status }),
    state: () => fetch(`${url}/__state`).then((r) => r.json()),
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.MOCK_SHEETS_PORT ?? 4020);
  startMockSheets(port).then(() => console.log(`mock sheets on ${port}`));
}
