import fs from "node:fs";
import path from "node:path";

import type { PipelinePaths } from "../config";
import { makeTranslator } from "../i18n/inventory";
import type { Translator } from "../i18n/table";

/**
 * Textos del bestiario en español (sprint 46, T3). Los XML de `RC/demonis/bestiary` vienen en
 * francés; se traducen así, por orden:
 *
 * 1. Nombre de monstruo y de objeto: el del lang `es` por id (`M/<id>/n`, `I/u/<id>/n`).
 * 2. Áreas, subáreas, razas y superrazas de monstruo: el texto francés del lang `fr` (sin tildes ni
 *    mayúsculas, y sin el «Monstres» de las razas) lleva al español de la misma clave.
 * 3. Lo demás (familias sin raza, zonas): la tabla `tools/pipeline/i18n/demonis-bestiary.es.json`.
 *    Una zona «X - Salle N» se traduce por partes.
 */

export const BESTIARY_TABLE = "demonis-bestiary";

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Rec) : {};
const nameOf = (v: unknown): string | undefined => {
  const n = rec(v).n;
  return typeof n === "string" ? n : undefined;
};

/** Clave de comparación: sin tildes, sin elisiones (`l'`, `d'`), sin signos y en minúsculas. */
export function foldKey(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\b[ldjn]'/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function readLang(langRoot: string, locale: string, family: string): Rec {
  const file = path.join(langRoot, locale, `${family}.json`);
  return fs.existsSync(file)
    ? rec(JSON.parse(fs.readFileSync(file, "utf8")))
    : {};
}

export class BestiaryLocalizer {
  private readonly monsters: Rec;
  private readonly items: Rec;
  /** `foldKey(francés)` -> español de lugares (áreas, subáreas, superáreas). */
  private readonly places = new Map<string, string>();
  /** `foldKey(francés)` -> español de razas y superrazas. */
  private readonly races = new Map<string, string>();

  constructor(
    langRoot: string,
    readonly tr: Translator,
  ) {
    this.monsters = rec(readLang(langRoot, "es", "monsters").M);
    this.items = rec(rec(readLang(langRoot, "es", "items").I).u);
    const frMaps = rec(readLang(langRoot, "fr", "maps").MA);
    const esMaps = rec(readLang(langRoot, "es", "maps").MA);
    for (const kind of ["a", "sa"]) {
      const fr = rec(frMaps[kind]);
      const es = rec(esMaps[kind]);
      for (const [k, v] of Object.entries(fr)) {
        const f = nameOf(v);
        const e = nameOf(es[k]);
        if (f !== undefined && e !== undefined) {
          this.places.set(foldKey(f), e.replace(/^\/\/+/, ""));
        }
      }
    }
    const frSua = rec(frMaps.sua);
    const esSua = rec(esMaps.sua);
    for (const [k, v] of Object.entries(frSua)) {
      const e = esSua[k];
      if (typeof v === "string" && typeof e === "string") {
        this.places.set(foldKey(v), e);
      }
    }
    const frMon = readLang(langRoot, "fr", "monsters");
    const esMon = readLang(langRoot, "es", "monsters");
    for (const fam of ["MR", "MSR"]) {
      const es = rec(esMon[fam]);
      for (const [k, v] of Object.entries(rec(frMon[fam]))) {
        const f = nameOf(v);
        const e = nameOf(es[k]);
        if (f === undefined || e === undefined) continue;
        this.races.set(foldKey(f), e);
        this.races.set(foldKey(f.replace(/^Monstres? /i, "")), e);
      }
    }
  }

  static fromPaths(paths: PipelinePaths): BestiaryLocalizer {
    const langRoot = path.join(paths.out, "lang");
    return new BestiaryLocalizer(
      langRoot,
      makeTranslator(BESTIARY_TABLE, langRoot),
    );
  }

  monster(id: number, fr: string): string {
    return nameOf(this.monsters[String(id)]) ?? this.tr.t("monsters", fr);
  }

  item(id: number, fr: string): string {
    return nameOf(this.items[String(id)]) ?? this.tr.t("items", fr);
  }

  family(fr: string): string {
    if (fr.trim() === "") return fr;
    const exact = this.tr.table.families?.[fr.trim()];
    if (exact !== undefined) return this.tr.t("families", fr);
    return this.races.get(foldKey(fr)) ?? this.tr.t("families", fr);
  }

  /** Un lugar (área, subárea o zona); una zona «X - Salle N» se traduce por partes. */
  place(fr: string): string {
    const core = fr.trim();
    if (core === "") return fr;
    const exact = this.tr.table.places?.[core];
    if (exact !== undefined) return this.tr.t("places", core);
    const key = foldKey(core);
    const known =
      this.places.get(key) ?? this.places.get(key.replace(/^(le|la|les) /, ""));
    if (known !== undefined) return known;
    // «Osavane, Village Rhoarim, Autel de la Déchireuse»: región, subzona y lugar, por partes.
    if (core.includes(", ")) {
      return core
        .split(", ")
        .map((p) => this.place(p))
        .join(", ");
    }
    const room = / - (Salle \d+|.+)$/.exec(core);
    if (room) {
      const head = core.slice(0, room.index);
      return `${this.place(head)} - ${this.tr.t("rooms", room[1] as string)}`;
    }
    return this.tr.t("places", core);
  }

  /** Lista «a | b | c» de lugares. */
  placeList(list: string): string {
    return list
      .split(" | ")
      .map((p) => this.place(p))
      .join(" | ");
  }
}
