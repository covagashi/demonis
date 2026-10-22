/**
 * Validadores de `heroes.roster`, `heroes.preferences` y `heroes.controls` y adaptador del
 * almacén (sprint 19, T4; D §2.7). Firmas congeladas por T1 (`docs/heroes.md`).
 *
 * Reglas de `roster-store.cjs`, `team-preferences.cjs` y `team-compositions.cjs`, reescritas en
 * TypeScript propio.
 */

import { cleanControls, DEFAULT_HEROES_CONTROLS } from "./controls";
import type {
  Composition,
  CompositionGroup,
  CompositionMember,
  FollowFormation,
  FollowGraphics,
  FollowMember,
  HeroesControls,
  HeroesFollow,
  HeroesPreferences,
  HeroesRoster,
  HeroesSnapshot,
  HeroesStore,
  HeroesStoreBackend,
  HeroesStoreKey,
  HeroRef,
  ParseResult,
  PreferenceGroup,
  QuickSet,
  QuickSetEntry,
  RosterSlot,
} from "./types";
import {
  CHARACTER_ID_RE,
  HEROES_LIMITS,
  PRIMARY_PROFILE_KEY,
  PROFILE_KEY_RE,
} from "./types";

/** Roster vacío (valor por defecto de `heroes.roster`). */
export const EMPTY_HEROES_ROSTER: HeroesRoster = Object.freeze({
  version: 1,
  schemaRevision: 2,
  slots: Object.freeze([]),
  compositions: Object.freeze([]),
});

/** Valor por defecto de `heroes.preferences`. */
export const DEFAULT_HEROES_PREFERENCES: HeroesPreferences = Object.freeze({
  version: 1,
  selected: Object.freeze([]),
  master: null,
  groups: Object.freeze([]),
  loot: true,
  follow: Object.freeze({
    enabled: true,
    resume: true,
    formation: "compact",
    graphics: "complete",
    members: Object.freeze([]),
  }),
});

const INVALID_FILE = "Ajustes de equipo no válidos; el fichero se conserva";

const FORMATIONS: readonly FollowFormation[] = [
  "compact",
  "circle",
  "spread",
  "line",
  "cross",
];
const GRAPHICS: readonly FollowGraphics[] = [
  "complete",
  "light",
  "performance",
  "legacy",
];

type Rec = Record<string, unknown>;

const fail = (error: string): { ok: false; error: string } => ({
  ok: false,
  error,
});

