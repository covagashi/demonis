/**
 * Importador de los datos del Héroes Flash (sprint 32, T5; D §2.5 y §2.7). Puro: recibe el
 * contenido ya parseado de los cuatro ficheros del Héroes Flash y devuelve lo que se guardaría en
 * `heroes.roster`, `heroes.preferences`, `heroes.controls` y `settings`, con un informe de lo
 * importado y lo saltado. Cada parte pasa por el validador de su sprint (`parseRoster`,
 * `parsePreferences`, `cleanControls`, `SCALAR_CHECKS`, `validateBindings`).
 *
 * Nunca lee ni devuelve credenciales: el Héroes Flash no las guarda (D §2.7) y aquí solo se miran
 * las claves de la lista blanca de opciones y de atajos. Cualquier otra clave se salta.
 */

import { cleanControls, DEFAULT_HEROES_CONTROLS } from "../heroes/controls";
import {
  EMPTY_HEROES_ROSTER,
  parsePreferences,
  parseRoster,
  putComposition,
} from "../heroes/persistence";
import type {
  Composition,
  HeroesControls,
  HeroesPreferences,
  HeroesRoster,
  RosterSlot,
} from "../heroes/types";
import { HEROES_LIMITS } from "../heroes/types";
import { SCALAR_CHECKS } from "../settings/schema";
import {
  type Binding,
  DEFAULT_SHORTCUTS,
  SHORTCUT_ACTIONS,
  type ShortcutPair,
  validateBindings,
} from "../shortcuts/index";

/** Nombres de fichero del Héroes Flash (`app-main.cjs:36-38,151`). */
export const HEROES_FLASH_FILES = Object.freeze({
  roster: "saved-team.json",
  preferences: "team-preferences.json",
  controls: "heroes-controls.json",
  settings: "shared-preferences.json",
} as const);

export interface ImportSkip {
  readonly path: string;
  readonly reason: string;
}

export interface ImportFileReport {
  readonly file: string;
  /** Cuántos elementos se importaron (composiciones, opciones, atajos...; 1 en los ficheros enteros). */
  readonly imported: number;
  readonly skipped: readonly ImportSkip[];
}

/** Cambios para la clave `settings`: se mezclan sobre el blob existente sección a sección. */
export interface SettingsPatch {
  readonly general?: Readonly<Record<string, unknown>>;
  readonly display?: Readonly<Record<string, unknown>>;
  readonly combat?: Readonly<Record<string, unknown>>;
  readonly chat?: Readonly<Record<string, unknown>>;
  readonly shortcuts?: Readonly<Record<string, ShortcutPair>>;
}

export interface HeroesFlashImport {
  /** `null` si el fichero no venía o no era utilizable. */
  readonly roster: HeroesRoster | null;
  readonly preferences: HeroesPreferences | null;
  readonly controls: HeroesControls | null;
  readonly settingsPatch: SettingsPatch;
  readonly report: readonly ImportFileReport[];
}

type Rec = Record<string, unknown>;

const isRec = (x: unknown): x is Rec =>
  typeof x === "object" && x !== null && !Array.isArray(x);

// ---------------------------------------------------------------------------------------------
// Opciones nativas -> ajustes (solo las que tienen equivalente claro)
// ---------------------------------------------------------------------------------------------

type Section = "general" | "display" | "combat" | "chat";

interface OptionTarget {
  readonly section: Section;
  readonly key: string;
  readonly convert?: (v: unknown) => unknown;
}

/** `DemonisFightCreatures` es booleano en el Flash; aquí es el umbral (1 = siempre). */
const creaturesFrom = (v: unknown): unknown =>
  typeof v === "boolean" ? (v ? 1 : 0) : v;

const OPTION_MAP: Readonly<Record<string, OptionTarget>> = Object.freeze({
  DemonisHideFightResult: { section: "combat", key: "hideFightResult" },
  DemonisHideLevelPopup: { section: "combat", key: "hideLevelPopup" },
  DemonisFightCreatures: {
    section: "combat",
    key: "creaturesMode",
    convert: creaturesFrom,
  },
  FightAnimations: { section: "combat", key: "fightAnimations" },
  UseLightEndFightUI: { section: "combat", key: "lightEndFight" },
  AdvancedLineOfSight: { section: "combat", key: "highlightTargets" },
  StartTurnSound: { section: "combat", key: "turnStartSound" },
  TimestampInChat: { section: "chat", key: "timestamps" },
  CensorshipFilter: { section: "chat", key: "censorship" },
  ConfirmDropItem: { section: "general", key: "confirmDropItem" },
  AskForWrongCraft: { section: "general", key: "confirmUnknownRecipe" },
  Grid: { section: "display", key: "showGrid" },
  Transparency: { section: "display", key: "transparentPlayers" },
  Buff: { section: "display", key: "buffBar" },
  MovableBar: { section: "display", key: "movableBar" },
  MovableBarSize: { section: "display", key: "movableBarSize" },
  StringCourse: { section: "combat", key: "turnIllustration" },
});

