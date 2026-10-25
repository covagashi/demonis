/**
 * Reglas puras de la ventana Gladiatrool (sprint 29 T10): huecos, fusiones, reventa y textos de
 * los tónicos. Fuente: `feature/gladiatrool/GladiaEngine.java:22, 112-155` y `GladiaState.java:64`
 * (relativas a `02-game/src/`).
 */

import type { GladiatroolSelection } from "@dc/game-core";
import type { ReactNode } from "react";

import { formatNumber, toRoman } from "../../format";
import { t } from "../../i18n";

export type GladiaView = NonNullable<GladiatroolSelection["view"]>;
export type GladiaRun = NonNullable<GladiatroolSelection["run"]>;
export type GladiaOffer = GladiaRun["shop"][number];
export type GladiaTonic = GladiaOffer["tonic"];
export type GladiaQuest = GladiaView["quests"][number];
export type GladiaKind = GladiaTonic["kind"];

/** Hueco del pasivo en `YGA` (`GladiaEngine.java:22`). */
export const PASSIVE_SLOT = -1;
/** Huecos de tónico 0..3. */
export const TONIC_SLOTS = [0, 1, 2, 3] as const;
/** Salas de una partida (`run.room` / 10). */
export const GLADIA_ROOMS = 10;

/** Resoluciones que pone el host (lang y catálogos); todas tienen un valor por defecto. */
export interface GladiatroolResolvers {
  /** Nombre de la clase 1..12 (`lang.classes.G[id].sn`). */
  className: (classId: number) => string;
  /** Nombre del hechizo (`spellInfo`, que ya resuelve los 30000+). */
  spellName: (spellId: number) => string;
  /** Icono del hechizo, o `null`. */
  spellIcon: (spellId: number) => ReactNode;
  /** Texto de un efecto de característica (`lang.effects.E[id].d` con `#1` = valor). */
  statEffect: (effectId: number, value: number) => string | null;
  /** Nombre de un monstruo (lang o `gladiatrool/enemies.json`). */
  monsterName: (monsterId: number) => string | null;
  /** Nombre del objeto en el lang (o `null` para usar el del servidor). */
  itemName: (templateId: number) => string | null;
  /** URL del icono del objeto, o `null`. */
  itemIcon: (templateId: number) => string | null;
}

export const DEFAULT_RESOLVERS: GladiatroolResolvers = {
  className: (id) => t("panels.gladiatrool.classFallback", { id }),
  spellName: (id) => t("panels.gladiatrool.spellFallback", { id }),
  spellIcon: () => null,
  statEffect: () => null,
  monsterName: () => null,
  itemName: () => null,
  itemIcon: () => null,
};