function isRec(x: unknown): x is Rec {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function isStr(x: unknown): x is string {
  return typeof x === "string";
}

// ---------------------------------------------------------------------------------------------
// Roster y composiciones
// ---------------------------------------------------------------------------------------------

function parseMember(
  raw: unknown,
  where: string,
): ParseResult<CompositionMember> {
  if (!isRec(raw)) return fail(`${where}: miembro no válido`);
  const { profileKey, character, label } = raw;
  if (!isStr(profileKey) || !PROFILE_KEY_RE.test(profileKey)) {
    return fail(`${where}: clave de perfil no válida`);
  }
  if (!isStr(character) || !CHARACTER_ID_RE.test(character)) {
    return fail(`${where}: id de personaje no válido`);
  }
  if (label !== undefined && !isStr(label)) {
    return fail(`${where}: etiqueta no válida`);
  }
  return {
    ok: true,
    value: {
      profileKey,
      character,
      label: ((label as string | undefined) ?? "").slice(
        0,
        HEROES_LIMITS.label,
      ),
    },
  };
}

function isMemberOf(
  members: readonly CompositionMember[],
  m: CompositionMember,
): boolean {
  return members.some(
    (x) => x.profileKey === m.profileKey && x.character === m.character,
  );
}

function parseComposition(raw: unknown): ParseResult<Composition> {
  if (!isRec(raw)) return fail("Composición no válida");
  if (!isStr(raw.name)) return fail("La composición necesita un nombre");
  const name = raw.name.trim().slice(0, HEROES_LIMITS.compositionName).trim();
  if (name === "") return fail("La composición necesita un nombre");

  const rawMembers = raw.members;
  if (!Array.isArray(rawMembers) || rawMembers.length < 1) {
    return fail("La composición necesita al menos un miembro");
  }
  if (rawMembers.length > HEROES_LIMITS.compositionMembers) {
    return fail(
      `La composición admite como máximo ${HEROES_LIMITS.compositionMembers} miembros`,
    );
  }
  const members: CompositionMember[] = [];
  for (const rm of rawMembers) {
    const r = parseMember(rm, "Miembro");
    if (!r.ok) return r;
    if (members.some((m) => m.profileKey === r.value.profileKey)) {
      return fail("Un perfil no puede repetirse en la composición");
    }
    members.push(r.value);
  }
  if (!members.some((m) => m.profileKey === PRIMARY_PROFILE_KEY)) {
    return fail("La composición debe incluir la cuenta principal");
  }

  let master: CompositionMember | null = null;
  if (raw.master !== undefined && raw.master !== null) {
    const r = parseMember(raw.master, "Maestro");
    if (!r.ok) return r;
    if (!isMemberOf(members, r.value)) {
      return fail("El maestro debe ser miembro de la composición");
    }
    master = r.value;
  }

  const quickSets: QuickSet[] = [];
  if (raw.quickSets !== undefined) {
    if (!Array.isArray(raw.quickSets))
      return fail("Conjuntos rápidos no válidos");
    if (raw.quickSets.length > HEROES_LIMITS.quickSets) {
      return fail(
        `Como máximo ${HEROES_LIMITS.quickSets} conjuntos rápidos por composición`,
      );
    }
    for (const rq of raw.quickSets) {
      const r = parseQuickSet(rq, members);
      if (!r.ok) return r;
      quickSets.push(r.value);
    }
  }

  const groups: CompositionGroup[] = [];
  if (raw.groups !== undefined) {
    if (!Array.isArray(raw.groups)) return fail("Grupos no válidos");
    if (raw.groups.length > HEROES_LIMITS.groups) {
      return fail(`Como máximo ${HEROES_LIMITS.groups} grupos por composición`);
    }
    for (const rg of raw.groups) {
      if (!isRec(rg) || !isStr(rg.name) || !Array.isArray(rg.members)) {
        return fail("Grupo no válido");
      }
      const gname = rg.name.trim();
      if (gname === "" || gname.length > HEROES_LIMITS.groupName) {
        return fail(
          `El nombre del grupo debe tener de 1 a ${HEROES_LIMITS.groupName} caracteres`,
        );
      }
      const gm: CompositionMember[] = [];
      for (const x of rg.members) {
        const r = parseMember(x, "Miembro del grupo");
        if (!r.ok) return r;
        // Los que no son de la composición se descartan sin error.
        if (isMemberOf(members, r.value)) gm.push(r.value);
      }
      groups.push({ name: gname, members: gm });
    }
  }

  const loot = optionalBool(raw.loot, true);
  const autoSwitch = optionalBool(raw.autoSwitch, true);
  if (loot === null || autoSwitch === null) {
    return fail("«Botín» y «Cambio automático» deben ser verdadero o falso");
  }

  return {
    ok: true,
    value: { name, members, master, quickSets, groups, loot, autoSwitch },
  };
}

function optionalBool(x: unknown, fallback: boolean): boolean | null {
  if (x === undefined) return fallback;
  return typeof x === "boolean" ? x : null;
}

function parseQuickSet(
  raw: unknown,
  members: readonly CompositionMember[],
): ParseResult<QuickSet> {
  if (!isRec(raw) || !isStr(raw.label) || !Array.isArray(raw.sets)) {
    return fail("Conjunto rápido no válido");
  }
  const label = raw.label.trim();
  if (label === "" || label.length > HEROES_LIMITS.quickSetLabel) {
    return fail(
      `La etiqueta del conjunto rápido debe tener de 1 a ${HEROES_LIMITS.quickSetLabel} caracteres`,
    );
  }
  if (raw.sets.length > HEROES_LIMITS.quickSetEntries) {
    return fail(
      `Como máximo ${HEROES_LIMITS.quickSetEntries} entradas por conjunto rápido`,
    );
  }
  const sets: QuickSetEntry[] = [];
  for (const rs of raw.sets) {
    const m = parseMember(rs, "Entrada del conjunto rápido");
    if (!m.ok) return m;
    const nm = (rs as Rec).name;
    if (
      !isStr(nm) ||
      nm.trim() === "" ||
      nm.trim().length > HEROES_LIMITS.quickSetName
    ) {
      return fail(
        `El nombre de la entrada debe tener de 1 a ${HEROES_LIMITS.quickSetName} caracteres`,
      );
    }
    if (!isMemberOf(members, m.value)) {
      return fail(
        "Cada entrada del conjunto rápido debe ser miembro de la composición",
      );
    }
    sets.push({ ...m.value, name: nm.trim() });
  }
  return { ok: true, value: { label, sets } };
}

function parseSlot(raw: unknown): RosterSlot | null {
  if (!isRec(raw)) return null;
  const { profileKey, label, serverId, characterId } = raw;
  if (!isStr(profileKey) || !PROFILE_KEY_RE.test(profileKey)) return null;
  const slot: {
    profileKey: string;
    label: string;
    serverId?: number;
    characterId?: string;
  } = {
    profileKey,
    label: (isStr(label) ? label : "").slice(0, HEROES_LIMITS.label),
  };
  if (
    typeof serverId === "number" &&
    Number.isSafeInteger(serverId) &&
    serverId >= 0
  ) {
    slot.serverId = serverId;
  }
  if (isStr(characterId) && CHARACTER_ID_RE.test(characterId)) {
    slot.characterId = characterId;
  }
  return slot;
}

/** `undefined` (sin guardar) da el roster vacío; slots con clave inválida se ignoran. */
export function parseRoster(raw: unknown): ParseResult<HeroesRoster> {
  if (raw === undefined) return { ok: true, value: EMPTY_HEROES_ROSTER };
  if (!isRec(raw)) return fail("El roster de héroes no es válido");
  if (raw.version !== 1)
    return fail("Versión del roster de héroes no admitida");
  const rawSlots = raw.slots ?? [];
  const rawCompositions = raw.compositions ?? [];
  if (!Array.isArray(rawSlots) || !Array.isArray(rawCompositions)) {
    return fail("El roster de héroes no es válido");
  }
  const slots: RosterSlot[] = [];
  for (const rs of rawSlots) {
    const slot = parseSlot(rs);
    if (slot === null || slots.some((s) => s.profileKey === slot.profileKey)) {
      continue;
    }
    slots.push(slot);
  }
  if (rawCompositions.length > HEROES_LIMITS.compositions) {
    return fail(`Como máximo ${HEROES_LIMITS.compositions} composiciones`);
  }
  const compositions: Composition[] = [];
  for (const rc of rawCompositions) {
    const r = parseComposition(rc);
    if (!r.ok) return r;
    const at = compositions.findIndex((c) => c.name === r.value.name);
    if (at === -1) compositions.push(r.value);
    else compositions[at] = r.value;
  }
  return {
    ok: true,
    value: { version: 1, schemaRevision: 2, slots, compositions },
  };
}

/**
 * Valida `input` como `Composition` y la guarda en `roster` (sustituye la del mismo nombre;
 * como mucho 20; la principal tiene que estar incluida).
 */
export function putComposition(
  roster: HeroesRoster,
  input: unknown,
): ParseResult<HeroesRoster> {
  const r = parseComposition(input);
  if (!r.ok) return r;
  const at = roster.compositions.findIndex((c) => c.name === r.value.name);
  const compositions = [...roster.compositions];
  if (at === -1) {
    if (compositions.length >= HEROES_LIMITS.compositions) {
      return fail(
        `No caben más composiciones: el máximo es ${HEROES_LIMITS.compositions}`,
      );
    }
    compositions.push(r.value);
  } else {
    compositions[at] = r.value;
  }
  return { ok: true, value: { ...roster, compositions } };
}

/** Quita la composición `name` (recortado); sin ella, devuelve `roster` tal cual. */
export function deleteComposition(
  roster: HeroesRoster,
  name: string,
): HeroesRoster {
  const wanted = name.trim().slice(0, HEROES_LIMITS.compositionName).trim();
  if (!roster.compositions.some((c) => c.name === wanted)) return roster;
  return {
    ...roster,
    compositions: roster.compositions.filter((c) => c.name !== wanted),
  };
}

/**
 * Pone en `roster` un hueco por cada fila del gestor (en orden de hueco), con `label` = nombre
 * del personaje si lo tiene y conservando `serverId`/`characterId` guardados. No borra huecos:
 * solo `remove` olvida uno (lo hace quien llama, filtrando `slots`).
 */
export function rosterWithSessions(
  roster: HeroesRoster,
  snapshot: HeroesSnapshot,
): HeroesRoster {
  const saved = new Map(roster.slots.map((s) => [s.profileKey, s]));
  const seen = new Set<string>();
  const slots: RosterSlot[] = [];
  for (const row of snapshot.sessions) {
    if (seen.has(row.profileKey)) continue;
    seen.add(row.profileKey);
    const old = saved.get(row.profileKey);
    const slot: {
      profileKey: string;
      label: string;
      serverId?: number;
      characterId?: string;
    } = {
      profileKey: row.profileKey,
      label: (row.character?.name || row.label).slice(0, HEROES_LIMITS.label),
    };
    if (old?.serverId !== undefined) slot.serverId = old.serverId;
    if (old?.characterId !== undefined) slot.characterId = old.characterId;
    slots.push(slot);
  }
  for (const s of roster.slots) if (!seen.has(s.profileKey)) slots.push(s);
  return { ...roster, slots };
}

// ---------------------------------------------------------------------------------------------
// Preferencias
// ---------------------------------------------------------------------------------------------

function parseRef(raw: unknown): HeroRef | null {
  if (!isRec(raw)) return null;
  if (!isStr(raw.profile) || !PROFILE_KEY_RE.test(raw.profile)) return null;
  if (!isStr(raw.character) || !CHARACTER_ID_RE.test(raw.character))
    return null;
  return { profile: raw.profile, character: raw.character };
}

function parseFollow(raw: unknown): ParseResult<HeroesFollow> {
  const d = DEFAULT_HEROES_PREFERENCES.follow;
  if (raw === undefined) return { ok: true, value: d };
  if (!isRec(raw)) return fail("Los ajustes de seguimiento no son válidos");
  const enabled = optionalBool(raw.enabled, d.enabled);
  const resume = optionalBool(raw.resume, d.resume);
  if (enabled === null || resume === null) {
    return fail("Los ajustes de seguimiento no son válidos");
  }
  const formation = raw.formation ?? d.formation;
  if (!(FORMATIONS as readonly unknown[]).includes(formation)) {
    return fail("Formación de seguimiento no válida");
  }
  const graphics = raw.graphics ?? d.graphics;
  if (!(GRAPHICS as readonly unknown[]).includes(graphics)) {
    return fail("Calidad gráfica de seguimiento no válida");
  }
  const rawMembers = raw.members ?? [];
  if (!Array.isArray(rawMembers))
    return fail("Miembros de seguimiento no válidos");
  if (rawMembers.length > HEROES_LIMITS.followMembers) {
    return fail(
      `Como máximo ${HEROES_LIMITS.followMembers} miembros de seguimiento`,
    );
  }
  const members: FollowMember[] = [];
  for (const rm of rawMembers) {
    const ref = parseRef(rm);
    const on = isRec(rm) ? optionalBool(rm.enabled, true) : null;
    if (ref === null || on === null)
      return fail("Miembro de seguimiento no válido");
    members.push({ ...ref, enabled: on });
  }
  return {
    ok: true,
    value: {
      enabled,
      resume,
      formation: formation as FollowFormation,
      graphics: graphics as FollowGraphics,
      members,
    },
  };
}

/** `undefined` da `DEFAULT_HEROES_PREFERENCES`. */
export function parsePreferences(raw: unknown): ParseResult<HeroesPreferences> {
  if (raw === undefined) return { ok: true, value: DEFAULT_HEROES_PREFERENCES };
  if (!isRec(raw)) return fail("Las preferencias de equipo no son válidas");
  if (raw.version !== 1) return fail("Versión de las preferencias no admitida");

  const rawSelected = raw.selected ?? [];
  if (!Array.isArray(rawSelected)) return fail("Selección de héroes no válida");
  if (rawSelected.length > HEROES_LIMITS.preferencesSelected) {
    return fail(
      `Como máximo ${HEROES_LIMITS.preferencesSelected} héroes seleccionados`,
    );
  }
  const selected: HeroRef[] = [];
  for (const rs of rawSelected) {
    const ref = parseRef(rs);
    if (ref === null) return fail("Héroe seleccionado no válido");
    selected.push(ref);
  }

  let master: HeroRef | null = null;
  if (raw.master !== undefined && raw.master !== null) {
    master = parseRef(raw.master);
    if (master === null) return fail("Maestro previsto no válido");
  }

  const rawGroups = raw.groups ?? [];
  if (!Array.isArray(rawGroups)) return fail("Grupos no válidos");
  if (rawGroups.length > HEROES_LIMITS.groups) {
    return fail(`Como máximo ${HEROES_LIMITS.groups} grupos`);
  }
  const groups: PreferenceGroup[] = [];
  for (const rg of rawGroups) {
    if (!isRec(rg) || !isStr(rg.name) || !Array.isArray(rg.members)) {
      return fail("Grupo no válido");
    }
    const name = rg.name.trim();
    if (name === "" || name.length > HEROES_LIMITS.groupName) {
      return fail(
        `El nombre del grupo debe tener de 1 a ${HEROES_LIMITS.groupName} caracteres`,
      );
    }
    const members: HeroRef[] = [];
    for (const rm of rg.members) {
      const ref = parseRef(rm);
      if (ref === null) return fail("Miembro de grupo no válido");
      members.push(ref);
    }
    groups.push({ name, members });
  }

  const loot = optionalBool(raw.loot, true);
  if (loot === null) return fail("«Botín» debe ser verdadero o falso");
  const follow = parseFollow(raw.follow);
  if (!follow.ok) return follow;

  return {
    ok: true,
    value: { version: 1, selected, master, groups, loot, follow: follow.value },
  };
}

/** `undefined` da `DEFAULT_HEROES_CONTROLS`; si no, `cleanControls(raw)`. */
export function parseControls(raw: unknown): ParseResult<HeroesControls> {
  if (raw === undefined) return { ok: true, value: DEFAULT_HEROES_CONTROLS };
  return cleanControls(raw);
}

// ---------------------------------------------------------------------------------------------
// Almacén
// ---------------------------------------------------------------------------------------------

/** Carga y guarda las claves del módulo en `window.dc.store` (C2). */
export function heroesStore(store: HeroesStoreBackend): HeroesStore {
  const errors: Partial<Record<HeroesStoreKey, string>> = {};

  async function read<T>(
    key: HeroesStoreKey,
    parse: (raw: unknown) => ParseResult<T>,
    fallback: T,
  ): Promise<T> {
    let raw: unknown;
    try {
      raw = await store.get(key);
    } catch {
      errors[key] = INVALID_FILE;
      return fallback;
    }
    const r = parse(raw);
    if (r.ok) return r.value;
    errors[key] = INVALID_FILE;
    return fallback;
  }

  async function write<T>(
    key: HeroesStoreKey,
    parse: (raw: unknown) => ParseResult<T>,
    value: unknown,
  ): Promise<ParseResult<T>> {
    const r = parse(value);
    if (!r.ok) return r;
    // Fichero inválido al cargar: se conserva (el valor vive solo en memoria), como
    // `roster-store.cjs` y `team-preferences.cjs`, que no escriben sobre un documento ilegible.
    if (errors[key] !== undefined) return fail(INVALID_FILE);
    try {
      await store.set(key, r.value);
    } catch {
      return fail("No se pudieron guardar los ajustes de equipo");
    }
    return r;
  }

  return {
    async load() {
      for (const k of Object.keys(errors) as HeroesStoreKey[]) delete errors[k];
      const roster = await read(
        "heroes.roster",
        parseRoster,
        EMPTY_HEROES_ROSTER,
      );
      const preferences = await read(
        "heroes.preferences",
        parsePreferences,
        DEFAULT_HEROES_PREFERENCES,
      );
      const controls = await read(
        "heroes.controls",
        parseControls,
        DEFAULT_HEROES_CONTROLS,
      );
      return { roster, preferences, controls, errors: { ...errors } };
    },
    saveRoster: (value) =>
      write("heroes.roster", parseRoster, value) as Promise<
        ParseResult<HeroesRoster>
      >,
    savePreferences: (value) =>
      write("heroes.preferences", parsePreferences, value),
    saveControls: (value) => write("heroes.controls", parseControls, value),
  };
}
