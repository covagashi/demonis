/**
 * Resolución de rutas del protocolo `dca://` (sprint 12, T7). Pura y sin Electron: el `main` solo
 * llama a `protocol.handle` y a `net.fetch` con lo que devuelve esto.
 *
 * `dca://assets/<ruta>` se sirve desde una carpeta raíz en desarrollo (`assets-out/` o
 * `--assets <dir>`) o, empaquetada, desde el almacén por contenido de `userData/assets` (sprint 31,
 * `AssetServer`). Se rechaza todo lo que no sea una ruta relativa: otro host, `..`, barras
 * invertidas, unidades de disco, NUL y codificaciones dobles.
 */

import { isAbsolute, join, relative, resolve, sep } from "node:path";

export const ASSETS_SCHEME = "dca";
export const ASSETS_HOST = "assets";

/**
 * Clave de asset (`tiles/tiles.json`) que pide `requestUrl`, o `null` si la petición no es válida:
 * otro host, usuario o puerto, `..`, `.`, `\`, `:`, NUL, codificaciones dobles o ruta vacía. Es la
 * clave exacta de `files` del manifiesto (sensible a mayúsculas) y la base de `resolveAssetPath`.
 */
export function parseAssetKey(requestUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(requestUrl);
  } catch {
    return null;
  }
  if (url.protocol !== `${ASSETS_SCHEME}:` || url.hostname !== ASSETS_HOST) {
    return null;
  }
  if (url.username !== "" || url.password !== "" || url.port !== "") {
    return null;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  // Tras decodificar no puede quedar nada que cambie de directorio o de unidad.
  if (
    decoded.includes("\0") ||
    decoded.includes("\\") ||
    decoded.includes(":")
  ) {
    return null;
  }
  const parts = decoded.split("/").filter((part) => part !== "");
  if (parts.length === 0) return null;
  if (parts.some((part) => part === ".." || part === ".")) return null;
  return parts.join("/");
}

/**
 * Ruta absoluta del fichero que pide `requestUrl` bajo `root` (modo desarrollo), o `null` si no se
 * debe servir. No mira el disco: que exista lo decide quien lee.
 */
export function resolveAssetPath(
  root: string,
  requestUrl: string,
): string | null {
  const key = parseAssetKey(requestUrl);
  if (key === null) return null;
  const base = resolve(root);
  const target = resolve(join(base, ...key.split("/")));
  const rel = relative(base, target);
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) return null;
  if (!target.startsWith(base + sep)) return null;
  return target;
}

const MIME: Readonly<Record<string, string>> = {
  ".json": "application/json",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".mp3": "audio/mpeg",
};

/** `Content-Type` por extensión; `application/octet-stream` si no se conoce. */
export function assetMime(path: string): string {
  const dot = path.lastIndexOf(".");
  return (
    (dot === -1 ? undefined : MIME[path.slice(dot).toLowerCase()]) ??
    "application/octet-stream"
  );
}
