/**
 * Validación de atajos (sprint 30, T4): conflictos entre acciones, choques con los atajos de
 * Héroes (`heroes.controls`, formato `Alt+2`), con `Alt+H` (reservado) y con los del navegador
 * (sprint 39, `browser.ts`), y acciones fijas. Sin DOM.
 */

import { HEROES_PANEL_SHORTCUT, type HeroesControls } from "../heroes/index";
import { BROWSER_SHORTCUTS } from "./browser";
import { sameBinding } from "./match";
import {
  type Binding,
  type Context,
  SHORTCUT_ACTIONS,
  type ShortcutBindings,
} from "./registry";

export interface ShortcutConflict {
  /** Acción. */
  readonly a: string;
  /** Otra acción, `heroes.next|previous|last|leader|slot1..8|panel` o un grupo `browser.*`. */
  readonly b: string;
  readonly binding: Binding;
}

export interface ShortcutValidation {
  readonly conflicts: readonly ShortcutConflict[];
  /** Acciones fijas cambiadas o vacías. */
  readonly fixed: readonly string[];
}

const HEROES_KEYS: Readonly<Record<string, string>> = Object.freeze({
  Left: "ArrowLeft",
  Right: "ArrowRight",
  Up: "ArrowUp",
  Down: "ArrowDown",
});

/** `Alt+2`, `Ctrl+Alt+Left`, `Alt+F5`...; `null` si está vacío o no es válido. */
function parseHeroesShortcut(text: string): Binding | null {
  if (text === "") return null;
  const parts = text.split("+");
  const last = parts.pop() as string;
  let key: string;
  if (/^[A-Z]$/.test(last)) key = last;
  else if (/^[0-9]$/.test(last)) key = `Digit${last}`;
  else key = HEROES_KEYS[last] ?? last;
  const mods = new Set(parts);
  return {
    key,
    ctrl: mods.has("Ctrl"),
    shift: mods.has("Shift"),
    alt: mods.has("Alt"),
  };
}

function overlap(a: Context, b: Context): boolean {
  return a === b || a === "all" || b === "all";
}

export function validateBindings(
  shortcuts: ShortcutBindings,
  heroesControls: HeroesControls,
): ShortcutValidation {
  const conflicts: ShortcutConflict[] = [];
  const fixed: string[] = [];

  const reserved: Array<{ name: string; binding: Binding }> = [
    ...BROWSER_SHORTCUTS,
  ];
  const addReserved = (name: string, text: string) => {
    const binding = parseHeroesShortcut(text);
    if (binding !== null) reserved.push({ name, binding });
  };
  addReserved("heroes.panel", HEROES_PANEL_SHORTCUT);
  addReserved("heroes.next", heroesControls.next);
  addReserved("heroes.previous", heroesControls.previous);
  addReserved("heroes.last", heroesControls.last);
  addReserved("heroes.leader", heroesControls.leader);
  heroesControls.slots.forEach((s, i) => {
    addReserved(`heroes.slot${i + 1}`, s);
  });

  const bound = SHORTCUT_ACTIONS.map((action) => {
    const pair = shortcuts[action.id] ?? action.defaults;
    return {
      action,
      bindings: [pair.main, pair.alt].filter((b) => b !== null),
    };
  });

  for (const { action } of bound) {
    const pair = shortcuts[action.id] ?? action.defaults;
    if (
      action.fixed &&
      (!sameBinding(pair.main, action.defaults.main) ||
        !sameBinding(pair.alt, action.defaults.alt))
    ) {
      fixed.push(action.id);
    }
  }

  const seen = new Set<string>();
  const push = (a: string, b: string, binding: Binding) => {
    const id = `${a}|${b}|${binding.key}|${binding.ctrl}|${binding.shift}|${binding.alt}`;
    if (seen.has(id)) return;
    seen.add(id);
    conflicts.push({ a, b, binding });
  };

  for (let i = 0; i < bound.length; i++) {
    const x = bound[i];
    if (x === undefined) continue;
    for (const binding of x.bindings) {
      for (const r of reserved) {
        if (sameBinding(binding, r.binding)) push(x.action.id, r.name, binding);
      }
      for (let j = i + 1; j < bound.length; j++) {
        const y = bound[j];
        if (y === undefined || !overlap(x.action.context, y.action.context)) {
          continue;
        }
        if (y.bindings.some((o) => sameBinding(binding, o))) {
          push(x.action.id, y.action.id, binding);
        }
      }
    }
  }
  return { conflicts, fixed };
}
