/**
 * Protocolo `dca://assets/<ruta>` (sprint 31, T2). Sustituye a `registerAssetsProtocol` del
 * sprint 12. Dos modos:
 *
 * - `dev`: carpeta tal cual (`assets-out/` o `--assets <dir>`), con `resolveAssetPath`.
 * - `store`: `files[ruta]` del manifiesto de `current.json` -> `objects/<aa>/<sha1>`. Sin versión
 *   instalada responde 503; ruta ausente de `files`, 404.
 *
 * Sin Electron: el `main` registra el esquema privilegiado antes de `ready` y pasa
 * `handler` a `protocol.handle` con `net.fetch` como `fetchFile`.
 */

import { pathToFileURL } from "node:url";

import { assetMime, parseAssetKey, resolveAssetPath } from "../assetsPath";
import type { AssetStore } from "./AssetStore";

export type AssetSource =
  | { kind: "dev"; root: string }
  | { kind: "store"; store: AssetStore };

export interface AssetServerOptions {
  source: AssetSource;
  /** `net.fetch` en producción; `file://` con `Range` reenviado. */
  fetchFile: (
    fileUrl: string,
    init?: { headers: Record<string, string> },
  ) => Promise<Response>;
}

export function createAssetHandler(
  opts: AssetServerOptions,
): (request: Request) => Promise<Response> {
  const { source, fetchFile } = opts;
  // La página es otro origen (`http://localhost` en desarrollo, `file://` empaquetada).
  // `nosniff` y una CSP cerrada: si algo navegara a un SVG o JSON de `dca://`, no ejecuta nada
  // (para `<img>`, texturas y `fetch` la CSP de la respuesta no cuenta).
  const headers = (extra: Record<string, string> = {}) => ({
    "Access-Control-Allow-Origin": "*",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    ...extra,
  });
  const fail = (status: number, text: string): Response =>
    new Response(text, { status, headers: headers() });

  // Manifiesto de la versión actual en memoria; se invalida si `current` cambia.
  let cached: {
    version: string;
    files: Readonly<Record<string, string>>;
  } | null = null;

  async function locate(request: Request): Promise<string | Response> {
    if (source.kind === "dev") {
      const file = resolveAssetPath(source.root, request.url);
      return file ?? fail(404, "not found");
    }
    const key = parseAssetKey(request.url);
    if (key === null) return fail(404, "not found");
    const current = await source.store.current();
    if (current === null) return fail(503, "assets not installed");
    if (cached?.version !== current.version) {
      const manifest = await source.store.manifest(current.version);
      if (manifest === null) return fail(503, "assets not installed");
      cached = { version: current.version, files: manifest.files };
    }
    // Ruta exacta, sensible a mayúsculas, sin heredar propiedades de Object.
    if (!Object.hasOwn(cached.files, key)) return fail(404, "not found");
    const sha1 = cached.files[key];
    if (typeof sha1 !== "string" || !/^[0-9a-f]{40}$/.test(sha1)) {
      return fail(404, "not found");
    }
    return source.store.pathFor(sha1);
  }

  return async (request) => {
    try {
      const located = await locate(request);
      if (typeof located !== "string") return located;
      const mimeKey = parseAssetKey(request.url) ?? located;
      // `Range` se reenvía: el `<audio>` de la música (sprint 30) necesita buscar para el bucle.
      const range = request.headers.get("range");
      const upstream = await fetchFile(
        pathToFileURL(located).toString(),
        range === null ? undefined : { headers: { range } },
      );
      if (!upstream.ok) return fail(404, "not found");
      const extra: Record<string, string> = {
        "Content-Type": assetMime(mimeKey),
        "Accept-Ranges": "bytes",
      };
      if (range !== null) {
        for (const name of ["content-range", "content-length"]) {
          const value = upstream.headers.get(name);
          if (value !== null) extra[name] = value;
        }
      }
      return new Response(upstream.body, {
        status: upstream.status,
        headers: headers(extra),
      });
    } catch {
      return fail(404, "not found");
    }
  };
}
