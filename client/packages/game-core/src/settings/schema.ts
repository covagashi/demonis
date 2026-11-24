/**
 * Ajustes del usuario (sprint 30, T3): forma de `SettingsV1`, defectos y especificación de cada
 * clave. Son globales: ninguno depende de la sesión. Sin DOM.
 */

import type { SelfCastKey } from "../fight/settings";
import { DEFAULT_SHORTCUTS, type ShortcutBindings } from "../shortcuts/index";

export interface GeneralSettings {
  language: "es" | "fr";
  confirmDropItem: boolean;
  confirmUnknownRecipe: boolean;
  ignoreFastClicks: boolean;
}

/** Niveles gráficos (sprint 38, T2); `custom` si se tocó un ajuste suelto. `graphics.ts`. */
export type GraphicsQuality = "auto" | "low" | "medium" | "high" | "custom";

export interface DisplaySettings {
  /** `"auto"` o un factor de 0.75 a 2 en pasos de 0.05. */
  uiScale: "auto" | number;
  /** 0 = sin límite. */
  fpsCap: 30 | 60 | 0;
  showGrid: boolean;
  showCoords: boolean;
  transparentPlayers: boolean;
  showAllMonsters: boolean;
  dayNight: boolean;
  /** Sprint 38: `auto` hasta la primera medida de fps, que elige `low`, `medium` o `high`. */
  quality: GraphicsQuality;
  /** Resolución interna del lienzo del mundo respecto a la de la pantalla. */
  renderScale: 0.5 | 0.75 | 1;
  /** Objetos animados del decorado (agua, antorchas...). */
  decorAnimations: boolean;
  /** Techo de la caché de texturas del mundo, en MB (los sprites usan la mitad). */
  textureMemory: 128 | 256 | 512;
  /** Aviso de WebGL por software ya cerrado (sin control en la UI). */
  softwareWarned: boolean;
  /** Barra móvil de accesos rápidos (`MovableBar` del Flash, sprint 51). */
  movableBar: boolean;
  /** Huecos de la barra móvil, 0 a 16 (`MovableBarSize`; el Flash empieza con 5). */
  movableBarSize: number;
  /** Barra de objetos de bonificación (`Buff` del Flash, sprint 53; por defecto visible). */
  buffBar: boolean;
  /** Rueda de hechizos con la tecla `toggleSpellWheel` (sprint 54; apagada por defecto). */
  spellWheel: boolean;
  /** Chat plegado (sprint 54, T5): solo el registro suelto y el contador; abierto, el panel. */
  chatFolded: boolean;
  /** Minimapa abierto bajo el nombre del mapa (sprint 54, T6; tecla `N`). */
  minimapOpen: boolean;
  /** Aviso con el nombre y las acciones sobre lo que señala el ratón (sprint 54, T5). */
  contextHints: boolean;
  /**
   * Teclas de atajo siempre a la vista en la columna, la barra y el nombre del mapa (sprint 63, T4).
   * Apagado: solo en el aviso al pasar el ratón o mientras se mantiene `Alt`; nunca en táctil.
   */
  keyLabels: boolean;
  /**
   * Disposición (sprint 55, T1): `"auto"` la detecta por el puntero y el tamaño de la pantalla; el
   * resto la fuerza. Sin control en Opciones por ahora (lo lleva la T6); también `?device=`.
   */
  device: "auto" | "desktop" | "tablet" | "phone";
}

export interface CombatSettings {
  fightAnimations: boolean;
  /** Sprint 38: efectos de los hechizos (sin ellos, el lanzamiento y los números siguen). */
  spellEffects: boolean;
  /** 0 = nunca; N = pasar a modo criaturas con N luchadores o más. */
  creaturesMode: number;
  hideFightResult: boolean;
  lightEndFight: boolean;
  /** Modo táctico con baldosas de color por subárea (`ColorfulTactic` del Flash). */
  colorfulTactic: boolean;
  hideLevelPopup: boolean;
  showMoveRange: boolean;
  highlightTargets: boolean;
  turnStartSound: boolean;
  chatFightInfo: boolean;
  selfCastKey: SelfCastKey;
  /** Ilustración de quien empieza turno (`StringCourse` del Flash, sprint 51). */
  turnIllustration: boolean;
}

export interface ChatSettings {
  timestamps: boolean;
  censorship: boolean;
  /** Opacidad del chat flotante, entero de 20 a 100. */
  opacity: number;
  /** Aviso de «el general sigue visible» ya enseñado (sin control en la UI). */
  generalWarned: boolean;
  /** Bocadillos sobre quien habla en el canal del mapa (sprint 51, maqueta v13). */
  bubbles: boolean;
}

export interface AudioSettings {
  master: number;
  music: number;
  sfx: number;
  ambient: number;
  ui: number;
  muteMusic: boolean;
  muteSounds: boolean;
  muteWhenUnfocused: boolean;
}

export interface SettingsV1 {
  version: 1;
  general: GeneralSettings;
  display: DisplaySettings;
  combat: CombatSettings;
  chat: ChatSettings;
  audio: AudioSettings;
  shortcuts: ShortcutBindings;
  /** Cuenta recordada del login: la gestiona `shell/settings.ts`; aquí solo se tolera. */
  rememberedAccount: string | null;
}

