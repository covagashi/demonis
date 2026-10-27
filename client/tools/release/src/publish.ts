import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  rename,
  stat,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  compareSemver,
  manifestVersion,
  parseManifest,
  sha1OfFile,
  sha1OfString,
  stableStringify,
} from "./manifest";

export interface PublishOptions {
  /** Carpeta `assets-out`. */
  assets: string;
  /** Carpeta `dist` de la app (puede faltar o estar vacía). */
  app: string;
  /** Carpeta de publicación. */
  out: string;
  channel: string;
  minApp: string;
  /** Mensajes de avance. */
  log?: (line: string) => void;
}

export interface PublishResult {
  newObjects: number;
  newObjectBytes: number;
  totalObjects: number;
  appFilesCopied: string[];
  /** Rutas relativas a `out` de todo lo que se escribió. Vacío en una segunda ejecución sin cambios. */
  written: string[];
  manifestVersion: string;
}

/** Paquetes y metadatos que se copian de `--app`; el resto de `dist/` (unpacked, builder-debug) no. */
const APP_FILE = /^(latest[^/]*\.yml|.+\.(blockmap|exe|zip|dmg|AppImage|deb))$/;

const HASH_CONCURRENCY = 8;

export class PublishError extends Error {}

/** `win32-x64`, `darwin-arm64`, `linux-x64-appimage`, `linux-x64-deb`; null si no es un paquete descargable a mano. */
export function downloadKey(file: string): string | null {
  if (/-Setup-.+\.exe$/.test(file)) return "win32-x64";
  const dmg = /-(x64|arm64)\.dmg$/.exec(file);
  if (dmg) return `darwin-${dmg[1]}`;
  if (/\.AppImage$/.test(file)) return "linux-x64-appimage";
  if (/\.deb$/.test(file)) return "linux-x64-deb";
  return null;
}

