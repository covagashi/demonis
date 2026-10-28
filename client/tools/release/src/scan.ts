import { readdir, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import { listPackage, statFile } from "@electron/asar";

export interface ScanResult {
  /** Carpeta analizada. */
  dir: string;
  /** Ruta del `app.asar` encontrado. */
  asar: string;
  /** Ficheros en disco más entradas de fichero del asar (sin contar el asar). */
  files: number;
  /** Bytes de los ficheros en disco (el asar cuenta una vez, por su tamaño). */
  bytes: number;
  /** Motivos de rechazo: `<origen>: <ruta> (<regla>)`. */
  violations: string[];
}

/** Reglas del paquete limpio (regla 1 de `AGENTS.md`): nada de Flash, Ruffle, assets, fixtures, mapas ni secretos. */
export function forbiddenReason(relPath: string): string | null {
  const norm = relPath.replaceAll("\\", "/");
  const segments = norm.split("/").filter(Boolean);
  const name = (segments[segments.length - 1] ?? "").toLowerCase();
  const lowerSegments = segments.map((s) => s.toLowerCase());
  if (name.endsWith(".swf")) return "SWF";
  if (name.startsWith("pepflashplayer") || name.startsWith("libpepflashplayer"))
    return "PepperFlash";
  if (name.startsWith("ruffle")) return "Ruffle";
  if (/^flash.*\.dll$/.test(name)) return "Flash";
  if (lowerSegments.includes("assets-out")) return "assets-out";
  if (lowerSegments.includes("fixtures")) return "fixtures";
  if (name.endsWith(".map")) return "mapa de código fuente";
  if (name === ".env" || name.startsWith(".env.") || name === "secrets.json")
    return "secreto";
  return null;
}

async function walk(root: string): Promise<{ rel: string; size: number }[]> {
  const out: { rel: string; size: number }[] = [];
  async function visit(abs: string, rel: string): Promise<void> {
    for (const entry of await readdir(abs, { withFileTypes: true })) {
      const childAbs = join(abs, entry.name);
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await visit(childAbs, childRel);
      else out.push({ rel: childRel, size: (await stat(childAbs)).size });
    }
  }
  await visit(root, "");
  return out;
}

async function exists(path: string): Promise<boolean> {
  return stat(path).then(
    () => true,
    () => false,
  );
}

/** Busca `app.asar` en `resources/` (Windows y Linux) o `Contents/Resources/` (macOS). */
export async function findAsar(dir: string): Promise<string> {
  for (const candidate of [
    join(dir, "resources", "app.asar"),
    join(dir, "Contents", "Resources", "app.asar"),
  ]) {
    if (await exists(candidate)) return candidate;
  }
  throw new Error(
    `no hay app.asar en ${dir}/resources ni en ${dir}/Contents/Resources`,
  );
}

export async function scanPackage(dir: string): Promise<ScanResult> {
  const asar = await findAsar(dir);
  const violations: string[] = [];
  let files = 0;
  let bytes = 0;
  for (const file of await walk(dir)) {
    files += 1;
    bytes += file.size;
    const reason = forbiddenReason(file.rel);
    if (reason) violations.push(`${file.rel} (${reason})`);
  }
  files -= 1; // el propio app.asar se sustituye por sus entradas
  for (const entry of listPackage(asar, { isPack: false })) {
    const rel = entry.replace(/^[\\/]+/, "");
    const info = statFile(asar, rel);
    if ("files" in info) continue; // carpeta
    files += 1;
    const reason = forbiddenReason(rel);
    if (reason) violations.push(`app.asar:${rel} (${reason})`);
  }
  return { dir, asar, files, bytes, violations };
}

/** Carpetas desempaquetadas que hay en `dist/`: `*-unpacked` y los `.app` de `mac` y `mac-arm64`. */
export async function findPackages(dist: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dist, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const abs = join(dist, entry.name);
    if (entry.name.endsWith("-unpacked")) found.push(abs);
    else if (entry.name === "mac" || entry.name.startsWith("mac-")) {
      for (const inner of await readdir(abs, { withFileTypes: true })) {
        if (inner.isDirectory() && basename(inner.name).endsWith(".app"))
          found.push(join(abs, inner.name));
      }
    }
  }
  return found.sort();
}
