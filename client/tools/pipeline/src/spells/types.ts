/**
 * Contrato del sprint 09 (T2): tipos de `spells/<gfx>/meta.json`, escritos a mano desde
 * `tools/pipeline/schemas/spell-meta.schema.json` (fuente de verdad). Semántica de cada campo:
 * `src/spells/README.md`. Unidades: px de Flash; todo se reproduce a 60 fps.
 */
import type { BakedFrame, Bounds, SpecialReason } from "../sprites/types";

export type { BakedFrame, Bounds, SpecialReason };

/** Versión del formato publicado (`spells/<gfx>/meta.json`). */
export const SPELL_META_SCHEMA = 1 as const;
export const SPELL_META_FILE = "meta.json";
/** Los efectos se reproducen a 60 fps de línea de tiempo (A §0, TRIPLEFRAMERATE). */
export const SPELL_PLAY_FPS = 60 as const;
/** Corte de seguridad del cliente: `VISUAL_EFFECT_MAX_TIMER` = 20.000 ms a 60 pasos por segundo. */
export const SPELL_MAX_TICKS = 1200;

/** Clases del censo (sprint 05). */
export type SpellCls = "timeline" | "parametric" | "procedural" | "noAs";

/** Clave del símbolo de la línea de tiempo raíz del SWF. */
export const ROOT_SYMBOL = "root";
/** Exports de un efecto que el cliente pide por `displayType` (sprint 09, tabla de símbolos). */
export const SPELL_EXPORTS: readonly string[] = [
  "shoot",
  "move",
  "duplicate",
  "effect",
  "effet",
];

export type SpellEvent =
  | { f: number; type: "sound"; id: string }
  | { f: number; type: "end" }
  /** sin `scope` borra el efecto entero; con `"clip"`, un clip anidado */
  | { f: number; type: "remove"; scope?: "clip" };

/** Un símbolo horneado: la reproducción grabada del escenario por defecto (README §3). */
export interface SpellSymbol {
  /** ticks grabados (a 60 por segundo), contados desde el primer tick que dibuja o avisa */
  frames: number;
  /** tick al que se vuelve tras el último; null = el símbolo termina o se queda en el último */
  loopFrom: number | null;
  /** ticks iniciales vacíos y sin eventos que se descartaron */
  leadIn: number;
  /** [xMin, xMax, yMin, yMax] en px de Flash, respecto del (0,0) del símbolo */
  boundsPx: Bounds;
  events: SpellEvent[];
  /** length = frames */
  bakedFrames: BakedFrame[];
  /**
   * Posición, en las coordenadas de `bakedFrames`, del origen del clip que el AS mueve a
   * `cellFrom`/`cellTo`. Ausente si el símbolo no contiene el clip ancla.
   */
  anchorOffset?: [number, number];
}

/** Mismo contenido que otro símbolo del mismo efecto (no se repite la lista de frames). */
export interface SpellAlias {
  alias: string;
}

/**
 * Símbolo de un efecto con programa (procedural o paramétrico desviado): no hay frames horneados,
 * lo ejecuta la máquina de efectos (sprint 09 T3). `frames` = frames de su línea de tiempo en el
 * programa (informativo: el programa trae la línea de tiempo entera).
 */
export interface ProgramSymbol {
  program: true;
  frames: number;
}

export interface SpellMeta {
  schema: typeof SPELL_META_SCHEMA;
  /** id numérico del SWF; el nombre entero si no es numérico (`transition.swf`) */
  gfx: number | string;
  cls: SpellCls;
  /** hash del patrón de código (solo procedurales, del censo del sprint 05) */
  pattern?: string;
  sourceSha1: string;
  swfVersion: number;
  /** fps de cabecera del SWF, solo informativo */
  authorFps: number;
  playFps: typeof SPELL_PLAY_FPS;
  /** cadenas de `PARAM_STR` que lee el efecto */
  params: string[];
  /** el efecto solo lee `cellFrom`/`cellTo` para mover un clip a esa celda */
  anchor?: "cellFrom" | "cellTo";
  /**
   * El runtime debe ejecutar el programa: el horneado es solo el escenario por defecto. Motivos: el
   * paramétrico lee sus parámetros de otro modo (rotación por `angle`, escala por `level`, dos
   * celdas...; T2) o el horneado es aproximado (`special` o `randomized`; T5). Con `anchor`, el
   * ancla describe solo el horneado.
   */
  needsProgram?: true;
  /** la reproducción usa tiradas (`random`) fijadas a 0 en el horneado */
  randomized?: true;
  special: boolean;
  specialReasons?: SpecialReason[];
  /** ficheros `atlas-<n>.json` de la carpeta, en orden */
  atlases: string[];
  /**
   * Procedural: solo `ProgramSymbol` (la raíz y los exports `shoot`, `move`, `duplicate`,
   * `effect`, `effet` que existan). Con `needsProgram`: los símbolos horneados del escenario por
   * defecto, además del programa.
   */
  symbols: Record<string, SpellSymbol | SpellAlias | ProgramSymbol>;
  /** nombre del fichero del programa (`program.json`): procedurales y `needsProgram` */
  program?: string;
}

export type SpellWarningCode =
  | "ignoredExport"
  | "bakeCap"
  | "arakneEmpty"
  | "filterIgnored"
  | "labelMissing"
  | "gotoOutOfRange"
  | "ignoredCall"
  | "clipRemoved"
  | "divertedToProcedural"
  /** horneado aproximado (`special` o `randomized`): el efecto lleva también su programa (T5) */
  | "approximateBake"
  | "oversizedTexture"
  | "emptySymbol"
  /** hojas del programa que arakne dibuja vacías (morph vacíos incluidos) */
  | "emptyPiece"
  /** `attachMovie` de un nombre que no es un export del SWF (no hace nada en Flash) */
  | "unresolvedAttach"
  /** colocaciones con filtros (SWF 8+): el programa los marca, el pintado no los aplica */
  | "programFilters";

export interface SpellWarning {
  code: SpellWarningCode;
  /** ruta relativa a RC */
  file: string;
  symbol?: string;
  detail: string;
}

export function isAlias(
  s: SpellSymbol | SpellAlias | ProgramSymbol,
): s is SpellAlias {
  return "alias" in s;
}

export function isProgramSymbol(
  s: SpellSymbol | SpellAlias | ProgramSymbol,
): s is ProgramSymbol {
  return "program" in s;
}

/** Nombre del fichero del programa dentro de `spells/<gfx>/`. */
export const SPELL_PROGRAM_FILE = "program.json";