export const DEFAULT_SETTINGS: SettingsV1 = Object.freeze({
  version: 1,
  general: Object.freeze({
    language: "es",
    confirmDropItem: true,
    confirmUnknownRecipe: true,
    ignoreFastClicks: true,
  }),
  display: Object.freeze({
    uiScale: "auto",
    fpsCap: 60,
    showGrid: false,
    showCoords: true,
    transparentPlayers: false,
    showAllMonsters: false,
    dayNight: true,
    quality: "auto",
    renderScale: 1,
    decorAnimations: true,
    textureMemory: 256,
    softwareWarned: false,
    movableBar: false,
    movableBarSize: 5,
    buffBar: true,
    spellWheel: false,
    chatFolded: true,
    minimapOpen: false,
    contextHints: true,
    keyLabels: false,
    device: "auto",
  }),
  combat: Object.freeze({
    fightAnimations: true,
    spellEffects: true,
    creaturesMode: 0,
    hideFightResult: false,
    lightEndFight: false,
    colorfulTactic: false,
    hideLevelPopup: false,
    showMoveRange: true,
    highlightTargets: true,
    turnStartSound: true,
    chatFightInfo: true,
    selfCastKey: "Alt",
    turnIllustration: true,
  }),
  chat: Object.freeze({
    timestamps: false,
    // `CensorshipFilter: true` en los defectos del Flash (`OptionsManager.as:6`).
    censorship: true,
    opacity: 70,
    generalWarned: false,
    bubbles: true,
  }),
  audio: Object.freeze({
    master: 80,
    music: 60,
    sfx: 80,
    ambient: 60,
    ui: 70,
    muteMusic: false,
    muteSounds: false,
    muteWhenUnfocused: false,
  }),
  shortcuts: DEFAULT_SHORTCUTS,
  rememberedAccount: null,
});

export type SettingsSection =
  | "general"
  | "display"
  | "combat"
  | "chat"
  | "audio"
  | "shortcuts";

type Check = (v: unknown) => boolean;

const bool: Check = (v) => typeof v === "boolean";
const intIn =
  (min: number, max: number): Check =>
  (v) =>
    typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const oneOf =
  (...options: readonly unknown[]): Check =>
  (v) =>
    options.includes(v);

const uiScale: Check = (v) =>
  v === "auto" ||
  (typeof v === "number" &&
    Number.isFinite(v) &&
    v >= 0.75 &&
    v <= 2 &&
    Math.abs(v * 20 - Math.round(v * 20)) < 1e-9);

/** Validador de cada clave escalar de las secciones (todas menos `shortcuts`). */
export const SCALAR_CHECKS: Readonly<
  Record<Exclude<SettingsSection, "shortcuts">, Readonly<Record<string, Check>>>
> = {
  general: {
    language: oneOf("es", "fr"),
    confirmDropItem: bool,
    confirmUnknownRecipe: bool,
    ignoreFastClicks: bool,
  },
  display: {
    uiScale,
    fpsCap: oneOf(30, 60, 0),
    showGrid: bool,
    showCoords: bool,
    transparentPlayers: bool,
    showAllMonsters: bool,
    dayNight: bool,
    quality: oneOf("auto", "low", "medium", "high", "custom"),
    renderScale: oneOf(0.5, 0.75, 1),
    decorAnimations: bool,
    textureMemory: oneOf(128, 256, 512),
    softwareWarned: bool,
    movableBar: bool,
    movableBarSize: intIn(0, 16),
    buffBar: bool,
    spellWheel: bool,
    chatFolded: bool,
    minimapOpen: bool,
    contextHints: bool,
    keyLabels: bool,
    device: oneOf("auto", "desktop", "tablet", "phone"),
  },
  combat: {
    fightAnimations: bool,
    spellEffects: bool,
    creaturesMode: intIn(0, 64),
    hideFightResult: bool,
    lightEndFight: bool,
    colorfulTactic: bool,
    hideLevelPopup: bool,
    showMoveRange: bool,
    highlightTargets: bool,
    turnStartSound: bool,
    chatFightInfo: bool,
    selfCastKey: oneOf("Alt", "Control", "Shift"),
    turnIllustration: bool,
  },
  chat: {
    timestamps: bool,
    censorship: bool,
    opacity: intIn(20, 100),
    generalWarned: bool,
    bubbles: bool,
  },
  audio: {
    master: intIn(0, 100),
    music: intIn(0, 100),
    sfx: intIn(0, 100),
    ambient: intIn(0, 100),
    ui: intIn(0, 100),
    muteMusic: bool,
    muteSounds: bool,
    muteWhenUnfocused: bool,
  },
};

/** Rutas `seccion.clave` de los ajustes escalares, tipadas. */
export type ScalarSettingPath = {
  [S in Exclude<
    SettingsSection,
    "shortcuts"
  >]: `${S}.${keyof SettingsV1[S] & string}`;
}[Exclude<SettingsSection, "shortcuts">];

export type SettingPath =
  | ScalarSettingPath
  | "shortcuts"
  | `shortcuts.${string}`
  | "rememberedAccount";

export type SettingValue<P extends string> = P extends "shortcuts"
  ? SettingsV1["shortcuts"]
  : P extends `shortcuts.${string}`
    ? SettingsV1["shortcuts"][string]
    : P extends "rememberedAccount"
      ? string | null
      : P extends `${infer S}.${infer K}`
        ? S extends Exclude<SettingsSection, "shortcuts">
          ? K extends keyof SettingsV1[S]
            ? SettingsV1[S][K]
            : never
          : never
        : never;
