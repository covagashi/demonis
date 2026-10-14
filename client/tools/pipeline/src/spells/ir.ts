/**
 * IR de los efectos procedurales (sprint 09 T1, spike). Contrato: `schemas/effect-program.schema.json`
 * y `docs/adr/0001-maquina-de-efectos.md`. T3 lo escribe en `OUT/spells/<gfx>/program.json`; T4 lo
 * ejecuta en `packages/effects-vm` (que copia estos tipos: no puede importar `tools/pipeline`).
 *
 * El programa describe el SWF entero como lo necesita una reproducción AVM1: las líneas de tiempo
 * (etiquetas de display por frame, en orden de etiqueta), el código ya decodificado (pool de constantes
 * resuelto, saltos como índices de instrucción) y las hojas que se pintan (formas, morph por ratio,
 * texto), que el pipeline hornea como piezas igual que el modo `parts` del sprint 08.
 */

export type Matrix6 = [number, number, number, number, number, number];

/** [rm, gm, bm, am, ra, ga, ba, aa]: multiplicadores en unidades (1 = identidad) y sumas en 0..255. */
export type Cx8 = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

/** Valor literal de `Push`. `{undef}` y `{reg}` porque JSON no tiene `undefined`. */
export type PushValue =
  | string
  | number
  | boolean
  | null
  | { undef: true }
  | { reg: number };

/** Opcodes sin argumentos del subconjunto (A §6.3) y alguno más barato de cubrir. */
export type SimpleOp =
  | "Add"
  | "Add2"
  | "And"
  | "BitAnd"
  | "BitOr"
  | "BitXor"
  | "BitLShift"
  | "BitRShift"
  | "BitURShift"
  | "CallFunction"
  | "CallMethod"
  | "Decrement"
  | "DefineLocal"
  | "Delete"
  | "Delete2"
  | "DefineLocal2"
  | "Divide"
  | "Equals"
  | "Equals2"
  | "GetMember"
  | "GetProperty"
  | "GetVariable"
  | "Greater"
  | "Increment"
  | "Less"
  | "Less2"
  | "Modulo"
  | "Multiply"
  | "NextFrame"
  | "Not"
  | "Or"
  | "Play"
  | "Pop"
  | "PrevFrame"
  | "PushDuplicate"
  | "RandomNumber"
  | "RemoveSprite"
  | "Return"
  | "SetMember"
  | "SetProperty"
  | "SetVariable"
  | "StackSwap"
  | "Stop"
  | "StrictEquals"
  | "Subtract"
  | "ToInteger"
  | "ToNumber"
  | "ToString"
  | "Trace"
  | "TypeOf";

export type Instr =
  | { op: SimpleOp }
  | { op: "Push"; a: PushValue[] }
  /** salto a la instrucción `t` del mismo bloque (`t = ops.length` = fin del bloque) */
  | { op: "If" | "Jump"; t: number }
  /** frame 0-based */
  | { op: "GotoFrame"; f: number }
  | { op: "GotoFrame2"; play: boolean; bias: number }
  | { op: "GoToLabel"; l: string }
  | { op: "StoreRegister"; r: number }
  /** índice en `functions` */
  | { op: "DefineFunction" | "DefineFunction2"; fn: number };

export interface FunctionIR {
  name: string;
  /** DefineFunction: `r = 0`; DefineFunction2: registro del parámetro (0 = variable local) */
  params: { name: string; r: number }[];
  /** número de registros (DefineFunction2); 4 en DefineFunction */
  regs: number;
  /** flags de DefineFunction2 (preload/suppress); 0 en DefineFunction */
  flags: number;
  /** índice en `blocks` */
  body: number;
}

export type ClipEventName =
  | "load"
  | "enterFrame"
  | "unload"
  | "mouseMove"
  | "mouseDown"
  | "mouseUp"
  | "keyDown"
  | "keyUp"
  | "data"
  | "initialize"
  | "press"
  | "release"
  | "releaseOutside"
  | "rollOver"
  | "rollOut"
  | "dragOver"
  | "dragOut"
  | "keyPress"
  | "construct";

export interface ClipEventIR {
  on: ClipEventName[];
  /** índice en `blocks` */
  b: number;
}

/** Datos comunes de colocación (lo que trae la etiqueta). */
export interface PlaceFields {
  m?: Matrix6;
  cx?: Cx8;
  ratio?: number;
  name?: string;
  /** máscara de Flash: tapa las profundidades hasta `clip` */
  clip?: number;
  /** filtros (SWF 8+): no se representan, la máquina avisa */
  filters?: true;
  blend?: number;
}

export type FrameOp =
  /** PlaceObject nuevo (o reemplazo de carácter, `replace`): instancia nueva con id `pid` */
  | ({
      t: "place";
      d: number;
      c: number;
      pid: number;
      replace?: true;
      ev?: ClipEventIR[];
    } & PlaceFields)
  /** PlaceObject con `move` y sin carácter: actualiza la instancia de esa profundidad */
  | ({ t: "modify"; d: number } & PlaceFields)
  | { t: "remove"; d: number }
  /** DoAction: índice en `blocks` */
  | { t: "do"; b: number };

export interface SpriteIR {
  /** frames declarados */
  frames: number;
  /** etiqueta -> frame 0-based */
  labels: Record<string, number>;
  /** `timeline[f]` = etiquetas del frame f en orden de aparición */
  timeline: FrameOp[][];
}

export type LeafKind = "shape" | "morph" | "text" | "button" | "bitmap";

export interface LeafIR {
  kind: LeafKind;
  /** límites en px de Flash [xmin, xmax, ymin, ymax] (para `_width`, `_height`) */
  bounds: [number, number, number, number];
}

export interface EffectProgram {
  schema: 1;
  /** nombre del SWF sin extensión */
  gfx: string;
  swfVersion: number;
  /** SWF <= 6: identificadores sin distinguir mayúsculas */
  caseInsensitive: boolean;
  /** fps del autor (60 en todos los efectos) */
  fps: number;
  /** línea de tiempo raíz (carácter 0) */
  root: SpriteIR;
  /** sprites por id de carácter */
  sprites: Record<string, SpriteIR>;
  /** hojas pintables por id de carácter */
  leaves: Record<string, LeafIR>;
  /** exports del SWF (`attachMovie`): nombre -> id de carácter */
  exports: Record<string, number>;
  blocks: Instr[][];
  functions: FunctionIR[];
}
