/**
 * Importador del Héroes Flash en el `main` (sprint 32, T5). El usuario elige la carpeta del
 * Héroes Flash (la que contiene `saved-team.json`; el Héroes Flash guarda sus datos junto a su
 * código: `app-main.cjs:36-38,151`, `path.join(__dirname, ...)`, no usa `app.getPath`). Se leen
 * en solo lectura hasta cuatro ficheros de como mucho 1 MB cada uno, se pasan por el importador
 * puro de game-core y el resultado queda pendiente: solo `apply` (que el renderer llama tras la
 * confirmación del usuario) escribe en el `store`.
 */

import { constants } from "node:fs";
import { open, stat } from "node:fs/promises";

import {
  EMPTY_HEROES_ROSTER,
  HEROES_FLASH_FILES,
  type HeroesFlashImport,
  importHeroesFlash,
  mergeRosters,
  parseControls,
  parsePreferences,
  parseRoster,
} from "@dc/game-core";

import type {
  ImportErrorCode,
  ImportHeroesFlashApplied,
  ImportHeroesFlashPreview,
  ImportMode,
} from "../../shared/ipc";
import { joinPath } from "../fsLike";
import type { Store } from "../store";

/** Tamaño máximo de cada fichero del Héroes Flash que se lee. */
export const MAX_IMPORT_FILE_BYTES = 1_048_576;

export class ImportError extends Error {
  readonly code: ImportErrorCode;
  constructor(code: ImportErrorCode) {
    super(code);
    this.name = "ImportError";
    this.code = code;
  }
}

export type ImportRead =
  | { kind: "missing" }
  | { kind: "notFile" }
  | { kind: "tooLarge" }
  | { kind: "ok"; text: string };

export interface ImportFs {
  /** Lee un fichero regular de como mucho `maxBytes` (nunca más, aunque crezca mientras se lee). */
  read(path: string, maxBytes: number): Promise<ImportRead>;
}

/**
 * Lectura real (revisión final del sprint 32): solo ficheros regulares (una FIFO o un dispositivo
 * con tamaño 0 bloquearían `readFile` o no acabarían nunca), abiertos sin bloquear y leídos hasta
 * `maxBytes + 1` bytes.
 */
export const nodeImportFs: ImportFs = {
  async read(path, maxBytes) {
    let info: Awaited<ReturnType<typeof stat>>;
    try {
      info = await stat(path);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        return { kind: "missing" };
      }
      throw err;
    }
    if (!info.isFile()) return { kind: "notFile" };
    if (info.size > maxBytes) return { kind: "tooLarge" };
    const handle = await open(
      path,
      constants.O_RDONLY | (constants.O_NONBLOCK ?? 0),
    );
    try {
      if (!(await handle.stat()).isFile()) return { kind: "notFile" };
      const buffer = Buffer.alloc(maxBytes + 1);
      let length = 0;
      while (length < buffer.length) {
        const { bytesRead } = await handle.read(
          buffer,
          length,
          buffer.length - length,
          length,
        );
        if (bytesRead === 0) break;
        length += bytesRead;
      }
      if (length > maxBytes) return { kind: "tooLarge" };
      return { kind: "ok", text: buffer.toString("utf8", 0, length) };
    } finally {
      await handle.close();
    }
  },
};

export interface HeroesFlashImporter {
  /** Abre el selector, lee, importa y deja el resultado pendiente. */
  preview(): Promise<ImportHeroesFlashPreview>;
  /** Escribe lo pendiente en el `store` (solo lectura del origen). */
  apply(mode: ImportMode): Promise<ImportHeroesFlashApplied>;
}

type Rec = Record<string, unknown>;
const isRec = (x: unknown): x is Rec =>
  typeof x === "object" && x !== null && !Array.isArray(x);

