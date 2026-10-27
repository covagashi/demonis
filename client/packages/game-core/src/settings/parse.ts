/**
 * `parseSettings` (sprint 30, T3): valida y completa el blob de la clave `settings` del almacén.
 * Nunca lanza. Sin `version` se trata como v1; las claves desconocidas se descartan sin error;
 * un valor de tipo erróneo o fuera de rango vuelve a su defecto y deja un error. Antes de validar
 * migra las claves de los sprints 16 (`chat.showTime`) y 18 (`fight.*`).
 */

import { DEFAULT_HEROES_CONTROLS, type HeroesControls } from "../heroes/index";
import {
  type Binding,
  DEFAULT_SHORTCUTS,
  SHORTCUT_ACTIONS,
  type ShortcutBindings,
  type ShortcutPair,
  validateBindings,
} from "../shortcuts/index";
import { DEFAULT_SETTINGS, SCALAR_CHECKS, type SettingsV1 } from "./schema";

export interface SettingsError {
  readonly path: string;
  readonly reason: string;
}

export interface ParsedSettings {
  readonly settings: SettingsV1;
  readonly errors: readonly SettingsError[];
}

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Copia mínima con la migración de las claves de los sprints 16 y 18. Solo rellena huecos. */
function migrate(raw: Obj): Obj {
  const chat = isObj(raw.chat) ? { ...raw.chat } : undefined;
  const combat = isObj(raw.combat) ? { ...raw.combat } : {};
  let touchedCombat = false;
  if (chat !== undefined && chat.timestamps === undefined) {
    if (chat.showTime !== undefined) chat.timestamps = chat.showTime;
  }
  const fight = raw.fight;
  if (isObj(fight)) {
    if (fight.resultMode === "compact" && combat.lightEndFight === undefined) {
      combat.lightEndFight = true;
      touchedCombat = true;
    }
    if (fight.creatures === true && combat.creaturesMode === undefined) {
      combat.creaturesMode = 1;
      touchedCombat = true;
    }
    if (
      fight.advancedLos !== undefined &&
      combat.highlightTargets === undefined
    ) {
      combat.highlightTargets = fight.advancedLos;
      touchedCombat = true;
    }
    if (fight.selfCastKey !== undefined && combat.selfCastKey === undefined) {
      combat.selfCastKey = fight.selfCastKey;
      touchedCombat = true;
    }
  }
  const out: Obj = { ...raw };
  if (chat !== undefined) out.chat = chat;
  if (touchedCombat || isObj(raw.combat)) out.combat = combat;
  return out;
}

function parseBinding(v: unknown): Binding | null | undefined {
  if (v === null) return null;
  if (!isObj(v)) return undefined;
  if (typeof v.key !== "string" || v.key === "") return undefined;
  if (
    typeof v.ctrl !== "boolean" ||
    typeof v.shift !== "boolean" ||
    typeof v.alt !== "boolean"
  ) {
    return undefined;
  }
  return { key: v.key, ctrl: v.ctrl, shift: v.shift, alt: v.alt };
}

function parseShortcuts(
  raw: unknown,
  heroes: HeroesControls,
  errors: SettingsError[],
): ShortcutBindings {
  if (raw !== undefined && !isObj(raw)) {
    errors.push({ path: "shortcuts", reason: "expected object" });
  }
  const source = isObj(raw) ? raw : {};
  const out: Record<string, ShortcutPair> = {};
  for (const action of SHORTCUT_ACTIONS) {
    const entry = source[action.id];
    const defaults = DEFAULT_SHORTCUTS[action.id] ?? action.defaults;
    if (entry === undefined) {
      out[action.id] = defaults;
      continue;
    }
    const main = isObj(entry) ? parseBinding(entry.main) : undefined;
    const alt = isObj(entry) ? parseBinding(entry.alt) : undefined;
    if (main === undefined || alt === undefined) {
      errors.push({
        path: `shortcuts.${action.id}`,
        reason: "invalid binding",
      });
      out[action.id] = defaults;
      continue;
    }
    out[action.id] = { main, alt };
  }
  for (const id of validateBindings(out, heroes).fixed) {
    errors.push({ path: `shortcuts.${id}`, reason: "fixed action" });
    const action = SHORTCUT_ACTIONS.find((a) => a.id === id);
    if (action !== undefined) out[id] = action.defaults;
  }
  return out;
}

export function parseSettings(
  raw: unknown,
  heroesControls: HeroesControls = DEFAULT_HEROES_CONTROLS,
): ParsedSettings {
  const errors: SettingsError[] = [];
  try {
    if (raw !== undefined && raw !== null && !isObj(raw)) {
      errors.push({ path: "", reason: "expected object" });
    }
    const source = migrate(isObj(raw) ? raw : {});
    if (source.version !== undefined && source.version !== 1) {
      errors.push({ path: "version", reason: "unsupported version" });
    }
    const result: Obj = { version: 1 };
    for (const [section, checks] of Object.entries(SCALAR_CHECKS)) {
      const defaults = DEFAULT_SETTINGS[
        section as keyof typeof SCALAR_CHECKS
      ] as unknown as Obj;
      const given = source[section];
      if (given !== undefined && !isObj(given)) {
        errors.push({ path: section, reason: "expected object" });
      }
      const block = isObj(given) ? given : {};
      const parsed: Obj = {};
      for (const [key, check] of Object.entries(checks)) {
        const value = block[key];
        if (value === undefined) parsed[key] = defaults[key];
        else if (check(value)) parsed[key] = value;
        else {
          parsed[key] = defaults[key];
          errors.push({ path: `${section}.${key}`, reason: "invalid value" });
        }
      }
      result[section] = parsed;
    }
    result.shortcuts = parseShortcuts(source.shortcuts, heroesControls, errors);
    const account = source.rememberedAccount;
    if (typeof account === "string" || account === null) {
      result.rememberedAccount = account;
    } else {
      result.rememberedAccount = null;
      if (account !== undefined) {
        errors.push({ path: "rememberedAccount", reason: "invalid value" });
      }
    }
    return { settings: result as unknown as SettingsV1, errors };
  } catch {
    return {
      settings: DEFAULT_SETTINGS,
      errors: [...errors, { path: "", reason: "unreadable" }],
    };
  }
}
