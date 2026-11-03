/**
 * Reglas locales de equipamiento (sprint 21 T3). Solo evitan enviar algo imposible; decide el
 * servidor (`game/GameClient.java:8772`, `movementObject`, y `Player.java` al equipar).
 *
 * Datos de `lang.items.I`: `u[plantilla] = { t: tipo, l: nivel, n: nombre }`,
 * `t[tipo] = { t: supertipo }` y `ss[supertipo] = [posiciones permitidas]` (por ejemplo
 * `ss["3"] = [2, 4]`: los anillos; `ss["9"] = []`: no equipable).
 */

import type { LangData } from "../lang/types";

function rec(v: unknown): Record<string, unknown> | undefined {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : undefined;
}

function itemsData(lang: LangData): Record<string, unknown> | undefined {
  return rec(rec(lang.items)?.I);
}

/** Plantilla `I.u[id]` o `undefined` si el lang no la trae. */
export function itemTemplateOf(
  lang: LangData,
  templateId: number,
): Record<string, unknown> | undefined {
  return rec(rec(itemsData(lang)?.u)?.[String(templateId)]);
}

/** Tipo de la plantilla (`I.u[id].t`), o `null`. */
export function itemTypeOf(lang: LangData, templateId: number): number | null {
  const t = itemTemplateOf(lang, templateId)?.t;
  return typeof t === "number" ? t : null;
}

/** Supertipo (categoría de la mochila): `I.t[tipo].t`, o `null`. */
export function itemSuperTypeOf(
  lang: LangData,
  templateId: number,
): number | null {
  const type = itemTypeOf(lang, templateId);
  if (type === null) return null;
  const st = rec(rec(itemsData(lang)?.t)?.[String(type)])?.t;
  return typeof st === "number" ? st : null;
}

/** Nivel mínimo de la plantilla (`I.u[id].l`), o `null`. */
export function itemLevelOf(lang: LangData, templateId: number): number | null {
  const l = itemTemplateOf(lang, templateId)?.l;
  if (typeof l === "number") return l;
  return typeof l === "string" && l !== "" && Number.isFinite(Number(l))
    ? Number(l)
    : null;
}

/**
 * Posiciones donde puede ir la plantilla (`I.ss[supertipo]`). `null` si el lang no lo sabe;
 * lista vacía si no es equipable.
 */
export function allowedPositionsOf(
  lang: LangData,
  templateId: number,
): readonly number[] | null {
  const st = itemSuperTypeOf(lang, templateId);
  if (st === null) return null;
  const list = rec(itemsData(lang)?.ss)?.[String(st)];
  if (!Array.isArray(list)) return null;
  return list.filter((p): p is number => typeof p === "number");
}

export type EquipCheck = { ok: true } | { ok: false; reason: "slot" | "level" };

/**
 * Comprueba la posición destino (`-1` = mochila, siempre válida) y el nivel del personaje. Sin
 * datos en el lang no bloquea: decide el servidor.
 */
export function checkEquip(
  lang: LangData,
  templateId: number,
  position: number,
  characterLevel: number,
): EquipCheck {
  if (position === -1) return { ok: true };
  const allowed = allowedPositionsOf(lang, templateId);
  if (allowed !== null && !allowed.includes(position)) {
    return { ok: false, reason: "slot" };
  }
  const level = itemLevelOf(lang, templateId);
  if (level !== null && level > characterLevel) {
    return { ok: false, reason: "level" };
  }
  return { ok: true };
}
