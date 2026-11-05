/**
 * Formato de `assets-web` (sprint 37; lo escribe `pnpm pipeline web-publish`,
 * `tools/pipeline/src/web/publish-web.ts`, y lo describe `docs/assets-web.md`), visto desde el
 * service worker. Sin DOM ni APIs del worker: se prueba en Node.
 */

export interface WebIndex {
  readonly v: 1;
  readonly version: string;
  readonly files: number;
  readonly bytes: number;
  /** Por carpeta de primer nivel, los sha1 de sus trozos. */
  readonly shards: Readonly<Record<string, readonly string[]>>;
}

/** `ruta -> objeto` (`<sha1><ext>`) de un trozo. */
export type WebShard = Readonly<Record<string, string>>;

/** FNV-1a de 32 bits sobre las unidades UTF-16; igual que `fnv1a32` del pipeline. */
export function fnv1a32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function shardKey(rel: string): string {
  const slash = rel.indexOf("/");
  return slash === -1 ? "" : rel.slice(0, slash);
}

export function isWebIndex(x: unknown): x is WebIndex {
  if (typeof x !== "object" || x === null) return false;
  const i = x as Record<string, unknown>;
  return (
    i.v === 1 &&
    typeof i.version === "string" &&
    typeof i.shards === "object" &&
    i.shards !== null
  );
}

/** Sha1 del trozo que tiene `rel`, o `null` si su carpeta no está en el índice. */
export function shardFor(index: WebIndex, rel: string): string | null {
  const list = index.shards[shardKey(rel)];
  if (list === undefined || list.length === 0) return null;
  return list[fnv1a32(rel) % list.length] ?? null;
}

/**
 * Ruta relativa de una URL bajo `prefix` (`/assets/`), o `null` si no es un recurso del juego:
 * fuera del prefijo, vacía, o del propio formato (`_index.json`, `_o/`, `_shards/`).
 */
export function assetRel(pathname: string, prefix: string): string | null {
  if (!pathname.startsWith(prefix)) return null;
  let rel: string;
  try {
    rel = decodeURIComponent(pathname.slice(prefix.length));
  } catch {
    return null;
  }
  if (rel === "" || rel.startsWith("_") || rel.includes("..")) return null;
  return rel;
}

export const objectUrl = (prefix: string, name: string): string =>
  `${prefix}_o/${name.slice(0, 2)}/${name}`;

export const shardUrl = (prefix: string, hash: string): string =>
  `${prefix}_shards/${hash}.json`;

/** `[inicio, fin]` de `Range: bytes=a-b` sobre `size` bytes, o `null`. */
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
