/**
 * Superficie mínima del sistema de ficheros que usan `store` y `secrets`, para probarlos con
 * un directorio temporal o con dobles que fallan. `nodeFs` es la implementación real.
 */

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";

export interface FsLike {
  /** Contenido del fichero, o `null` si no existe. */
  readText(path: string): Promise<string | null>;
  /** Crea el directorio (y los padres) si falta. */
  ensureDir(path: string): Promise<void>;
  writeText(path: string, data: string, mode?: number): Promise<void>;
  rename(from: string, to: string): Promise<void>;
}

export const nodeFs: FsLike = {
  async readText(path) {
    try {
      return await readFile(path, "utf8");
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw err;
    }
  },
  async ensureDir(path) {
    await mkdir(path, { recursive: true });
  },
  async writeText(path, data, mode) {
    await writeFile(
      path,
      data,
      mode === undefined ? "utf8" : { encoding: "utf8", mode },
    );
  },
  async rename(from, to) {
    await rename(from, to);
  },
};

/** Ruta `dir/name` con separador `/` (válido en Windows y POSIX para `node:fs`). */
export function joinPath(dir: string, name: string): string {
  return dir.endsWith("/") || dir.endsWith("\\")
    ? `${dir}${name}`
    : `${dir}/${name}`;
}
