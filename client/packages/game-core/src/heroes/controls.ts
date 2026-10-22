/**
 * Atajos de Héroes (sprint 19, T4; D §2.5, `comfort-settings.cjs`): validación, coincidencia y
 * selección de destino. Sin DOM: la pulsación llega como `ShortcutKey`. Firmas congeladas por T1
 * (`docs/heroes.md`).
 */

import type {
  HeroesControls,
  HeroesPreferences,
  HeroesSnapshot,
  HeroRow,
  ParseResult,
  PortraitModifier,
  SessionId,
  ShortcutAction,
  ShortcutKey,
} from "./types";
import { HERO_SESSION_IDS, HEROES_PANEL_SHORTCUT } from "./types";

/** `Alt+Right`, `Alt+Left`, `Alt+Up`, `Alt+Down`, `Alt+1` … `Alt+8`, retrato con `Ctrl`. */
export const DEFAULT_HEROES_CONTROLS: HeroesControls = Object.freeze({
  next: "Alt+Right",
  previous: "Alt+Left",
  last: "Alt+Up",
  leader: "Alt+Down",
  portraitModifier: "Ctrl",
  slots: Object.freeze([
    "Alt+1",
    "Alt+2",
    "Alt+3",
    "Alt+4",
    "Alt+5",
    "Alt+6",
    "Alt+7",
    "Alt+8",
  ]),
});

const SHORTCUT_RE =
  /^(?:(?:Ctrl|Alt|Shift)\+)+(?:[A-Z0-9]|F(?:[1-9]|1[0-2])|Left|Right|Up|Down|PageUp|PageDown|Home|End)$/;

const MODIFIER_ORDER = ["alt", "ctrl", "shift"] as const;
type Modifier = (typeof MODIFIER_ORDER)[number];

const PORTRAIT_MODIFIERS: readonly PortraitModifier[] = [
  "Ctrl",
  "Alt",
  "Shift",
  "disabled",
];

interface ParsedShortcut {
  readonly mods: ReadonlySet<Modifier>;
  /** Tecla en minúsculas (`a`, `5`, `f5`, `pageup`...). */
  readonly key: string;
}

/** `null` si el formato es inválido o repite un modificador. */
function parseShortcut(text: string): ParsedShortcut | null {
  if (!SHORTCUT_RE.test(text)) return null;
  const parts = text.split("+");
  const key = (parts.pop() as string).toLowerCase();
  const mods = new Set<Modifier>();
  for (const part of parts) {
    const mod = part.toLowerCase() as Modifier;
    if (mods.has(mod)) return null;
    mods.add(mod);
  }
  return { mods, key };
}

function canonical(p: ParsedShortcut): string {
  return [...MODIFIER_ORDER.filter((m) => p.mods.has(m)), p.key].join("+");
}

const RESERVED_CANONICAL = canonical(
  parseShortcut(HEROES_PANEL_SHORTCUT) as ParsedShortcut,
);

const NAMES: Readonly<Record<string, string>> = Object.freeze({
  next: "«Personaje siguiente»",
  previous: "«Personaje anterior»",
  last: "«Último consultado»",
  leader: "«Volver al maestro»",
});

function slotName(i: number): string {
  return `«Hueco ${i + 1}»`;
}

/**
 * Reglas exactas de «Atajos»: formato, sin modificadores repetidos, sin duplicados por forma
 * canónica (con `alt+h` ocupado), 8 huecos, `portraitModifier` válido y `last`/`leader` vacíos si
 * no vienen y su valor por defecto ya está ocupado. Mensajes de error en español.
 */
