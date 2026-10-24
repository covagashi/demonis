/**
 * Datos de la ventana Clase secundaria (sprint 28, T6) a partir del lang y del catálogo moderno:
 * clases históricas (1 a 12, `lang.classes.G[id]`: nombre `sn`, especialidad `sd`, presentación `d`,
 * hechizos `s`, los 21 de `DualClassManager.java:150-224`) y modernas (21 a 27, `MODERN_CLASSES` y
 * `spells.json`: especialidad `classes.<id>.role`, 22 hechizos en `classes.<id>.spells`).
 */

import {
  type LangData,
  MODERN_CLASSES,
  modernCatalogOf,
  spellInfo,
} from "@dc/game-core";

export interface ClassView {
  id: number;
  name: string;
  specialty: string;
  description: string;
  modern: boolean;
  /** Ruta bajo `assets-out/demonis/classes/`, sin extensión. */
  slug: string;
}

export interface SpellView {
  id: number;
  name: string;
  description: string;
  rank: number;
  minLevel: number | null;
  /** Icono de la ficha (`SpellIcon` de game-core). */
  icon: ReturnType<typeof spellInfo>["icon"];
}

/** Retratos de `assets-out/demonis/classes/<slug>.webp` de las clases históricas. */
export const HISTORIC_CLASS_SLUGS: Readonly<Record<number, string>> = {
  1: "feca",
  2: "osamodas",
  3: "enutrof",
  4: "sram",
  5: "xelor",
  6: "ecaflip",
  7: "eniripsa",
  8: "iop",
  9: "cra",
  10: "sadida",
  11: "sacrieur",
  12: "pandawa",
};

type Rec = Readonly<Record<string, unknown>>;
const rec = (v: unknown): Rec | null =>
  typeof v === "object" && v !== null ? (v as Rec) : null;
const str = (v: unknown): string => (typeof v === "string" ? v : "");

function langClass(lang: LangData, id: number): Rec | null {
  return rec(rec(rec(lang.classes)?.G)?.[String(id)]);
}

export function buildClassViews(lang: LangData): ClassView[] {
  const catalog = modernCatalogOf(lang);
  const out: ClassView[] = [];
  for (const [key, slug] of Object.entries(HISTORIC_CLASS_SLUGS)) {
    const id = Number(key);
    const entry = langClass(lang, id);
    out.push({
      id,
      name: str(entry?.sn) || slug,
      specialty: str(entry?.sd),
      description: str(entry?.d),
      modern: false,
      slug,
    });
  }
  for (const modern of MODERN_CLASSES) {
    out.push({
      id: modern.id,
      name: modern.name,
      specialty:
        catalog?.classes[String(modern.id)]?.role ?? modern.description,
      description: modern.description,
      modern: true,
      slug: modern.assetKey,
    });
  }
  return out;
}

/** Ids de los hechizos de una clase: 21 históricos del lang o 22 del catálogo moderno. */
export function classSpellIds(lang: LangData, classId: number): number[] {
  const modern = MODERN_CLASSES.some((c) => c.id === classId);
  if (modern) {
    const ids = modernCatalogOf(lang)?.classes[String(classId)]?.spells;
    return ids === undefined ? [] : [...ids];
  }
  const list = langClass(lang, classId)?.s;
  return Array.isArray(list)
    ? list.filter((id): id is number => typeof id === "number")
    : [];
}

export function buildSpellViews(lang: LangData, classId: number): SpellView[] {
  const catalog = modernCatalogOf(lang);
  return classSpellIds(lang, classId).map((id) => {
    const info = spellInfo(id, lang, catalog);
    const level = info.levels[0];
    return {
      id,
      name: info.name,
      description: info.description,
      rank: level?.level ?? 1,
      minLevel: level?.minLevel ?? null,
      icon: info.icon,
    };
  });
}
