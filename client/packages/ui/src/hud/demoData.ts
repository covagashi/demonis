/**
 * Datos fijos del HUD para historias de Ladle y tests (sprint 16, T4): un estado de sesión real
 * (`createInitialState`) con el personaje «Aldebrand» de la maqueta v8, de modo que los
 * componentes se prueban con los selectores de `@dc/game-core` y no con valores sueltos.
 */

import type { LangData, QuickBarContent, SessionState } from "@dc/game-core";
import {
  createFightState,
  createInitialState,
  EMPTY_STATS_SHEET,
} from "@dc/game-core";

import type { QuickBarItemInfo, QuickBarSpellInfo } from "./QuickBar";

/** Mapas de Astrub: rejilla de 7 por 5 alrededor de (4, -19), con dos huecos que no existen. */
let mapId = 0;

function buildMaps(): LangData {
  const m: Record<string, { x: number; y: number; sa: number }> = {};
  let id = 7411;
  for (let y = -21; y <= -17; y++) {
    for (let x = 1; x <= 7; x++) {
      if ((x === 1 && y === -21) || (x === 7 && y === -17)) continue;
      if (x === 4 && y === -19) mapId = id;
      m[String(id++)] = { x, y, sa: 95 };
    }
  }
  return {
    maps: {
      MA: {
        m,
        sa: { "95": { a: 18, n: "Ciudad de Astrub" } },
        a: { "18": { n: "Astrub", sua: 0 } },
      },
    },
    classes: { G: { "3": { sn: "Yopuka" } } },
  } as unknown as LangData;
}

export const DEMO_LANG: LangData = buildMaps();

const DEMO_MAP_ID = mapId;

export interface DemoStateOptions {
  hp?: number;
  /** `true` crea el estado «barra vacía»: sin hechizos ni objetos en los accesos rápidos. */
  emptyBar?: boolean;
  /** `true` pone al personaje en pelea con los PA y PM de `GTM`. */
  fighting?: boolean;
}

/** Estado de sesión con el personaje de la maqueta; sin `character` si `noCharacter`. */
export function demoState(
  options: DemoStateOptions & { noCharacter?: boolean } = {},
): SessionState {
  const base = createInitialState("demo");
  if (options.noCharacter === true) return base;
  const spells = new Map<number, { id: number; level: number }>();
  const spellBar = new Map<number, number>();
  const itemBar = new Map<
    number,
    Exclude<QuickBarContent, { kind: "spell" }>
  >();
  if (options.emptyBar !== true) {
    const bar = [141, 142, 146, 145, 150, 143, 147, 152, 153];
    bar.forEach((id, i) => {
      spells.set(id, { id, level: [5, 5, 6, 3, 3, 4, 5, 5, 4][i] ?? 1 });
      spellBar.set(i + 1, id);
    });
    spells.set(148, { id: 148, level: 2 });
    spellBar.set(11, 148);
    spells.set(154, { id: 154, level: 1 });
    spellBar.set(12, 154);
    itemBar.set(1, { kind: "item", templateId: 468, effects: "" });
    itemBar.set(2, { kind: "quickSet", index: 1 });
  }
  const fight = options.fighting === true;
  return {
    ...base,
    phase: "world",
    character: {
      id: 1,
      name: "Aldebrand",
      level: 87,
      classId: 3,
      sex: 0,
      gfx: 30,
      colors: [-1, -1, -1],
      itemsWire: [],
      restrictions: 0,
    },
    map: { id: DEMO_MAP_ID } as unknown as SessionState["map"],
    fight: fight
      ? {
          ...createFightState("demo:7411:1"),
          phase: "active",
          fighters: new Map([
            [
              1,
              {
                id: 1,
                team: 0,
                cell: 0,
                dir: 1,
                hp: options.hp ?? 890,
                hpMax: 1071,
                ap: 9,
                mp: 4,
                dead: false,
                hidden: false,
                ready: true,
                states: new Set<number>(),
                summonedBy: null,
                carriedBy: null,
                kind: "player",
              },
            ],
          ]),
        }
      : null,
    stats: {
      xp: { current: 5_200_000, min: 4_000_000, max: 5_900_000 },
      hp: { current: options.hp ?? 1049, max: 1071 },
      energy: { current: 7466, max: 10_000 },
      ap: 9,
      mp: 4,
      range: 0,
      regen: null,
      ...EMPTY_STATS_SHEET,
    },
    inventory: {
      ...base.inventory,
      kamas: 84_436,
      pods: { used: 2329, max: 3671 },
      shortcuts: itemBar,
    },
    spells: {
      byId: spells,
      shortcuts: spellBar,
      boosts: new Map(),
      upgradeErrors: 0,
      forgetOpen: false,
    },
  };
}

const SPELL_NAMES: Readonly<Record<number, string>> = {
  141: "Presión",
  142: "Salto",
  143: "Intimidación",
  145: "Espada Divina",
  146: "Espada del Destino",
  147: "Guía de Valentía",
  148: "Amplificación",
  150: "Corte",
  152: "Espada del Juicio",
  153: "Potencia",
  154: "Espada Destructora",
};

/** Coste en PA de los hechizos de demostración (sprint 54, T3). */
const SPELL_AP: Readonly<Record<number, number>> = {
  141: 3,
  142: 4,
  143: 2,
  145: 3,
  146: 4,
  147: 2,
  148: 2,
  150: 3,
  152: 5,
  153: 3,
  154: 4,
};

const SPELL_COLORS: Readonly<Record<number, string>> = {
  141: "6d3a1a",
  142: "aa871a",
  143: "6a6549",
  145: "5c7d2d",
  146: "b0292a",
  147: "aa871a",
  148: "aa871a",
  150: "b0292a",
  152: "5b5288",
  153: "aa871a",
  154: "b0292a",
};

/** Icono de relleno (cuadrado redondeado de color) para las capturas, sin depender de assets. */
function swatch(color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 34"><rect width="34" height="34" rx="6" fill="#${color}"/><path d="M17 6l3 8h8l-6.5 5 2.5 8-7-5-7 5 2.5-8L6 14h8z" fill="#fff" fill-opacity=".7"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** `withIcons: false` simula el error de assets (se ven las iniciales). */
export function demoSpellInfo(
  withIcons = true,
): (spellId: number) => QuickBarSpellInfo | undefined {
  return (spellId) => {
    const name = SPELL_NAMES[spellId];
    if (name === undefined) return undefined;
    const ap = SPELL_AP[spellId] ?? 3;
    return withIcons
      ? { name, icon: swatch(SPELL_COLORS[spellId] ?? "888888"), ap }
      : { name, icon: null, ap };
  };
}

export function demoItemInfo(
  withIcons = true,
): (templateId: number) => QuickBarItemInfo | undefined {
  return (templateId) =>
    templateId === 468
      ? {
          name: "Pan de Amakna",
          icon: withIcons ? swatch("c68a3c") : null,
          quantity: 12,
        }
      : undefined;
}