export function ymlVersion(text: string): string | null {
  const m = /^version:\s*['"]?([^'"\s]+)['"]?\s*$/m.exec(text);
  return m?.[1] ?? null;
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function readIfExists(path: string): Promise<Buffer | null> {
  try {
    return await readFile(path);
  } catch {
    return null;
  }
}

async function atomicWrite(
  path: string,
  data: string | Uint8Array,
): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.tmp-${process.pid}`;
  await writeFile(tmp, data);
  await rename(tmp, path);
}

async function atomicCopy(from: string, to: string): Promise<void> {
  await mkdir(dirname(to), { recursive: true });
  const tmp = `${to}.tmp-${process.pid}`;
  await copyFile(from, tmp);
  await rename(tmp, to);
}

/** Ejecuta `fn` sobre `items` con como mucho `limit` en paralelo. */
async function pool<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (next < items.length) {
        const item = items[next++] as T;
        await fn(item);
      }
    },
  );
  await Promise.all(workers);
}

/** Escribe solo si el contenido cambia. Devuelve true si escribió. */
async function writeIfChanged(
  path: string,
  data: string | Buffer,
): Promise<boolean> {
  const current = await readIfExists(path);
  const next = typeof data === "string" ? Buffer.from(data) : data;
  if (current?.equals(next)) return false;
  await atomicWrite(path, next);
  return true;
}

async function sameFile(a: string, b: string): Promise<boolean> {
  const [sa, sb] = await Promise.all([stat(a), stat(b).catch(() => null)]);
  if (!sb || sa.size !== sb.size) return false;
  return (await sha1OfFile(a)) === (await sha1OfFile(b));
}

async function listLatestVersions(dir: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  let names: string[] = [];
  try {
    names = await readdir(dir);
  } catch {
    return out;
  }
  for (const name of names) {
    if (!/^latest[^/]*\.yml$/.test(name)) continue;
    const v = ymlVersion(await readFile(join(dir, name), "utf8"));
    if (v) out.set(name, v);
  }
  return out;
}

export async function publish(opts: PublishOptions): Promise<PublishResult> {
  const log = opts.log ?? (() => {});
  const written: string[] = [];
  const rel = (p: string) => p.slice(opts.out.length + 1);

  // 1. Manifiesto y comprobación de cada sha1 contra el fichero.
  const manifestPath = join(opts.assets, "manifest.json");
  const manifestBytes = await readFile(manifestPath);
  const manifest = parseManifest(manifestBytes.toString("utf8"), manifestPath);
  const entries = Object.entries(manifest.files);
  for (const [path] of entries) {
    if (
      path === "manifest.json" ||
      path === "_build" ||
      path.startsWith("_build/")
    ) {
      throw new PublishError(
        `${path}: ruta no distribuible en files del manifiesto`,
      );
    }
  }
  if (manifestVersion(manifest.files) !== manifest.version) {
    throw new PublishError(
      `manifest.version ${manifest.version} no coincide con el sha1 de files (${manifestVersion(manifest.files)})`,
    );
  }

  const sizes: Record<string, number> = {};
  let totalBytes = 0;
  const failures: string[] = [];
  await pool(entries, HASH_CONCURRENCY, async ([path, sha1]) => {
    const file = join(opts.assets, path);
    let actual: string;
    let size: number;
    try {
      size = (await stat(file)).size;
      actual = await sha1OfFile(file);
    } catch {
      failures.push(`${path}: falta el fichero`);
      return;
    }
    if (actual !== sha1) {
      failures.push(`${path}: sha1 ${actual} distinto del manifiesto ${sha1}`);
      return;
    }
    sizes[sha1] = size;
    totalBytes += size;
  });
  if (failures.length > 0) {
    failures.sort();
    throw new PublishError(
      `${failures.length} fichero(s) no coinciden con el manifiesto:\n${failures.slice(0, 20).join("\n")}`,
    );
  }

  // 2. Paquetes de la app que se copiarán y comprobación de minApp antes de escribir nada.
  const appOut = join(opts.out, "app");
  let appNames: string[] = [];
  try {
    appNames = (await readdir(opts.app, { withFileTypes: true }))
      .filter((d) => d.isFile() && APP_FILE.test(d.name))
      .map((d) => d.name)
      .sort();
  } catch {
    log(`sin carpeta de app (${opts.app}): solo se publican los assets`);
  }
  const published = await listLatestVersions(appOut);
  const incoming = await listLatestVersions(opts.app);
  for (const [name, v] of incoming) published.set(name, v);
  for (const [name, v] of published) {
    if (compareSemver(opts.minApp, v) > 0) {
      throw new PublishError(
        `--min-app ${opts.minApp} es mayor que la versión ${v} de ${name}: esa plataforma quedaría en appTooOld`,
      );
    }
  }

  // 3. Objetos nuevos.
  const bySha1 = new Map<string, string>();
  for (const [path, sha1] of entries)
    if (!bySha1.has(sha1)) bySha1.set(sha1, path);
  const assetsOut = join(opts.out, "assets");
  let newObjects = 0;
  let newObjectBytes = 0;
  const objects = [...bySha1];
  await pool(objects, HASH_CONCURRENCY, async ([sha1, path]) => {
    const dest = join(assetsOut, "objects", sha1.slice(0, 2), sha1);
    if (await exists(dest)) return;
    await atomicCopy(join(opts.assets, path), dest);
    newObjects++;
    newObjectBytes += sizes[sha1] ?? 0;
    written.push(rel(dest));
  });

  // 4. Manifiesto, tamaños y canal.
  const manifestDest = join(assetsOut, "manifests", `${manifest.version}.json`);
  if (await writeIfChanged(manifestDest, manifestBytes))
    written.push(rel(manifestDest));
  const sizesDest = join(
    assetsOut,
    "manifests",
    `${manifest.version}.sizes.json`,
  );
  if (await writeIfChanged(sizesDest, stableStringify(sizes)))
    written.push(rel(sizesDest));
  const channel = {
    fileCount: entries.length,
    manifestSha1: sha1OfString(manifestBytes),
    minApp: opts.minApp,
    pipelineVersion: manifest.pipelineVersion,
    totalBytes,
    version: manifest.version,
  };
  const channelDest = join(assetsOut, "channels", `${opts.channel}.json`);
  if (await writeIfChanged(channelDest, stableStringify(channel)))
    written.push(rel(channelDest));

  // 5. App: copia lo que falte o cambie, nunca borra.
  const appFilesCopied: string[] = [];
  for (const name of appNames) {
    const dest = join(appOut, name);
    if (await sameFile(join(opts.app, name), dest)) continue;
    await atomicCopy(join(opts.app, name), dest);
    appFilesCopied.push(name);
    written.push(rel(dest));
  }

  // 6. downloads.json fusionado por clave.
  const found: Record<string, string> = {};
  for (const name of appNames) {
    const key = downloadKey(name);
    if (key) found[key] = name;
  }
  if (Object.keys(found).length > 0) {
    const dlPath = join(appOut, "downloads.json");
    const prevBytes = await readIfExists(dlPath);
    const prev = prevBytes
      ? (JSON.parse(prevBytes.toString("utf8")) as {
          version?: string;
          files?: Record<string, string>;
        })
      : {};
    const versions = [...incoming.values()];
    const newest = versions.sort(compareSemver).at(-1);
    const prevVersion = prev.version;
    const version =
      newest && (!prevVersion || compareSemver(newest, prevVersion) >= 0)
        ? newest
        : (prevVersion ?? newest ?? "0.0.0");
    const merged = { files: { ...(prev.files ?? {}), ...found }, version };
    if (await writeIfChanged(dlPath, stableStringify(merged)))
      written.push(rel(dlPath));
  }

  const result: PublishResult = {
    newObjects,
    newObjectBytes,
    totalObjects: bySha1.size,
    appFilesCopied,
    written: written.sort(),
    manifestVersion: manifest.version,
  };
  log(
    `${newObjects} objetos nuevos (${newObjectBytes} bytes) de ${bySha1.size}; ` +
      `${appFilesCopied.length} ficheros de app; manifiesto ${manifest.version}`,
  );
  if (written.length === 0) log("sin cambios: no se escribió nada");
  return result;
}