/**
 * Opciones de la lista blanca del Héroes Flash (`shared-preferences.cjs`, `OPTION_KEYS`). Las que
 * no están en `OPTION_MAP` se saltan con «sin equivalente», las demás con «opción desconocida».
 */
const FLASH_OPTION_KEYS: ReadonlySet<string> = new Set(
  (
    "Grid Transparency SpriteInfos SpriteMove MapInfos AutoHideSmileys StringCourse ColorfulTactic " +
    "PointsOverHead ChatEffects CreaturesMode Buff GuildMessageSound BannerShortcuts StartTurnSound " +
    "TipsOnStart DisplayStyle MovableBar ViewAllMonsterInGroup MovableBarSize ShortcutSet " +
    "ShortcutSetDefault CharacterPreview MapFilters Aura AudioMusicVol AudioEffectVol AudioEnvVol " +
    "AudioMusicMute AudioEffectMute AudioEnvMute FloatingTipsCoord DisplayingFreshTips " +
    "CensorshipFilter BigStoreSellFilter DefaultQuality ConquestFilter FightGroupAutoLock " +
    "BannerIllustrationMode BannerGaugeMode AskForWrongCraft AdvancedLineOfSight RemindTurnTime " +
    "HideSpellBar SeeAllSpell UseSpeakingItems ConfirmDropItem TimestampInChat ViewDicesDammages " +
    "AnonymousGameEvents NightMode SeeDamagesColor RemasteredSpellIconsPack EnableWidescreenPanels " +
    "chatReplacementPanel UseLightEndFightUI RegroupDamage StylePoint ViewHPAsBar AnimateHPBar " +
    "FightAnimations DemonisHideFightResult DemonisHideLevelPopup DemonisFightCreatures"
  ).split(" "),
);

// ---------------------------------------------------------------------------------------------
// keyCode de Flash -> tecla canónica (distribución 3 de `SSK`, teclado inglés de EE. UU.)
// ---------------------------------------------------------------------------------------------

const KEYCODE_TABLE: Readonly<Record<number, string>> = (() => {
  const t: Record<number, string> = {
    8: "Backspace",
    9: "Tab",
    13: "Enter",
    27: "Escape",
    32: "Space",
    33: "PageUp",
    34: "PageDown",
    35: "End",
    36: "Home",
    37: "ArrowLeft",
    38: "ArrowUp",
    39: "ArrowRight",
    40: "ArrowDown",
    45: "Insert",
    46: "Delete",
    106: "NumpadMultiply",
    107: "NumpadAdd",
    109: "NumpadSubtract",
    110: "NumpadDecimal",
    111: "NumpadDivide",
    186: "Semicolon",
    187: "Equal",
    188: "Comma",
    189: "Minus",
    190: "Period",
    191: "Slash",
    192: "Backquote",
    219: "BracketLeft",
    220: "Backslash",
    221: "BracketRight",
    222: "Quote",
  };
  for (let d = 0; d <= 9; d++) {
    t[48 + d] = `Digit${d}`;
    t[96 + d] = `Numpad${d}`;
  }
  for (let c = 0; c < 26; c++) t[65 + c] = String.fromCharCode(65 + c);
  for (let f = 1; f <= 12; f++) t[111 + f] = `F${f}`;
  return Object.freeze(t);
})();

/** Tecla canónica de un `keyCode` Flash, o `null` si no se sabe traducir. */
export function flashKeyCodeToKey(keyCode: number): string | null {
  return KEYCODE_TABLE[keyCode] ?? null;
}

/** Máscara `c` del Héroes Flash: bit 1 Ctrl, bit 2 Mayús (SSK); bit 4 Alt (INFERIDO). */
const MOD_CTRL = 1;
const MOD_SHIFT = 2;
const MOD_ALT = 4;

const NATIVE_KEY_RE = /^([A-Z0-9_]{1,80})_(MAIN|ALT)$/;

// ---------------------------------------------------------------------------------------------
// Roster
// ---------------------------------------------------------------------------------------------