export function cleanControls(input: unknown): ParseResult<HeroesControls> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, error: "Los atajos no tienen un formato válido" };
  }
  const raw = input as Record<string, unknown>;
  const used = new Set<string>([RESERVED_CANONICAL]);

  /** Valida un atajo y lo registra como ocupado; devuelve el texto o el error. */
  const take = (value: unknown, name: string): ParseResult<string> => {
    if (typeof value !== "string") {
      return { ok: false, error: `El atajo ${name} no es válido` };
    }
    if (value === "") return { ok: true, value };
    const parsed = parseShortcut(value);
    if (parsed === null) {
      return {
        ok: false,
        error: `El atajo ${name} no es válido: usa modificadores (Ctrl, Alt, Mayús) distintos y una tecla`,
      };
    }
    const canon = canonical(parsed);
    if (canon === RESERVED_CANONICAL) {
      return {
        ok: false,
        error: `El atajo ${name} no puede ser ${HEROES_PANEL_SHORTCUT}: está reservado para abrir el panel`,
      };
    }
    if (used.has(canon)) {
      return {
        ok: false,
        error: `El atajo ${name} (${value}) ya está en uso`,
      };
    }
    used.add(canon);
    return { ok: true, value };
  };

  const next = take(
    raw.next ?? DEFAULT_HEROES_CONTROLS.next,
    NAMES.next as string,
  );
  if (!next.ok) return next;
  const previous = take(
    raw.previous ?? DEFAULT_HEROES_CONTROLS.previous,
    NAMES.previous as string,
  );
  if (!previous.ok) return previous;

  const rawSlots = raw.slots;
  if (!Array.isArray(rawSlots) || rawSlots.length !== HERO_SESSION_IDS.length) {
    return {
      ok: false,
      error: `Los atajos de hueco deben ser exactamente ${HERO_SESSION_IDS.length}`,
    };
  }
  const slots: string[] = [];
  for (let i = 0; i < rawSlots.length; i++) {
    const r = take(rawSlots[i], slotName(i));
    if (!r.ok) return r;
    slots.push(r.value);
  }

  const modifier =
    raw.portraitModifier ?? DEFAULT_HEROES_CONTROLS.portraitModifier;
  if (
    typeof modifier !== "string" ||
    !(PORTRAIT_MODIFIERS as readonly string[]).includes(modifier)
  ) {
    return {
      ok: false,
      error:
        "El modificador del retrato debe ser Ctrl, Alt, Mayús o desactivado",
    };
  }

  // `last` y `leader`: los explícitos se validan; los ausentes toman su defecto si está libre.
  let last = "";
  let leader = "";
  if (raw.last !== undefined) {
    const r = take(raw.last, NAMES.last as string);
    if (!r.ok) return r;
    last = r.value;
  }
  if (raw.leader !== undefined) {
    const r = take(raw.leader, NAMES.leader as string);
    if (!r.ok) return r;
    leader = r.value;
  }
  if (raw.last === undefined)
    last = takeDefault(used, DEFAULT_HEROES_CONTROLS.last);
  if (raw.leader === undefined) {
    leader = takeDefault(used, DEFAULT_HEROES_CONTROLS.leader);
  }

  return {
    ok: true,
    value: {
      next: next.value,
      previous: previous.value,
      last,
      leader,
      portraitModifier: modifier as PortraitModifier,
      slots,
    },
  };
}

function takeDefault(used: Set<string>, value: string): string {
  const canon = canonical(parseShortcut(value) as ParsedShortcut);
  if (used.has(canon)) return "";
  used.add(canon);
  return value;
}

const CODE_KEYS: Readonly<Record<string, string>> = Object.freeze({
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  PageUp: "pageup",
  PageDown: "pagedown",
  Home: "home",
  End: "end",
});

/** Tecla canónica (minúsculas) de `code` o, si no sirve, de `keyCode`. */
function keyOf(key: ShortcutKey): string | null {
  const code = key.code;
  const named = CODE_KEYS[code];
  if (named !== undefined) return named;
  let m = /^Key([A-Z])$/.exec(code);
  if (m) return (m[1] as string).toLowerCase();
  m = /^Digit([0-9])$/.exec(code);
  if (m) return m[1] as string;
  if (/^F(?:[1-9]|1[0-2])$/.test(code)) return code.toLowerCase();
  const kc = key.keyCode;
  if (kc === undefined) return null;
  if (kc >= 48 && kc <= 57) return String.fromCharCode(kc);
  if (kc >= 65 && kc <= 90) return String.fromCharCode(kc).toLowerCase();
  if (kc >= 112 && kc <= 123) return `f${kc - 111}`;
  switch (kc) {
    case 37:
      return "left";
    case 38:
      return "up";
    case 39:
      return "right";
    case 40:
      return "down";
    case 33:
      return "pageup";
    case 34:
      return "pagedown";
    case 35:
      return "end";
    case 36:
      return "home";
    default:
      return null;
  }
}

function matches(shortcut: string, key: string, mods: ReadonlySet<Modifier>) {
  if (shortcut === "") return false;
  const parsed = parseShortcut(shortcut);
  if (parsed === null || parsed.key !== key) return false;
  if (parsed.mods.size !== mods.size) return false;
  for (const m of mods) if (!parsed.mods.has(m)) return false;
  return true;
}

