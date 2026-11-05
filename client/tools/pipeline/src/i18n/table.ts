import fs from "node:fs";
import path from "node:path";

import { PIPELINE_DIR, type PipelinePaths } from "../config";
import { ensureDir } from "../util/fs";
import { stableStringifyPretty } from "../util/json";
import {
  detectFrench,
  type FrenchDictionary,
  type FrenchExceptions,
  NO_EXCEPTIONS,
} from "./french";

/**
 * Tablas de traducción de los datos propios de Demonis (sprint 46, T2 y T3). Cada tabla es un JSON
 * versionado en `tools/pipeline/i18n/<nombre>.es.json` con secciones `{ francés: español }`; la
 * etapa que genera los datos la aplica a cada texto al escribirlo.
 *
 * Una clave puede ser un patrón: los números del texto francés se sustituyen por `#1`, `#2`... en
 * orden («#1 à #2 dommages Feu»), y el español los repite donde toque («Daños: #1 a #2 (fuego)»).
 * La clave exacta manda sobre el patrón.
 *
 * Lo que no está en la tabla se queda como está; si el detector de francés lo marca, cuenta como
 * pendiente y la etapa lo escribe en `OUT/_build/i18n-missing/<nombre>.json` para traducirlo.
 */

export const I18N_DIR = path.join(PIPELINE_DIR, "i18n");

export type TranslationTable = Record<string, Record<string, string>>;

export function tableFile(name: string): string {
  return path.join(I18N_DIR, `${name}.es.json`);
}

export function loadTable(name: string): TranslationTable {
  const file = tableFile(name);
  if (!fs.existsSync(file)) return {};
  return JSON.parse(fs.readFileSync(file, "utf8")) as TranslationTable;
}

const NUM_RE = /(?<![#~\d])\d+(?:[.,]\d+)?/g;

/** Patrón de un texto: números por `#1`, `#2`... y los números en orden. */
export function toPattern(text: string): { key: string; nums: string[] } {
  const nums: string[] = [];
  const key = text.replace(NUM_RE, (n) => {
    nums.push(n);
    return `#${nums.length}`;
  });
  return { key, nums };
}

function fillPattern(es: string, nums: readonly string[]): string {
  return es.replace(/#(\d)/g, (m, d: string) => nums[Number(d) - 1] ?? m);
}

/**
 * Texto francés -> español oficial de las familias `families` del lang (misma clave en `fr` y
 * `es`, texto distinto). Si un mismo texto francés tiene dos traducciones, gana la primera clave.
 */
export function buildLangMap(
  langRoot: string,
  families: readonly string[],
): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (fr: unknown, es: unknown): void => {
    if (typeof fr === "string") {
      if (typeof es === "string" && es !== fr && !out.has(fr.trim())) {
        out.set(fr.trim(), es.trim());
      }
      return;
    }
    if (Array.isArray(fr)) {
      if (Array.isArray(es)) {
        fr.forEach((v, i) => {
          walk(v, es[i]);
        });
      }
      return;
    }
    if (typeof fr === "object" && fr !== null) {
      if (typeof es !== "object" || es === null || Array.isArray(es)) return;
      const e = es as Record<string, unknown>;
      for (const [k, v] of Object.entries(fr)) walk(v, e[k]);
    }
  };
  for (const family of families) {
    const frFile = path.join(langRoot, "fr", `${family}.json`);
    const esFile = path.join(langRoot, "es", `${family}.json`);
    if (!fs.existsSync(frFile) || !fs.existsSync(esFile)) continue;
    walk(
      JSON.parse(fs.readFileSync(frFile, "utf8")),
      JSON.parse(fs.readFileSync(esFile, "utf8")),
    );
  }
  return out;
}

export class Translator {
  /** Textos franceses sin traducción, por sección (en orden de aparición). */
  readonly missing = new Map<string, Set<string>>();
  /** Claves de la tabla que se usaron (para detectar las que sobran). */
  readonly used = new Map<string, Set<string>>();

  /**
   * `langMap`: textos franceses del lang con su traducción oficial (`buildLangMap`); se usa cuando
   * la tabla no trae el texto, así que la tabla manda sobre el lang.
   */
  constructor(
    readonly name: string,
    readonly table: TranslationTable,
    private readonly dictionary?: FrenchDictionary,
    private readonly langMap?: ReadonlyMap<string, string>,
    private readonly exceptions: FrenchExceptions = NO_EXCEPTIONS,
  ) {}

  private mark(section: string, key: string): void {
    const s = this.used.get(section) ?? new Set();
    s.add(key);
    this.used.set(section, s);
  }

  /** Traducción de `text` en `section`; el mismo texto si no hay ninguna. */
  t(section: string, text: string): string {
    const sec = this.table[section];
    const lead = /^\s*/.exec(text)?.[0] ?? "";
    const trail = /\s*$/.exec(text)?.[0] ?? "";
    const core = text.trim();
    if (core === "") return text;
    if (sec !== undefined) {
      const exact = sec[core];
      if (exact !== undefined) {
        this.mark(section, core);
        return lead + exact + trail;
      }
      const { key, nums } = toPattern(core);
      const pat = nums.length > 0 ? sec[key] : undefined;
      if (pat !== undefined) {
        this.mark(section, key);
        return lead + fillPattern(pat, nums) + trail;
      }
    }
    const official = this.langMap?.get(core);
    if (official !== undefined) return lead + official + trail;
    if (detectFrench(core, this.dictionary, this.exceptions)) {
      // Con números se apunta el patrón: una sola traducción sirve para todos los rangos.
      const s = this.missing.get(section) ?? new Set();
      s.add(toPattern(core).key);
      this.missing.set(section, s);
    }
    return text;
  }

  get missingCount(): number {
    let n = 0;
    for (const s of this.missing.values()) n += s.size;
    return n;
  }

  /**
   * Escribe los pendientes en `OUT/_build/i18n-missing/<nombre>.json` (formato de la tabla, con el
   * español a `null`) o borra el fichero si no hay ninguno. Devuelve el número de pendientes.
   */
  writeMissing(paths: PipelinePaths): number {
    const build = paths.build ?? path.join(paths.out, "_build");
    const file = path.join(build, "i18n-missing", `${this.name}.json`);
    if (this.missingCount === 0) {
      fs.rmSync(file, { force: true });
      return 0;
    }
    ensureDir(path.dirname(file));
    const out: Record<string, Record<string, null>> = {};
    for (const [section, texts] of this.missing) {
      out[section] = Object.fromEntries([...texts].map((t) => [t, null]));
    }
    fs.writeFileSync(file, stableStringifyPretty(out));
    return this.missingCount;
  }
}