/** Pasa `character` numérico a texto (el Flash hace `String(character)`). */
function normMember(m: unknown): unknown {
  if (!isRec(m)) return m;
  return typeof m.character === "number"
    ? { ...m, character: String(m.character) }
    : m;
}

function normComposition(c: unknown): unknown {
  if (!isRec(c)) return c;
  const out: Rec = { ...c };
  if (Array.isArray(c.members)) out.members = c.members.map(normMember);
  if (c.master) out.master = normMember(c.master);
  if (Array.isArray(c.groups)) {
    out.groups = c.groups.map((g) =>
      isRec(g) && Array.isArray(g.members)
        ? { ...g, members: g.members.map(normMember) }
        : g,
    );
  }
  if (Array.isArray(c.quickSets)) {
    out.quickSets = c.quickSets.map((q) =>
      isRec(q) && Array.isArray(q.sets)
        ? { ...q, sets: q.sets.map(normMember) }
        : q,
    );
  }
  return out;
}

function importRoster(raw: unknown): {
  roster: HeroesRoster | null;
  report: ImportFileReport;
} {
  const file = HEROES_FLASH_FILES.roster;
  const skipped: ImportSkip[] = [];
  const fail = (reason: string) => ({
    roster: null,
    report: { file, imported: 0, skipped: [{ path: "", reason }] },
  });
  if (!isRec(raw)) return fail("el fichero no es un objeto");
  if (raw.version !== 1) return fail("versión no admitida");
  const rawSlots = Array.isArray(raw.slots) ? raw.slots : [];
  const rawCompositions = Array.isArray(raw.compositions)
    ? raw.compositions
    : [];

  // Los huecos se validan con el propio `parseRoster` (ignora los inválidos).
  const slotsOnly = parseRoster({ version: 1, slots: rawSlots });
  const slots: readonly RosterSlot[] = slotsOnly.ok
    ? slotsOnly.value.slots
    : [];
  if (slots.length < rawSlots.length) {
    skipped.push({
      path: "slots",
      reason: `${rawSlots.length - slots.length} hueco(s) con clave de perfil no válida o repetida`,
    });
  }

  let roster: HeroesRoster = { ...EMPTY_HEROES_ROSTER, slots };
  let imported = 0;
  rawCompositions.forEach((rc, i) => {
    const label = isRec(rc) && typeof rc.name === "string" ? rc.name : `#${i}`;
    const path = `compositions[${i}] (${label})`;
    if (roster.compositions.length >= HEROES_LIMITS.compositions) {
      skipped.push({
        path,
        reason: `se supera el máximo de ${HEROES_LIMITS.compositions} composiciones`,
      });
      return;
    }
    const r = putComposition(roster, normComposition(rc));
    if (!r.ok) {
      skipped.push({ path, reason: r.error });
      return;
    }
    roster = r.value;
    imported++;
  });
  return { roster, report: { file, imported, skipped } };
}

// ---------------------------------------------------------------------------------------------
// Preferencias y atajos de Héroes
// ---------------------------------------------------------------------------------------------

function normRef(r: unknown): unknown {
  return isRec(r) && typeof r.character === "number"
    ? { ...r, character: String(r.character) }
    : r;
}

function importPreferences(raw: unknown): {
  preferences: HeroesPreferences | null;
  report: ImportFileReport;
} {
  const file = HEROES_FLASH_FILES.preferences;
  const fail = (reason: string) => ({
    preferences: null,
    report: { file, imported: 0, skipped: [{ path: "", reason }] },
  });
  if (!isRec(raw)) return fail("el fichero no es un objeto");
  const skipped: ImportSkip[] = [];
  const cut = (x: unknown, max: number, path: string): unknown => {
    if (Array.isArray(x) && x.length > max) {
      skipped.push({ path, reason: `se recorta a ${max} elementos` });
      return x.slice(0, max);
    }
    return x;
  };
  const prepared: Rec = { ...raw };
  const selected = cut(
    raw.selected,
    HEROES_LIMITS.preferencesSelected,
    "selected",
  );
  if (Array.isArray(selected)) prepared.selected = selected.map(normRef);
  prepared.master = normRef(raw.master);
  const groups = cut(raw.groups, HEROES_LIMITS.groups, "groups");
  if (Array.isArray(groups)) {
    prepared.groups = groups.map((g) =>
      isRec(g) && Array.isArray(g.members)
        ? { ...g, members: g.members.map(normRef) }
        : g,
    );
  }
  if (isRec(raw.follow)) {
    const follow: Rec = { ...raw.follow };
    const members = cut(
      raw.follow.members,
      HEROES_LIMITS.followMembers,
      "follow.members",
    );
    if (Array.isArray(members)) follow.members = members.map(normRef);
    prepared.follow = follow;
  }
  const r = parsePreferences(prepared);
  if (!r.ok) return fail(r.error);
  return { preferences: r.value, report: { file, imported: 1, skipped } };
}

