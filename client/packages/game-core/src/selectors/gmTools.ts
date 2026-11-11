/**
 * Listas de las herramientas de MJ (sprint 52, H30): objetos para invocar (`ItemSummoner.as`,
 * `lang.items.I.u`), monstruos y apariencias (`MonsterAndLookSelector.as`, `lang.monsters.M`). La
 * búsqueda no distingue mayúsculas ni tildes y acepta el id. Puro y sin DOM.
 */

import type { LangData } from "../lang/types";

export interface GmItemRow {
  id: number;
  name: string;
  /** Tipo (`I.u[id].t`) y su nombre (`I.t[t].n`). */
  type: number;
  typeName: string;
  level: number;
}

export interface GmMonsterRow {
  id: number;
  name: string;
  /** Sprite del monstruo (`M[id].g`): la apariencia del selector. */
  gfx: number;
  /** Grados que tiene en el lang (`g1`..`g5`) con su nivel. */
  grades: readonly { grade: number; level: number }[];
}

type Rec = Readonly<Record<string, unknown>>;
const rec = (v: unknown): Rec | null =>
  typeof v === "object" && v !== null ? (v as Rec) : null;
const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

/** Minúsculas y sin tildes, para comparar. */
export function foldText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

function matches(query: string, id: number, name: string): boolean {
  const q = foldText(query.trim());
  if (q === "") return true;
  if (/^\d+$/u.test(q)) return String(id) === q || foldText(name).includes(q);
  return foldText(name).includes(q);
}

const itemCache = new WeakMap<LangData, readonly GmItemRow[]>();

function allItems(lang: LangData): readonly GmItemRow[] {
  const hit = itemCache.get(lang);
  if (hit !== undefined) return hit;
  const items = rec(rec(lang.items)?.I);
  const types = rec(items?.t);
  const rows: GmItemRow[] = [];
  for (const [key, raw] of Object.entries(rec(items?.u) ?? {})) {
    const u = rec(raw);
    const id = Number(key);
    const name = typeof u?.n === "string" ? u.n : "";
    if (!Number.isInteger(id) || name === "") continue;
    const type = num(u?.t) ?? 0;
    const typeName = rec(types?.[String(type)])?.n;
    rows.push({
      id,
      name,
      type,
      typeName: typeof typeName === "string" ? typeName : "",
      level: num(u?.l) ?? 0,
    });
  }
  rows.sort((a, b) => a.name.localeCompare(b.name, "es") || a.id - b.id);
  itemCache.set(lang, rows);
  return rows;
}

/** Objetos cuyo nombre contiene `query` (o con ese id), como mucho `limit`. */
export function selectGmItems(
  lang: LangData,
  query: string,
  limit = 80,
): readonly GmItemRow[] {
  const out: GmItemRow[] = [];
  for (const row of allItems(lang)) {
    if (!matches(query, row.id, row.name)) continue;
    out.push(row);
    if (out.length >= limit) break;
  }
  return out;
}

const monsterCache = new WeakMap<LangData, readonly GmMonsterRow[]>();

function allMonsters(lang: LangData): readonly GmMonsterRow[] {
  const hit = monsterCache.get(lang);
  if (hit !== undefined) return hit;
  const rows: GmMonsterRow[] = [];
  for (const [key, raw] of Object.entries(rec(rec(lang.monsters)?.M) ?? {})) {
    const m = rec(raw);
    const id = Number(key);
    const name = typeof m?.n === "string" ? m.n : "";
    const gfx = num(m?.g);
    if (!Number.isInteger(id) || name === "" || gfx === null) continue;
    const grades: { grade: number; level: number }[] = [];
    for (let g = 1; g <= 5; g++) {
      const level = num(rec(m?.[`g${g}`])?.l);
      if (level !== null) grades.push({ grade: g, level });
    }
    rows.push({ id, name, gfx, grades });
  }
  rows.sort((a, b) => a.name.localeCompare(b.name, "es") || a.id - b.id);
  monsterCache.set(lang, rows);
  return rows;
}

/** Monstruos cuyo nombre contiene `query` (o con ese id), como mucho `limit`. */
export function selectGmMonsters(
  lang: LangData,
  query: string,
  limit = 80,
): readonly GmMonsterRow[] {
  const out: GmMonsterRow[] = [];
  for (const row of allMonsters(lang)) {
    if (!matches(query, row.id, row.name)) continue;
    out.push(row);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Comandos que mandan las herramientas (`BA<comando>`, `command/CommandAdmin.kt`): `ITEM <id> <n>`
 * (`:2123`; el Flash manda `getitem`, que este servidor no conoce), `SPAWN <id>,<grado>,<grado>`
 * (`:2504`) y `MORPH <gfx>` (`:1325`).
 */
export const gmCommands = {
  item: (id: number, quantity: number): string => `ITEM ${id} ${quantity}`,
  spawn: (id: number, grade: number): string => `SPAWN ${id},${grade},${grade}`,
  morph: (gfx: number): string => `MORPH ${gfx}`,
} as const;
