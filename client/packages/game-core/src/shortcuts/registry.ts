/**
 * Registro de acciones con atajo (sprint 30, T4). Defectos de la distribución 3 de `SSK`
 * (`lang/es/shortcuts.json`, teclado inglés de EE. UU.) traducidos a teclas canónicas, más las
 * decisiones del orquestador: `openOptions` = `O`, `openJobs` = `J`, `replyLastWhisper` = `R`,
 * `passTurn` = `F1` con `Space` alternativo y `mergeRune` = `Enter`. Sin DOM.
 */

/** Combinación de teclas: `key` es la tecla canónica de `canonicalKey`. */
export interface Binding {
  readonly key: string;
  readonly ctrl: boolean;
  readonly shift: boolean;
  readonly alt: boolean;
}

export type Context =
  | "world"
  | "chatInput"
  | "dialog"
  | "codePad"
  | "fm"
  | "all";

export type ShortcutCategory =
  | "others"
  | "chat"
  | "quickBar"
  | "interface"
  | "menus"
  | "fight"
  | "code"
  | "forge";

export interface ShortcutPair {
  readonly main: Binding | null;
  readonly alt: Binding | null;
}

/** Atajos vigentes por acción (forma de `settings.shortcuts`). */
export type ShortcutBindings = Readonly<Record<string, ShortcutPair>>;

export interface ShortcutDef {
  readonly id: string;
  readonly category: ShortcutCategory;
  readonly defaults: ShortcutPair;
  readonly context: Context;
  /** Dispara con el foco en un campo de texto. */
  readonly whileTyping: boolean;
  /** No editable (ni cambiar ni vaciar). */
  readonly fixed: boolean;
  /** Acción de «mantener»: recibe también el `keyup`. */
  readonly hold: boolean;
  /** Solo tiene sentido en pelea (lo comprueba el consumidor). */
  readonly fightOnly: boolean;
  /** Clave de `SH` en el lang de Ankama; ausente en las acciones nuevas o ampliadas. */
  readonly flashId?: string;
}

/** `bd("Digit5", "s")`: modificadores `c` Ctrl, `s` Mayús, `a` Alt. */
function bd(key: string, mods = ""): Binding {
  return {
    key,
    ctrl: mods.includes("c"),
    shift: mods.includes("s"),
    alt: mods.includes("a"),
  };
}

interface Spec {
  readonly id: string;
  readonly category: ShortcutCategory;
  readonly main?: Binding | null;
  readonly alt?: Binding | null;
  readonly context: Context;
  readonly whileTyping: boolean;
  readonly fixed?: boolean;
  readonly hold?: boolean;
  readonly fightOnly?: boolean;
  readonly flashId?: string;
}

function make(spec: Spec): ShortcutDef {
  const action: ShortcutDef = {
    id: spec.id,
    category: spec.category,
    defaults: Object.freeze({ main: spec.main ?? null, alt: spec.alt ?? null }),
    context: spec.context,
    whileTyping: spec.whileTyping,
    fixed: spec.fixed ?? false,
    hold: spec.hold ?? false,
    fightOnly: spec.fightOnly ?? false,
    ...(spec.flashId === undefined ? {} : { flashId: spec.flashId }),
  };
  return Object.freeze(action);
}

const QUICK_DIGITS = [
  "Digit1",
  "Digit2",
  "Digit3",
  "Digit4",
  "Digit5",
  "Digit6",
  "Digit7",
  "Digit8",
  "Digit9",
  "Digit0",
] as const;

function quickSlots(): Spec[] {
  const out: Spec[] = [];
  for (let i = 0; i < 20; i++) {
    const col = i % 10;
    const ctrl = i >= 10;
    // `SH1`..`SH7` y `SH8`..`SH14` (Ctrl) existen en el lang; el resto es ampliación.
    const flashN = col < 7 ? (ctrl ? 8 + col : 1 + col) : null;
    out.push({
      id: `quickSlot${i + 1}`,
      category: "quickBar",
      main: bd(QUICK_DIGITS[col] as string, ctrl ? "c" : ""),
      context: "world",
      whileTyping: false,
      ...(flashN === null ? {} : { flashId: `SH${flashN}` }),
    });
  }
  return out;
}

