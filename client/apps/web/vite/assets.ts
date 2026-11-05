/**
 * `/assets/` en `pnpm dev:web` y `vite preview` (sprint 36, T6): sirve `assets-out/` tal cual, como
 * el modo `dev` del protocolo `dca://` de escritorio (docs/ipc.md, «Protocolo `dca://`»), o la
 * carpeta de `pnpm pipeline web-publish` (sprint 37) con las mismas reglas que el Caddy
 * (`server/docker/caddy/Caddyfile`): `_o/` y `_shards/` inmutables un año, el resto `no-cache` con
 * `ETag`, y el `.br` de al lado si el navegador acepta Brotli. Admite `Range` (la música va por
 * streaming).
 */

import { createReadStream, existsSync, type Stats, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";

import { assetMime } from "../../desktop/src/main/assetsPath";
import { parseRange } from "../src/sw/resolve";

/** Ruta del fichero dentro de `root`, o `null` si la URL sale de la raíz o no es válida. */
export function resolveAssetFile(
  root: string,
  prefix: string,
  url: string,
): string | null {
  const pathname = url.split("?")[0]?.split("#")[0] ?? "";
  if (!pathname.startsWith(prefix)) return null;
  let rel: string;
  try {
    rel = decodeURIComponent(pathname.slice(prefix.length));
  } catch {
    return null;
  }
  if (
    rel === "" ||
    rel.includes("\0") ||
    rel.includes("\\") ||
    rel.includes(":") ||
    rel.split("/").some((part) => part === ".." || part === ".")
  ) {
    return null;
  }
  const file = path.resolve(root, rel);
  return file.startsWith(path.resolve(root) + path.sep) ? file : null;
}

export function assetsMiddleware(root: string, prefix = "/assets/") {
  return (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void,
  ): void => {
    const url = req.url ?? "";
    if (!url.startsWith(prefix)) {
      next();
      return;
    }
    const file = resolveAssetFile(root, prefix, url);
    let stat: Stats | null = null;
    if (file !== null) {
      try {
        stat = statSync(file);
      } catch {
        stat = null;
      }
    }
    if (file === null || stat === null || !stat.isFile()) {
      res.statusCode = 404;
      res.end();
      return;
    }
    res.setHeader("Content-Type", assetMime(file));
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Vary", "Accept-Encoding");
    const rel = url.slice(prefix.length);
    res.setHeader(
      "Cache-Control",
      rel.startsWith("_o/") || rel.startsWith("_shards/")
        ? "public, max-age=31536000, immutable"
        : "no-cache",
    );
    const etag = `"${stat.size.toString(36)}-${Math.trunc(stat.mtimeMs).toString(36)}"`;
    res.setHeader("ETag", etag);
    if (req.headers["if-none-match"] === etag) {
      res.statusCode = 304;
      res.end();
      return;
    }
    const rangeHeader = req.headers.range;
    if (rangeHeader !== undefined) {
      const range = parseRange(rangeHeader, stat.size);
      if (range === null) {
        res.statusCode = 416;
        res.setHeader("Content-Range", `bytes */${stat.size}`);
        res.end();
        return;
      }
      const [start, end] = range;
      res.statusCode = 206;
      res.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
      res.setHeader("Content-Length", String(end - start + 1));
      createReadStream(file, { start, end }).pipe(res);
      return;
    }
    const br = `${file}.br`;
    const acceptsBr = /\bbr\b/.test(
      String(req.headers["accept-encoding"] ?? ""),
    );
    if (acceptsBr && existsSync(br)) {
      res.statusCode = 200;
      res.setHeader("Content-Encoding", "br");
      res.setHeader("Content-Length", String(statSync(br).size));
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      createReadStream(br).pipe(res);
      return;
    }
    res.statusCode = 200;
    res.setHeader("Content-Length", String(stat.size));
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    createReadStream(file).pipe(res);
  };
}
