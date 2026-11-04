/**
 * `/assets/` en `pnpm dev:web` y `vite preview` (sprint 36, T6): sirve `assets-out/` tal cual, como
 * el modo `dev` del protocolo `dca://` de escritorio (docs/ipc.md, «Protocolo `dca://`»). Admite
 * `Range` (la música va por streaming). La publicación con nombres por hash y caché es del
 * sprint 37.
 */

import { createReadStream, type Stats, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";

import { assetMime } from "../../desktop/src/main/assetsPath";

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

/** `[inicio, fin]` de una cabecera `Range: bytes=a-b`, o `null` si no se puede servir. */
export function parseRange(
  header: string,
  size: number,
): [number, number] | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (m === null || (m[1] === "" && m[2] === "")) return null;
  let start: number;
  let end: number;
  if (m[1] === "") {
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  return start <= end && start < size ? [start, end] : null;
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
    res.setHeader("Cache-Control", "no-cache");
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
    res.statusCode = 200;
    res.setHeader("Content-Length", String(stat.size));
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    createReadStream(file).pipe(res);
  };
}
