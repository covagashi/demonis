/**
 * Migración única del directorio de datos (sprint 31, revisión final). Hasta el sprint 31 el
 * `package.json` de `@dc/desktop` no tenía `productName` y Electron guardaba los datos en
 * `<appData>/@dc/desktop` (`pnpm dev`); desde T8 es `<appData>/Demonis`. Se copian
 * `store.json` (ajustes, roster de Héroes, `ui.layout`...) y `secrets.json` solo si el destino no
 * tiene ninguno de los dos; el origen no se borra ni se modifica. Sin Electron.
 */

import {
  chmodSync,
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
} from "node:fs";
import { join } from "node:path";

import { SECRETS_FILE } from "./secrets";
import { STORE_FILE } from "./store";

/** Carpeta antigua relativa a `appData` (nombre del paquete sin `productName`). */
export const LEGACY_USER_DATA = ["@dc", "desktop"] as const;

export interface MigrationFs {
  exists(path: string): boolean;
  ensureDir(path: string): void;
  /** Copia sin pisar: falla si el destino ya existe. */
  copyExclusive(from: string, to: string): void;
  chmod(path: string, mode: number): void;
}

export const nodeMigrationFs: MigrationFs = {
  exists: (path) => existsSync(path),
  ensureDir: (path) => {
    mkdirSync(path, { recursive: true });
  },
  copyExclusive: (from, to) => copyFileSync(from, to, constants.COPYFILE_EXCL),
  chmod: (path, mode) => chmodSync(path, mode),
};

export type MigrationResult = "copied" | "skipped" | "failed";

export function migrateLegacyUserData(opts: {
  from: string;
  to: string;
  fs?: MigrationFs;
}): { result: MigrationResult; files: string[] } {
  const fs = opts.fs ?? nodeMigrationFs;
  const { from, to } = opts;
  if (from === to) return { result: "skipped", files: [] };
  const names = [STORE_FILE, SECRETS_FILE];
  // Con cualquiera de los dos ya en el destino, el destino manda: no se mezcla.
  if (names.some((name) => fs.exists(join(to, name)))) {
    return { result: "skipped", files: [] };
  }
  const present = names.filter((name) => fs.exists(join(from, name)));
  if (present.length === 0) return { result: "skipped", files: [] };
  const copied: string[] = [];
  try {
    fs.ensureDir(to);
    for (const name of present) {
      fs.copyExclusive(join(from, name), join(to, name));
      copied.push(name);
      if (name === SECRETS_FILE) fs.chmod(join(to, name), 0o600);
    }
  } catch {
    return { result: "failed", files: copied };
  }
  return { result: "copied", files: copied };
}