/** `TENACITAS` -> `Tenacitas`. */
export function familyLabel(family: string): string {
  const lower = family.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function tonicName(tonic: GladiaTonic): string {
  const family = familyLabel(tonic.family);
  return tonic.kind === "PASSIVE"
    ? t("panels.gladiatrool.tonic.passiveName", { family })
    : t("panels.gladiatrool.tonic.name", { family });
}

/** «Simple · Nivel I». */
export function tonicGrade(tonic: GladiaTonic): string {
  return t("panels.gladiatrool.tonic.grade", {
    grade: t(`panels.gladiatrool.grade.${tonic.grade}`),
    tier: toRoman(Math.max(1, tonic.tier)),
  });
}

/** Atributo de los disparadores 2165/2166 (`GladiaEngine.java:72-74`). */
const TRIGGER_ATTRIBUTES: Readonly<Record<number, string>> = {
  10: "strength",
  13: "chance",
  14: "agility",
  15: "intelligence",
};

function triggerText(trigger: Record<string, unknown>): string | null {
  const num = (k: string): number =>
    typeof trigger[k] === "number" ? (trigger[k] as number) : 0;
  const effect = num("effect");
  const value = num("value");
  const threshold = num("threshold");
  const counter = num("counter");
  const attribute = TRIGGER_ATTRIBUTES[num("attribute")];
  switch (effect) {
    case 2161:
      return t("panels.gladiatrool.trigger.2161", { value });
    case 2163:
    case 2164:
      return t(`panels.gladiatrool.trigger.${effect}`, {
        value,
        threshold,
        counter,
      });
    case 2165:
    case 2166:
      if (attribute === undefined) return null;
      return t(`panels.gladiatrool.trigger.${effect}`, {
        value,
        attribute: t(`panels.gladiatrool.attribute.${attribute}`),
      });
    default:
      return null;
  }
}

/** Líneas de efectos del tónico: características, disparadores, hechizo o pasivo. */
export function tonicEffects(
  tonic: GladiaTonic,
  resolve: GladiatroolResolvers,
): string[] {
  const lines: string[] = [];
  if (tonic.kind === "SPELL") {
    const spell = resolve.spellName(tonic.spell);
    lines.push(
      tonic.family === "MUTATIO"
        ? t("panels.gladiatrool.tonic.mutatio", { spell })
        : t("panels.gladiatrool.tonic.evolutio", { spell }),
    );
    return lines;
  }
  if (tonic.kind === "PASSIVE") {
    lines.push(
      t("panels.gladiatrool.tonic.passive", {
        family: familyLabel(tonic.family),
      }),
    );
  }
  for (const [key, value] of Object.entries(tonic.stats)) {
    const text = resolve.statEffect(Number(key), value);
    lines.push(
      text ??
        t("panels.gladiatrool.tonic.statFallback", {
          id: key,
          value: formatNumber(value),
        }),
    );
  }
  for (const trigger of tonic.triggers) {
    const text = triggerText(trigger);
    if (text !== null) lines.push(text);
  }
  return lines;
}

/** `GladiaState.Tonic.same`: misma familia, grado y nivel, los dos de características. */
export function sameTonic(
  a: GladiaTonic | null,
  b: GladiaTonic | null,
): boolean {
  return (
    a !== null &&
    b !== null &&
    a.kind === "STAT" &&
    b.kind === "STAT" &&
    a.family === b.family &&
    a.grade === b.grade &&
    a.tier === b.tier
  );
}

/**
 * Hueco para `buy` (`GladiaEngine.buy`): un tónico de características va al primer hueco libre
 * (si hay uno idéntico de nivel I o II, el servidor lo fusiona solo y se manda ese hueco); uno de
 * hechizo no ocupa hueco (0); el pasivo va a -1 si está libre. `null`: hay que sustituir.
 */
export function buySlot(run: GladiaRun, tonic: GladiaTonic): number | null {
  if (tonic.kind === "SPELL") return 0;
  if (tonic.kind === "PASSIVE")
    return run.passive === null ? PASSIVE_SLOT : null;
  const match = TONIC_SLOTS.find(
    (i) => tonic.tier < 3 && sameTonic(run.slots[i] ?? null, tonic),
  );
  if (match !== undefined) return match;
  const free = TONIC_SLOTS.find((i) => (run.slots[i] ?? null) === null);
  return free ?? null;
}

/** Huecos con los que se puede fusionar `slot` (`GladiaEngine.merge`). */
export function mergeCandidates(run: GladiaRun, slot: number): number[] {
  const a = run.slots[slot] ?? null;
  if (a === null || a.tier >= 3) return [];
  return TONIC_SLOTS.filter(
    (j) => j !== slot && sameTonic(a, run.slots[j] ?? null),
  );
}

/** Precio de reventa de `actions.resale` (`[0]` el pasivo, `[1..4]` los huecos 0..3). */
export function resaleOf(view: GladiaView, slot: number): number | null {
  const value = view.actions.resale[slot + 1];
  return typeof value === "number" ? value : null;
}

export function tonicAt(run: GladiaRun, slot: number): GladiaTonic | null {
  return slot === PASSIVE_SLOT ? run.passive : (run.slots[slot] ?? null);
}

export function slotLabel(slot: number): string {
  return slot === PASSIVE_SLOT
    ? t("panels.gladiatrool.slot.passive")
    : t("panels.gladiatrool.slot.n", { n: slot + 1 });
}
