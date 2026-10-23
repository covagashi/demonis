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
  | { kind: "cell" };

/** Tipos de `io.t` con menú de habilidades. */
const MENU_TYPES: ReadonlySet<number> = new Set([
  1, 2, 3, 4, 5, 6, 7, 10, 12, 13, 14, 15,
]);
const HOUSE_DOOR_TYPE = 5;
const CHEST_TYPE = 6;
const PARK_TYPE = 13;
/** Atajo del cofre (`DofusBattlefield.as:2570`): abrir (104) y registrar (153). */
const CHEST_SHORTCUT_SKILLS: readonly number[] = [104, 153];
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
 * Skills de oficio que el personaje puede usar: las de `JS` (`state.jobs`, sprint 21) y, si se pasa
 * el lang, todas las de `skills.SK` cuyo oficio (`j`) ha aprendido. Demonis no exige herramienta
 * (`DemonisJobs.TOOLLESS`, `GameClient.java:5441`). Sin oficios, vacío.
 */
export function selectCurrentJobSkills(
  state: SessionState,
  lang?: LangData,
): ReadonlySet<number> {
  const out = new Set<number>();
  const jobIds = new Set<number>();
  for (const job of state.jobs.list) {
    jobIds.add(job.jobId);
    for (const sk of job.skills) out.add(sk.skillId);
  }
  const all = rec(dig(lang, "skills", "SK"));
  if (all !== null && jobIds.size > 0) {
    for (const [key, value] of Object.entries(all)) {
      const j = int(dig(value, "j"));
      const id = int(key);
      if (j !== null && id !== null && jobIds.has(j)) out.add(id);
    }
  }
  return out;
}

/**
 * Banderas de `O`, `S`, `L` y `N` de las puertas, los cofres y los cercados
 * (`DofusBattlefield.as:2562,2582`, `MountParksManager.as:66`). Lo que el cliente no sabe (cerrojo
 * de casa y cofre, `hL|`/`SL`) queda en `false` y decide el servidor.
 */
function worldFlags(
  state: SessionState,
  lang: LangData,
  type: number,
  cell: number,
): Pick<SkillFlags, "owner" | "forSale" | "locked" | "novice"> | null {
  const mapId = state.map?.id;
  if (type === HOUSE_DOOR_TYPE) {
    const byDoor = int(dig(lang, "houses", "H", "d", mapId ?? -1, `c${cell}`));
    const houses = state.world.houses;
    const house =
      byDoor !== null
        ? houses.get(byDoor)
        : houses.size === 1
          ? [...houses.values()][0]
          : undefined;
    return {
      owner: house?.owned != null,
      forSale: house?.forSale === true,
      locked: false,
      novice: false,
    };
  }
  if (type === CHEST_TYPE) {
    const mine = [...state.world.houses.values()].some((h) => h.owned != null);
    return { owner: mine, forSale: true, locked: false, novice: false };
  }
  if (type === PARK_TYPE) {
    const park = state.world.park;
    if (park === null || park.mapId !== mapId) {
      // Sin `Rp`: no se sabe de quién es; se deja acceder y que decida el servidor.
      return { owner: false, forSale: false, locked: true, novice: false };
    }
    const isPublic = park.owner === -1;
    const mine =
      park.guild !== null && park.guild.name === state.social.guild?.name;
    return {
      owner: mine,
      forSale: park.price > 0,
      locked: isPublic || mine,
      novice: isPublic,
    };
  }
  return null;
}

/**
 * Qué hace un clic en `cell`: menú de habilidades (incluye puertas, cofres y cercados del sprint 24), skill
 * directa (atajo con `Mayús` o clic derecho) o clic en celda.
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
  if (!MENU_TYPES.has(type)) return { kind: "cell" };

  const jobSkills = selectCurrentJobSkills(state, lang);
  const world = worldFlags(state, lang, type, cell);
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
      owner: world?.owner ?? false,
      forSale: world?.forSale ?? false,
      locked: world?.locked ?? false,
      indoor: false,
      novice: world?.novice ?? novice,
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

  const shortcut =
    (mods.shift || mods.rightClick) &&
    type !== RESOURCE_TYPE &&
    type !== HOUSE_DOOR_TYPE;
  if (shortcut) {
    const first = entries.find(
      (e) =>
        e.enabled &&
        e.skillId !== SAVE_POSITION_SKILL &&
        (type !== CHEST_TYPE || CHEST_SHORTCUT_SKILLS.includes(e.skillId)),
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