/**
 * Huecos de la barra móvil (sprint 51): `MOVABLEBAR_SH0`..`MOVABLEBAR_SH15`. Sin tecla por
 * defecto: las `Mayús+1..9` que trae el lang chocan con los conmutadores de interfaz.
 */
export const MOVABLE_BAR_MAX = 16;

function movableSlots(): Spec[] {
  return Array.from({ length: MOVABLE_BAR_MAX }, (_, i) => ({
    id: `movableSlot${i + 1}`,
    category: "quickBar" as const,
    context: "world" as const,
    whileTyping: false,
    flashId: `MOVABLEBAR_SH${i}`,
  }));
}

const SPECS: readonly Spec[] = [
  // Otros
  {
    id: "escape",
    category: "others",
    main: bd("Escape"),
    context: "all",
    whileTyping: true,
    fixed: true,
    flashId: "ESCAPE",
  },
  {
    id: "acceptDialog",
    category: "others",
    main: bd("Enter"),
    context: "dialog",
    whileTyping: true,
    fixed: true,
    flashId: "ACCEPT_CURRENT_DIALOG",
  },
  {
    id: "showTriggers",
    category: "others",
    main: bd("A"),
    context: "world",
    whileTyping: false,
    flashId: "SHOWTRIGGERS",
  },
  {
    id: "monsterTooltips",
    category: "others",
    main: bd("Z"),
    context: "world",
    whileTyping: false,
    hold: true,
    flashId: "SHOWMONSTERSTOOLTIP",
  },
  {
    id: "hideSprites",
    category: "others",
    main: bd("E"),
    context: "world",
    whileTyping: false,
    hold: true,
    flashId: "HIDESPRITES",
  },
  {
    id: "mounting",
    category: "others",
    main: bd("D", "s"),
    context: "world",
    whileTyping: false,
    flashId: "MOUNTING",
  },
  {
    id: "fullscreen",
    category: "others",
    main: bd("F", "c"),
    context: "all",
    whileTyping: true,
    flashId: "FULLSCREEN",
  },
  // Chat
  {
    id: "chatSend",
    category: "chat",
    main: bd("Enter"),
    context: "chatInput",
    whileTyping: true,
    fixed: true,
    flashId: "SEND_CHAT_MSG",
  },
  {
    id: "chatTeam",
    category: "chat",
    main: bd("Enter", "s"),
    context: "chatInput",
    whileTyping: true,
    flashId: "TEAM_MESSAGE",
  },
  {
    id: "chatGuild",
    category: "chat",
    main: bd("Enter", "c"),
    context: "chatInput",
    whileTyping: true,
    flashId: "GUILD_MESSAGE",
  },
  {
    id: "chatHistoryUp",
    category: "chat",
    main: bd("ArrowUp"),
    context: "chatInput",
    whileTyping: true,
    flashId: "HISTORY_UP",
  },
  {
    id: "chatHistoryDown",
    category: "chat",
    main: bd("ArrowDown"),
    context: "chatInput",
    whileTyping: true,
    flashId: "HISTORY_DOWN",
  },
  {
    id: "whisperHistoryUp",
    category: "chat",
    main: bd("ArrowUp", "s"),
    alt: bd("PageUp"),
    context: "chatInput",
    whileTyping: true,
    flashId: "WHISPER_HISTORY_UP",
  },
  {
    id: "whisperHistoryDown",
    category: "chat",
    main: bd("ArrowDown", "s"),
    alt: bd("PageDown"),
    context: "chatInput",
    whileTyping: true,
    flashId: "WHISPER_HISTORY_DOWN",
  },
  {
    id: "autocomplete",
    category: "chat",
    main: bd("ArrowRight", "c"),
    // Sprint 51 (H33): el tabulador como alternativo.
    alt: bd("Tab"),
    context: "chatInput",
    whileTyping: true,
    flashId: "AUTOCOMPLETE",
  },
  // Sprint 54 (T5): `Intro` abre el chat (plegado por defecto) y enfoca la entrada.
  {
    id: "focusChat",
    category: "chat",
    main: bd("Enter"),
    context: "world",
    whileTyping: false,
  },
  {
    id: "replyLastWhisper",
    category: "chat",
    main: bd("R"),
    context: "world",
    whileTyping: false,
  },
  // Interfaz
  {
    id: "chatMinimize",
    category: "interface",
    main: bd("NumpadSubtract"),
    context: "world",
    whileTyping: false,
    flashId: "MINI",
  },
  {
    id: "chatMaximize",
    category: "interface",
    main: bd("NumpadAdd"),
    context: "world",
    whileTyping: false,
    flashId: "MAXI",
  },
  {
    id: "toggleGrid",
    category: "interface",
    main: bd("Digit5", "s"),
    context: "world",
    whileTyping: false,
    flashId: "GRID",
  },
  {
    id: "toggleCoords",
    category: "interface",
    main: bd("Digit7", "s"),
    context: "world",
    whileTyping: false,
    flashId: "COORDS",
  },
  {
    id: "toggleTransparency",
    category: "interface",
    main: bd("Digit2", "s"),
    context: "world",
    whileTyping: false,
    flashId: "TRANSPARENCY",
  },
  {
    id: "toggleBuffs",
    category: "interface",
    main: bd("Digit6", "s"),
    context: "world",
    whileTyping: false,
    flashId: "BUFF",
  },
  {
    id: "toggleTurnIllustration",
    category: "interface",
    main: bd("Digit1", "s"),
    context: "world",
    whileTyping: false,
    flashId: "STRINGCOURSE",
  },
  {
    id: "toggleSpriteInfos",
    category: "interface",
    main: bd("Digit3", "s"),
    context: "world",
    whileTyping: false,
    flashId: "SPRITEINFOS",
  },
  {
    id: "toggleFightInfos",
    category: "interface",
    main: bd("I", "c"),
    context: "all",
    whileTyping: true,
    flashId: "TOGGLE_FIGHT_INFOS",
  },
  // Barra rápida
  ...quickSlots(),
  {
    id: "quickBarSwap",
    category: "quickBar",
    main: bd("IntlBackslash"),
    context: "world",
    whileTyping: false,
    flashId: "SWAP",
  },
  // Sprint 54 (T3): rueda de hechizos; solo actúa con el ajuste `display.spellWheel`. Sin tecla por
  // defecto: `W` es de Amigos (`openFriends`) y el resto de letras libres no tienen mnemónico.
  {
    id: "toggleSpellWheel",
    category: "quickBar",
    context: "world",
    whileTyping: false,
  },
  // Sprint 54 (T6): abre y cierra el minimapa bajo el nombre del mapa (`MapTitle`).
  {
    id: "toggleMinimap",
    category: "interface",
    main: bd("N"),
    context: "world",
    whileTyping: false,
  },
  {
    id: "toggleMovableBar",
    category: "quickBar",
    main: bd("Digit4", "s"),
    context: "world",
    whileTyping: false,
    flashId: "MOVABLEBAR",
  },
  // Sprint 65 (T3): despliega o pliega la isla de objetos rápidos fuera de combate.
  {
    id: "toggleQuickItems",
    category: "quickBar",
    main: bd("O", "a"),
    context: "world",
    whileTyping: false,
  },
  ...movableSlots(),
  // Menús
  {
    id: "openInventory",
    category: "menus",
    main: bd("I"),
    context: "world",
    whileTyping: false,
    flashId: "INVENTORY",
  },
  {
    id: "openCharacteristics",
    category: "menus",
    main: bd("C"),
    context: "world",
    whileTyping: false,
    flashId: "CHARAC",
  },
  {
    id: "openSpells",
    category: "menus",
    main: bd("S"),
    context: "world",
    whileTyping: false,
    flashId: "SPELLS",
  },
  {
    id: "openQuests",
    category: "menus",
    main: bd("Q"),
    context: "world",
    whileTyping: false,
    flashId: "QUESTS",
  },
  {
    id: "openWorldMap",
    category: "menus",
    main: bd("M"),
    context: "world",
    whileTyping: false,
    flashId: "MAP",
  },
  {
    id: "openFriends",
    category: "menus",
    main: bd("F"),
    context: "world",
    whileTyping: false,
    flashId: "FRIENDS",
  },
  {
    id: "openGuild",
    category: "menus",
    main: bd("G"),
    context: "world",
    whileTyping: false,
    flashId: "GUILD",
  },
  {
    id: "openMount",
    category: "menus",
    main: bd("D"),
    context: "world",
    whileTyping: false,
    flashId: "MOUNT",
  },
  {
    id: "openJobs",
    category: "menus",
    main: bd("J"),
    context: "world",
    whileTyping: false,
  },
  {
    id: "openConsole",
    category: "menus",
    main: bd("Backquote", "c"),
    context: "all",
    whileTyping: true,
    flashId: "CONSOLE",
  },
  {
    id: "openOptions",
    category: "menus",
    main: bd("O"),
    context: "world",
    whileTyping: false,
  },
  // Combate
  {
    id: "passTurn",
    category: "fight",
    main: bd("F1"),
    alt: bd("Space"),
    context: "world",
    whileTyping: true,
    fightOnly: true,
    flashId: "NEXTTURN",
  },
  {
    id: "weaponAttack",
    category: "fight",
    main: bd("Backquote"),
    context: "world",
    whileTyping: false,
    fightOnly: true,
    flashId: "SH0",
  },
  {
    // Sprint 34 (T3): sin tecla por defecto, el jugador la asigna en Opciones > Atajos.
    id: "toggleTactic",
    category: "fight",
    context: "world",
    whileTyping: false,
    fightOnly: true,
  },
  {
    id: "showCell",
    category: "fight",
    context: "world",
    whileTyping: false,
    fightOnly: true,
    flashId: "SHOW_CELL",
  },
  // Código de puerta
  {
    id: "codeNext",
    category: "code",
    main: bd("ArrowRight"),
    context: "codePad",
    whileTyping: true,
    flashId: "CODE_NEXT",
  },
  {
    id: "codePrevious",
    category: "code",
    main: bd("ArrowLeft"),
    context: "codePad",
    whileTyping: true,
    flashId: "CODE_PREVIOUS",
  },
  {
    id: "codeClear",
    category: "code",
    main: bd("Space"),
    alt: bd("Delete"),
    context: "codePad",
    whileTyping: true,
    flashId: "CODE_CLEAR",
  },
  // Forjamagia
  // `Enter` ampliado: el lang no trae tecla para `MERGE_RUNE`, pero el taller del sprint 26 fusionaba
  // con `Enter` y se conserva (revisión final del sprint 30). No choca: `fm` no solapa con `dialog` ni
  // con `chatInput`, y el consumidor solo fusiona con el foco dentro del taller.
  {
    id: "mergeRune",
    category: "forge",
    main: bd("Enter"),
    context: "fm",
    whileTyping: false,
    flashId: "MERGE_RUNE",
  },
];

/** Lista inmutable de las acciones con atajo. */
export const SHORTCUT_ACTIONS: readonly ShortcutDef[] = Object.freeze(
  SPECS.map(make),
);

/** Atajos por defecto de todas las acciones del registro. */
export const DEFAULT_SHORTCUTS: ShortcutBindings = Object.freeze(
  Object.fromEntries(SHORTCUT_ACTIONS.map((a) => [a.id, a.defaults])),
);
