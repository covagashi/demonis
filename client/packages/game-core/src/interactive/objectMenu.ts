/**
 * Menú de objetos interactivos y celdas de salida (sprint 14 T4).
 * Fuentes: `DofusBattlefield.as:2368-2611`, `dofus/datacenter/Skill.as:107-190`,
 * `GameManager.as:153-172`, `LocalPlayer.as:727-730`, `KeyManager.as:581-595`.
 */

import type { LangData } from "../lang/types";
import { NOVICE_LEVEL, RESTRICTION_NO_INTERACTIVE } from "../rules/constants";
import { selectMapGrid } from "../state/selectors";
import type { SessionState } from "../state/types";
import { type SkillFlags, skillState } from "./skillState";

export interface ObjectMenuEntry {
  skillId: number;
  label: string;
  enabled: boolean;
  reasonKey?: "skill.disabled" | "skill.disabled.job";
}

export type ObjectMenu =
  | { kind: "menu"; title: string; entries: ObjectMenuEntry[] }
  | { kind: "direct"; skillId: number }
  | { kind: "cell" }
  | { kind: "later"; sprint: 24 };

/** Tipos de `io.t` con menú de habilidades. */
const MENU_TYPES: ReadonlySet<number> = new Set([
  1, 2, 3, 4, 7, 10, 12, 14, 15,
]);
/** Puerta de casa, cofre y cercado: sprint 24. */
const LATER_TYPES: ReadonlySet<number> = new Set([5, 6, 13]);
const RESOURCE_TYPE = 1;
const SAVE_POSITION_SKILL = 44;

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | null {
  return typeof value === "object" && value !== null ? (value as Rec) : null;
}

function dig(root: unknown, ...path: (string | number)[]): unknown {
  let cur: unknown = root;
  for (const key of path) {
    const r = rec(cur);
    if (r === null) return null;
    cur = r[String(key)];
  }
  return cur ?? null;
}

function int(value: unknown): number | null {
  if (typeof value === "number") return Number.isInteger(value) ? value : null;
  if (typeof value === "string" && /^-?\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  return null;
}

/**
 * Skills de oficio de la herramienta equipada (`J`). Vacío hasta el sprint 24, que trae el
 * inventario con la herramienta y los oficios (`docs/backlog.md`, sprint 14 T4).
 */
export function selectCurrentJobSkills(
  _state: SessionState,
): ReadonlySet<number> {
  return new Set<number>();
}

/**
 * Qué hace un clic en `cell`: menú de habilidades, skill directa (atajo con `Mayús` o clic
 * derecho), clic en celda, o diferido al sprint 24 (puertas, cofres y cercados).
 */
export function selectObjectMenu(
  state: SessionState,
  lang: LangData,
  cell: number,
  mods: { shift: boolean; rightClick: boolean },
): ObjectMenu {
  const grid = selectMapGrid(state);
  const character = state.character;
  if (grid === null || character === null || state.fight !== null) {
    return { kind: "cell" };
  }
  if ((character.restrictions & RESTRICTION_NO_INTERACTIVE) !== 0) {
    return { kind: "cell" };
  }
  const gfx = grid.cells[cell]?.layerObject2Num;
  if (gfx === undefined) return { kind: "cell" };
  const ioId = int(dig(lang, "interactiveobjects", "IO", "g", gfx));
  if (ioId === null) return { kind: "cell" };
  const io = dig(lang, "interactiveobjects", "IO", "d", ioId);
  const type = int(dig(io, "t"));
  const skills = dig(io, "sk");
  if (type === null || !Array.isArray(skills)) return { kind: "cell" };
  if (LATER_TYPES.has(type)) return { kind: "later", sprint: 24 };
  if (!MENU_TYPES.has(type)) return { kind: "cell" };

  const jobSkills = selectCurrentJobSkills(state);
  const novice = character.level <= NOVICE_LEVEL;
  const entries: ObjectMenuEntry[] = [];
  for (const raw of skills) {
    const skillId = int(raw);
    if (skillId === null) continue;
    const sk = dig(lang, "skills", "SK", skillId);
    const criterion = dig(sk, "c");
    const label = dig(sk, "d");
    if (typeof label !== "string") continue;
    const flags: SkillFlags = {
      job: jobSkills.has(skillId),
      owner: false,
      forSale: false,
      locked: false,
      indoor: false,
      novice,
    };
    const crit = typeof criterion === "string" ? criterion : undefined;
    const code = skillState(crit, flags);
    if (code === "X") continue;
    const enabled = code === "V";
    const entry: ObjectMenuEntry = { skillId, label, enabled };
    if (!enabled) {
      entry.reasonKey = crit?.startsWith("J")
        ? "skill.disabled.job"
        : "skill.disabled";
    }
    entries.push(entry);
  }
  if (entries.length === 0) return { kind: "cell" };

  if ((mods.shift || mods.rightClick) && type !== RESOURCE_TYPE) {
    const first = entries.find(
      (e) => e.enabled && e.skillId !== SAVE_POSITION_SKILL,
    );
    if (first !== undefined) return { kind: "direct", skillId: first.skillId };
  }
  const title = dig(io, "n");
  return {
    kind: "menu",
    title: typeof title === "string" ? title : "",
    entries,
  };
}

/** Celdas con `isTrigger` (salidas y teletransportes) del mapa actual; vacío sin rejilla. */
export function selectTriggerCells(state: SessionState): number[] {
  const grid = selectMapGrid(state);
  if (grid === null) return [];
  const cells: number[] = [];
  grid.cells.forEach((c, i) => {
    if (c.isTrigger) cells.push(i);
  });
  return cells;
}