function importControls(raw: unknown): {
  controls: HeroesControls | null;
  report: ImportFileReport;
} {
  const file = HEROES_FLASH_FILES.controls;
  const r = cleanControls(raw);
  if (!r.ok) {
    return {
      controls: null,
      report: { file, imported: 0, skipped: [{ path: "", reason: r.error }] },
    };
  }
  return { controls: r.value, report: { file, imported: 1, skipped: [] } };
}

// ---------------------------------------------------------------------------------------------
// Ajustes y atajos nativos
// ---------------------------------------------------------------------------------------------

function importSettings(
  raw: unknown,
  controls: HeroesControls | null,
): { patch: SettingsPatch; report: ImportFileReport } {
  const file = HEROES_FLASH_FILES.settings;
  const skipped: ImportSkip[] = [];
  const sections: Record<Section, Rec> = {
    general: {},
    display: {},
    combat: {},
    chat: {},
  };
  let imported = 0;
  if (!isRec(raw)) {
    return {
      patch: {},
      report: {
        file,
        imported: 0,
        skipped: [{ path: "", reason: "el fichero no es un objeto" }],
      },
    };
  }

  // Opciones
  const options = isRec(raw.options) ? raw.options : {};
  for (const key of Object.keys(options)) {
    const path = `options.${key}`;
    const target = OPTION_MAP[key];
    if (target === undefined) {
      skipped.push({
        path,
        reason: FLASH_OPTION_KEYS.has(key)
          ? "sin equivalente en este cliente"
          : "opción desconocida",
      });
      continue;
    }
    const value = target.convert ? target.convert(options[key]) : options[key];
    const check = SCALAR_CHECKS[target.section][target.key];
    if (check === undefined || !check(value)) {
      skipped.push({ path, reason: "valor no válido" });
      continue;
    }
    sections[target.section][target.key] = value;
    imported++;
  }

  // Atajos nativos
  const shortcuts = isRec(raw.shortcuts) ? raw.shortcuts : {};
  const imports = new Map<
    string,
    { main?: Binding | null; alt?: Binding | null }
  >();
  for (const key of Object.keys(shortcuts)) {
    const path = `shortcuts.${key}`;
    const m = NATIVE_KEY_RE.exec(key);
    const entry = shortcuts[key];
    if (m === null || !isRec(entry)) {
      skipped.push({ path, reason: "atajo con formato no válido" });
      continue;
    }
    const flashId = m[1] as string;
    const slot = m[2] === "ALT" ? "alt" : "main";
    const action = SHORTCUT_ACTIONS.find((a) => a.flashId === flashId);
    if (action === undefined) {
      skipped.push({ path, reason: "acción sin equivalente en este cliente" });
      continue;
    }
    if (action.fixed) {
      skipped.push({ path, reason: "acción fija, no se puede cambiar" });
      continue;
    }
    const { k, c } = entry;
    if (typeof k !== "number" || typeof c !== "number") {
      skipped.push({ path, reason: "tecla o modificador no válidos" });
      continue;
    }
    let binding: Binding | null;
    if (k === -1) {
      binding = null;
    } else {
      const canon = flashKeyCodeToKey(k);
      if (canon === null) {
        skipped.push({ path, reason: `keyCode ${k} sin traducción` });
        continue;
      }
      if ((c & ~(MOD_CTRL | MOD_SHIFT | MOD_ALT)) !== 0) {
        skipped.push({ path, reason: `modificador ${c} sin traducción` });
        continue;
      }
      binding = {
        key: canon,
        ctrl: (c & MOD_CTRL) !== 0,
        shift: (c & MOD_SHIFT) !== 0,
        alt: (c & MOD_ALT) !== 0,
      };
    }
    const cur = imports.get(action.id) ?? {};
    cur[slot] = binding;
    imports.set(action.id, cur);
  }

  const merged: Record<string, ShortcutPair> = { ...DEFAULT_SHORTCUTS };
  for (const [id, part] of imports) {
    const base = DEFAULT_SHORTCUTS[id] ?? { main: null, alt: null };
    merged[id] = {
      main: part.main === undefined ? base.main : part.main,
      alt: part.alt === undefined ? base.alt : part.alt,
    };
  }
  // Conflictos con otras acciones o con los atajos de Héroes: gana el valor por defecto.
  const heroes = controls ?? DEFAULT_HEROES_CONTROLS;
  for (let round = 0; round < imports.size + 1; round++) {
    const conflicts = validateBindings(merged, heroes).conflicts.filter(
      (c) => imports.has(c.a) || imports.has(c.b),
    );
    if (conflicts.length === 0) break;
    let dropped = false;
    for (const c of conflicts) {
      for (const id of [c.a, c.b]) {
        if (imports.has(id)) {
          const other = id === c.a ? c.b : c.a;
          skipped.push({
            path: `shortcuts.${id}`,
            reason: `choca con «${other}»; se conserva el atajo por defecto`,
          });
          merged[id] = DEFAULT_SHORTCUTS[id] ?? { main: null, alt: null };
          imports.delete(id);
          dropped = true;
          break;
        }
      }
    }
    if (!dropped) break;
  }
  const shortcutPatch: Record<string, ShortcutPair> = {};
  for (const id of imports.keys()) {
    shortcutPatch[id] = merged[id] as ShortcutPair;
    imported++;
  }

  const patch: Record<string, unknown> = {};
  for (const s of Object.keys(sections) as Section[]) {
    if (Object.keys(sections[s]).length > 0) patch[s] = sections[s];
  }
  if (Object.keys(shortcutPatch).length > 0) patch.shortcuts = shortcutPatch;
  return {
    patch: patch as SettingsPatch,
    report: { file, imported, skipped },
  };
}