export function createHeroesFlashImporter(opts: {
  store: Store;
  fs: ImportFs;
  /** Carpeta elegida por el usuario, o `null` si cancela. */
  pickFolder(): Promise<string | null>;
}): HeroesFlashImporter {
  const { store, fs } = opts;
  let pending: HeroesFlashImport | null = null;

  async function hasExisting(): Promise<boolean> {
    const roster = parseRoster(await store.get("heroes.roster"));
    if (
      roster.ok &&
      (roster.value.compositions.length > 0 || roster.value.slots.length > 0)
    ) {
      return true;
    }
    return (
      (await store.get("heroes.preferences")) !== undefined ||
      (await store.get("heroes.controls")) !== undefined
    );
  }

  return {
    async preview() {
      pending = null;
      const dir = await opts.pickFolder();
      if (dir === null) throw new ImportError("cancelled");
      const files: Record<string, unknown> = {};
      const unreadable: Array<{ path: string; reason: string }> = [];
      for (const name of Object.values(HEROES_FLASH_FILES)) {
        const path = joinPath(dir, name);
        try {
          const read = await fs.read(path, MAX_IMPORT_FILE_BYTES);
          if (read.kind === "missing") continue;
          if (read.kind === "notFile") {
            unreadable.push({ path: name, reason: "no es un fichero" });
            continue;
          }
          if (read.kind === "tooLarge") {
            unreadable.push({ path: name, reason: "el fichero supera 1 MB" });
            continue;
          }
          files[name] = JSON.parse(read.text) as unknown;
        } catch {
          unreadable.push({ path: name, reason: "no es un JSON legible" });
        }
      }
      if (Object.keys(files).length === 0 && unreadable.length === 0) {
        throw new ImportError("noFiles");
      }
      const result = importHeroesFlash(files);
      pending = result;
      const report = result.report.map((r) => ({
        file: r.file,
        imported: r.imported,
        skipped: [...r.skipped],
      }));
      for (const u of unreadable) {
        report.push({
          file: u.path,
          imported: 0,
          skipped: [{ path: "", reason: u.reason }],
        });
      }
      return { report, hasExisting: await hasExisting() };
    },

    async apply(mode) {
      const imported = pending;
      if (imported === null) throw new ImportError("noPending");
      try {
        const existingRoster = parseRoster(await store.get("heroes.roster"));
        const currentRoster = existingRoster.ok
          ? existingRoster.value
          : EMPTY_HEROES_ROSTER;
        const storedPrefs = await store.get("heroes.preferences");
        const storedControls = await store.get("heroes.controls");
        const replace = mode === "replace";

        let roster = currentRoster;
        if (imported.roster !== null) {
          roster = replace
            ? imported.roster
            : mergeRosters(currentRoster, imported.roster).roster;
          await store.set("heroes.roster", roster);
        }
        let preferences = parsePreferences(storedPrefs);
        if (
          imported.preferences !== null &&
          (replace || storedPrefs === undefined)
        ) {
          await store.set("heroes.preferences", imported.preferences);
          preferences = { ok: true, value: imported.preferences };
        }
        let controls = parseControls(storedControls);
        if (
          imported.controls !== null &&
          (replace || storedControls === undefined)
        ) {
          await store.set("heroes.controls", imported.controls);
          controls = { ok: true, value: imported.controls };
        }

        const settingsChanged = await applySettings(store, imported, replace);
        pending = null;
        return {
          roster,
          preferences: preferences.ok ? preferences.value : null,
          controls: controls.ok ? controls.value : null,
          settingsChanged,
        };
      } catch {
        throw new ImportError("storeError");
      }
    },
  };
}

/** Mezcla `settingsPatch` sobre el blob crudo (conserva `heroes`, `rememberedAccount`, etc.). */
async function applySettings(
  store: Store,
  imported: HeroesFlashImport,
  replace: boolean,
): Promise<boolean> {
  const patch = imported.settingsPatch as Rec;
  if (Object.keys(patch).length === 0) return false;
  const raw = await store.get("settings");
  const blob: Rec = isRec(raw) ? { ...raw } : {};
  let changed = false;
  for (const [section, values] of Object.entries(patch)) {
    if (!isRec(values)) continue;
    const current: Rec = isRec(blob[section])
      ? { ...(blob[section] as Rec) }
      : {};
    for (const [key, value] of Object.entries(values)) {
      if (!replace && current[key] !== undefined) continue;
      current[key] = value;
      changed = true;
    }
    blob[section] = current;
  }
  if (changed) {
    if (blob.version === undefined) blob.version = 1;
    await store.set("settings", blob);
  }
  return changed;
}
