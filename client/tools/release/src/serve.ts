import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { join, normalize, sep } from "node:path";

export interface FailRule {
  /** Patrón sobre la ruta de la petición; `*` casa cualquier tramo. */
  pattern: string;
  /** Cuántas peticiones seguidas que casen fallan (cuenta global de la regla). */
  times: number;
  /** `500` responde error; `cut` corta la conexión a mitad del cuerpo. */
  mode: "500" | "cut";
}

export interface ServeOptions {
  dir: string;
  port: number;
  fail?: FailRule[];
  /** Espera en ms antes de responder. */
  slow?: number;
  host?: string;
}

export interface RunningServer {
  port: number;
  url: string;
  stats(): Record<string, number>;
  close(): Promise<void>;
}

/** `<patrón>:<n>[:500|cut]`. El patrón puede contener `:`; se lee desde la derecha. */
export function parseFailRule(text: string): FailRule {
  const parts = text.split(":");
  let mode: FailRule["mode"] = "500";
  const last = parts.at(-1);
  if (last === "cut" || last === "500") {
    mode = last;
    parts.pop();
  }
  const times = Number.parseInt(parts.pop() ?? "", 10);
  const pattern = parts.join(":");
  if (!pattern || !Number.isInteger(times) || times < 1) {
    throw new Error(
      `--fail inválido: «${text}» (se espera <patrón>:<n>[:500|cut])`,
    );
  }
  return { pattern, times, mode };
}

function patternToRegExp(pattern: string): RegExp {
  const source = pattern
    .split("*")
    .map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${source}$`);
}

const TYPES: Record<string, string> = {
  ".json": "application/json",
  ".yml": "text/yaml",
  ".html": "text/html",
};

function parseRange(
  header: string,
  size: number,
): { start: number; end: number } | "invalid" {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return "invalid";
  const [, a = "", b = ""] = m;
  if (a === "" && b === "") return "invalid";
  let start: number;
  let end: number;
  if (a === "") {
    const n = Number.parseInt(b, 10);
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number.parseInt(a, 10);
    end = b === "" ? size - 1 : Math.min(Number.parseInt(b, 10), size - 1);
  }
  if (start >= size || start > end) return "invalid";
  return { start, end };
}

export async function startServer(opts: ServeOptions): Promise<RunningServer> {
  const root = normalize(opts.dir);
  const counts = new Map<string, number>();
  const rules = (opts.fail ?? []).map((r) => ({
    ...r,
    re: patternToRegExp(r.pattern),
    left: r.times,
  }));

  const handle = async (
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> => {
    const method = req.method ?? "GET";
    let pathname: string;
    try {
      pathname = decodeURIComponent(
        new URL(req.url ?? "/", "http://x").pathname,
      );
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (pathname === "/_stats" && (method === "GET" || method === "HEAD")) {
      const body = JSON.stringify(Object.fromEntries([...counts].sort()));
      res.writeHead(200, {
        "content-type": "application/json",
        "content-length": Buffer.byteLength(body),
      });
      res.end(method === "HEAD" ? undefined : body);
      return;
    }
    counts.set(pathname, (counts.get(pathname) ?? 0) + 1);
    // Las peticiones con `Range` (reanudaciones) se cuentan aparte, con la clave `range:<ruta>`.
    if (req.headers.range) {
      const key = `range:${pathname}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    if (opts.slow) await new Promise((r) => setTimeout(r, opts.slow));
    if (method !== "GET" && method !== "HEAD") {
      res.writeHead(405, { allow: "GET, HEAD" }).end();
      return;
    }

    const rule = rules.find((r) => r.left > 0 && r.re.test(pathname));
    if (rule) rule.left--;
    if (rule?.mode === "500") {
      res.writeHead(500).end("fallo inyectado");
      return;
    }

    const file = normalize(join(root, pathname));
    if (
      pathname.includes("\0") ||
      (file !== root && !file.startsWith(root + sep))
    ) {
      res.writeHead(404).end();
      return;
    }
    let size: number;
    try {
      const st = await stat(file);
      if (!st.isFile()) throw new Error("no es fichero");
      size = st.size;
    } catch {
      res.writeHead(404).end();
      return;
    }

    const ext = file.slice(file.lastIndexOf(".")).toLowerCase();
    const headers: Record<string, string | number> = {
      "accept-ranges": "bytes",
      "content-type": TYPES[ext] ?? "application/octet-stream",
    };
    let status = 200;
    let start = 0;
    let end = size - 1;
    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      const range = parseRange(rangeHeader, size);
      if (range === "invalid") {
        res.writeHead(416, { "content-range": `bytes */${size}` }).end();
        return;
      }
      ({ start, end } = range);
      status = 206;
      headers["content-range"] = `bytes ${start}-${end}/${size}`;
    }
    const length = size === 0 ? 0 : end - start + 1;
    headers["content-length"] = length;
    res.writeHead(status, headers);
    if (method === "HEAD" || length === 0) {
      res.end();
      return;
    }
    if (rule?.mode === "cut") {
      // Envía la mitad del cuerpo y corta: el cliente ve una respuesta incompleta.
      const half = Math.max(1, Math.floor(length / 2));
      const stream = createReadStream(file, { start, end: start + half - 1 });
      stream.on("end", () => res.destroy());
      stream.pipe(res, { end: false });
      return;
    }
    createReadStream(file, { start, end }).pipe(res);
  };

  const server = createServer((req, res) => {
    handle(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(opts.port, opts.host ?? "127.0.0.1", () => resolve());
  });
  const port = (server.address() as AddressInfo).port;
  return {
    port,
    url: `http://127.0.0.1:${port}`,
    stats: () => Object.fromEntries(counts),
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