// ---------------------------------------------------------------------------------------------
// API pública
// ---------------------------------------------------------------------------------------------

/**
 * `files` es `{ "saved-team.json": <JSON>, ... }`; un fichero ausente no aparece en el informe.
 * Nunca lanza.
 */
export function importHeroesFlash(
  files: Record<string, unknown>,
): HeroesFlashImport {
  const report: ImportFileReport[] = [];
  let roster: HeroesRoster | null = null;
  let preferences: HeroesPreferences | null = null;
  let controls: HeroesControls | null = null;
  let settingsPatch: SettingsPatch = {};

  if (files[HEROES_FLASH_FILES.roster] !== undefined) {
    const r = importRoster(files[HEROES_FLASH_FILES.roster]);
    roster = r.roster;
    report.push(r.report);
  }
  if (files[HEROES_FLASH_FILES.preferences] !== undefined) {
    const r = importPreferences(files[HEROES_FLASH_FILES.preferences]);
    preferences = r.preferences;
    report.push(r.report);
  }
  if (files[HEROES_FLASH_FILES.controls] !== undefined) {
    const r = importControls(files[HEROES_FLASH_FILES.controls]);
    controls = r.controls;
    report.push(r.report);
  }
  if (files[HEROES_FLASH_FILES.settings] !== undefined) {
    const r = importSettings(files[HEROES_FLASH_FILES.settings], controls);
    settingsPatch = r.patch;
    report.push(r.report);
  }
  return { roster, preferences, controls, settingsPatch, report };
}

/**
 * «Combinar»: las composiciones y los huecos del Héroes Flash se añaden a los existentes; ante el
 * mismo nombre (o la misma clave de perfil) gana lo que ya había, y nunca se pasa de
 * `HEROES_LIMITS.compositions`. Devuelve también los nombres que se saltaron.
 */
export function mergeRosters(
  existing: HeroesRoster,
  incoming: HeroesRoster,
): { roster: HeroesRoster; skipped: readonly ImportSkip[] } {
  const skipped: ImportSkip[] = [];
  const slots = [...existing.slots];
  for (const s of incoming.slots) {
    if (!slots.some((x) => x.profileKey === s.profileKey)) slots.push(s);
  }
  const compositions: Composition[] = [...existing.compositions];
  for (const c of incoming.compositions) {
    if (compositions.some((x) => x.name === c.name)) {
      skipped.push({
        path: `compositions (${c.name})`,
        reason:
          "ya existe una composición con ese nombre; se conserva la actual",
      });
      continue;
    }
    if (compositions.length >= HEROES_LIMITS.compositions) {
      skipped.push({
        path: `compositions (${c.name})`,
        reason: `se supera el máximo de ${HEROES_LIMITS.compositions} composiciones`,
      });
      continue;
    }
    compositions.push(c);
  }
  return {
    roster: { ...existing, slots, compositions },
    skipped,
  };
}