/**
 * Acción del atajo que coincide con `key` (tecla por `code`/`keyCode` y los tres modificadores
 * exactos), probando `last`, `leader`, `next`, `previous` y los huecos; el hueco va de 1 a 8.
 * `null` si no es de Héroes (la tecla sigue al juego).
 */
export function matchShortcut(
  controls: HeroesControls,
  key: ShortcutKey,
): ShortcutAction | null {
  const k = keyOf(key);
  if (k === null) return null;
  const mods = new Set<Modifier>();
  if (key.altKey) mods.add("alt");
  if (key.ctrlKey) mods.add("ctrl");
  if (key.shiftKey) mods.add("shift");
  if (matches(controls.last, k, mods)) return "last";
  if (matches(controls.leader, k, mods)) return "leader";
  if (matches(controls.next, k, mods)) return "next";
  if (matches(controls.previous, k, mods)) return "previous";
  for (let i = 0; i < controls.slots.length; i++) {
    if (matches(controls.slots[i] as string, k, mods)) return i + 1;
  }
  return null;
}

/** Enlazada y no desconectada. */
function available(row: HeroRow): boolean {
  return row.attached && row.status !== "disconnected";
}

function availableRow(
  snapshot: HeroesSnapshot,
  id: SessionId | null | undefined,
): HeroRow | null {
  if (id === null || id === undefined) return null;
  const row = snapshot.sessions.find((r) => r.id === id);
  return row !== undefined && available(row) ? row : null;
}

/**
 * Siguiente (`offset = 1`) o anterior (`-1`) sesión enlazada y no desconectada, en orden de hueco
 * y de forma circular desde `activeId`.
 */
export function cycle(
  snapshot: HeroesSnapshot,
  offset: 1 | -1,
): SessionId | null {
  const ids = snapshot.sessions.filter(available).map((r) => r.id);
  if (ids.length === 0) return null;
  const at = ids.indexOf(snapshot.activeId as SessionId);
  if (at === -1) {
    // La activa no está en la lista (desconectada o ninguna): primera o última disponible, en
    // el sentido pedido, a partir de la posición que ocupa en el orden de hueco.
    const slotOf = (id: SessionId | null) =>
      snapshot.sessions.findIndex((r) => r.id === id);
    const pos = slotOf(snapshot.activeId);
    if (pos === -1)
      return (offset === 1 ? ids[0] : ids[ids.length - 1]) as SessionId;
    const rows = snapshot.sessions;
    for (let step = 1; step <= rows.length; step++) {
      const row = rows[(pos + offset * step + rows.length * 2) % rows.length];
      if (row !== undefined && available(row)) return row.id;
    }
    return null;
  }
  return ids[(at + offset + ids.length) % ids.length] as SessionId;
}

/** Sesión del hueco `slot` (1..8) si está enlazada y no desconectada. */
export function selectSlot(
  snapshot: HeroesSnapshot,
  slot: number,
): SessionId | null {
  if (!Number.isInteger(slot) || slot < 1 || slot > HERO_SESSION_IDS.length) {
    return null;
  }
  return availableRow(snapshot, HERO_SESSION_IDS[slot - 1])?.id ?? null;
}

/** `lastConsultedId` si sigue enlazada y no desconectada. */
export function selectLast(snapshot: HeroesSnapshot): SessionId | null {
  return availableRow(snapshot, snapshot.lastConsultedId)?.id ?? null;
}

/**
 * Maestro confirmado (sprint 20), si no el previsto de `prefs.master` (por perfil y personaje),
 * si no la principal; siempre que esté enlazada y no desconectada.
 */
export function selectLeader(
  snapshot: HeroesSnapshot,
  prefs: HeroesPreferences,
  confirmedMasterId?: SessionId | null,
): SessionId | null {
  const confirmed = availableRow(snapshot, confirmedMasterId);
  if (confirmed !== null) return confirmed.id;
  const planned = prefs.master;
  if (planned !== null) {
    const row = snapshot.sessions.find(
      (r) =>
        r.profileKey === planned.profile &&
        r.character?.id === planned.character,
    );
    if (row !== undefined && available(row)) return row.id;
  }
  const primary = snapshot.sessions.find((r) => r.primary);
  return primary !== undefined && available(primary) ? primary.id : null;
}
