import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  type Binding,
  DEFAULT_SHORTCUTS,
  SHORTCUT_ACTIONS,
} from "../../src/index";

interface SskEntry {
  c?: number;
  k?: number;
  c2?: number;
  k2?: number;
  o: boolean;
}

const SSK_FILE = resolve(
  import.meta.dirname,
  "../../../../assets-out/lang/es/shortcuts.json",
);
// `assets-out/` no está versionado: sin él (CI, clon nuevo) se salta la comparación con el lang.
const HAS_LANG = existsSync(SSK_FILE);
const LANG = (
  HAS_LANG ? JSON.parse(readFileSync(SSK_FILE, "utf8")) : { SSK: {} }
) as { SSK: Record<string, SskEntry> };

/** KeyCode de Flash a tecla canónica. */
function fromFlash(k: number): string {
  if (k >= 65 && k <= 90) return String.fromCharCode(k);
  if (k >= 48 && k <= 57) return `Digit${String.fromCharCode(k)}`;
  if (k >= 112 && k <= 123) return `F${k - 111}`;
  const table: Record<number, string> = {
    13: "Enter",
    27: "Escape",
    32: "Space",
    37: "ArrowLeft",
    38: "ArrowUp",
    39: "ArrowRight",
    40: "ArrowDown",
    33: "PageUp",
    34: "PageDown",
    46: "Delete",
    8: "Backspace",
    107: "NumpadAdd",
    109: "NumpadSubtract",
    192: "Backquote",
    226: "IntlBackslash",
  };
  const v = table[k];
  if (v === undefined) throw new Error(`keyCode sin tabla: ${k}`);
  return v;
}

function flashBinding(c: number | undefined, k: number): Binding {
  return {
    key: fromFlash(k),
    ctrl: c === 1,
    shift: c === 2,
    alt: false,
  };
}

describe.skipIf(!HAS_LANG)("registry", () => {
  it("registry defaults match lang SSK layout 3", () => {
    let compared = 0;
    for (const action of SHORTCUT_ACTIONS) {
      if (action.flashId === undefined) continue;
      const entry = LANG.SSK[`3|${action.flashId}`];
      expect(entry, action.id).toBeDefined();
      if (entry === undefined) continue;
      if (action.id === "mergeRune") {
        // Ampliado (revisión final): el lang no trae tecla, se conserva el `Enter` del sprint 26.
        expect(entry.k).toBeUndefined();
        expect(action.defaults.main).toEqual({
          key: "Enter",
          ctrl: false,
          shift: false,
          alt: false,
        });
      } else if (action.id.startsWith("movableSlot")) {
        // Sprint 51 (H31): sin tecla por defecto. Las `Mayús+1..9` del lang chocan con los
        // conmutadores de interfaz (`toggleTurnIllustration`, `toggleTransparency`...).
        expect(action.defaults.main, action.id).toBeNull();
      } else if (entry.k === undefined) {
        // Sin tecla en el lang (SHOW_CELL): sin atajo por defecto.
        expect(action.defaults.main, action.id).toBeNull();
      } else {
        expect(action.defaults.main, action.id).toEqual(
          flashBinding(entry.c, entry.k),
        );
      }
      if (action.id === "passTurn" || action.id === "autocomplete") {
        // Alternativos ampliados que el lang no trae: `Space` (decisión del orquestador) y `Tab`
        // del autocompletado (sprint 51, H33).
        expect(entry.k2).toBeUndefined();
      } else if (entry.k2 === undefined) {
        expect(action.defaults.alt, `${action.id} alt`).toBeNull();
      } else {
        expect(action.defaults.alt, `${action.id} alt`).toEqual(
          flashBinding(entry.c2, entry.k2),
        );
      }
      compared++;
    }
    expect(compared).toBeGreaterThan(40);
  });

  it("derives whileTyping from the lang (!o) except where the sprint fixes it", () => {
    // El sprint fija «sí» en estas aunque el lang diga `o: true`.
    const sprintOverrides = new Set([
      "toggleFightInfos",
      "codeNext",
      "codePrevious",
      "codeClear",
    ]);
    for (const action of SHORTCUT_ACTIONS) {
      if (action.flashId === undefined || sprintOverrides.has(action.id)) {
        continue;
      }
      const entry = LANG.SSK[`3|${action.flashId}`];
      if (entry === undefined) continue;
      expect(action.whileTyping, action.id).toBe(!entry.o);
    }
  });

  it("has unique ids, the decided extra actions and frozen data", () => {
    const ids = SHORTCUT_ACTIONS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Object.keys(DEFAULT_SHORTCUTS).sort()).toEqual([...ids].sort());
    const get = (id: string) => SHORTCUT_ACTIONS.find((a) => a.id === id);
    expect(get("openOptions")?.defaults.main?.key).toBe("O");
    expect(get("openOptions")?.defaults.main?.ctrl).toBe(false);
    expect(get("openJobs")?.defaults.main?.key).toBe("J");
    expect(get("replyLastWhisper")?.defaults.main?.key).toBe("R");
    expect(get("passTurn")?.defaults.alt?.key).toBe("Space");
    expect(get("quickSlot20")?.defaults.main).toEqual({
      key: "Digit0",
      ctrl: true,
      shift: false,
      alt: false,
    });
    expect(Object.isFrozen(SHORTCUT_ACTIONS)).toBe(true);
    expect(
      ["escape", "acceptDialog", "chatSend"].every((i) => get(i)?.fixed),
    ).toBe(true);
    expect(get("monsterTooltips")?.hold).toBe(true);
    expect(get("hideSprites")?.hold).toBe(true);
  });

  it("toggleTactic is a fight action without a default key", () => {
    const action = SHORTCUT_ACTIONS.find((a) => a.id === "toggleTactic");
    expect(action).toBeDefined();
    expect(action?.defaults.main).toBeNull();
    expect(action?.defaults.alt).toBeNull();
    expect(action?.fightOnly).toBe(true);
  });
});
