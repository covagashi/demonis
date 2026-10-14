import type { Cx8, Matrix6 } from "./ir";

export interface Point {
  x: number;
  y: number;
}

/** Entradas que el cliente fija en el efecto (`VisualEffectHandler.as:26-232`). */
export interface EffectInputs {
  /** nivel del hechizo (1-6) */
  level: number;
  /** grados, `atan2(destino - origen)` */
  angle: number;
  /** `Spell(spellId, level).elements` */
  params?: unknown;
  /** solo displayType 50/51 */
  cellFrom?: Point;
  cellTo?: Point;
  /** posición de la raíz (`mc._x`, `mc._y`) que fija el cliente según displayType */
  x?: number;
  y?: number;
  displayType: number;
  /** semilla de `random(n)` y `Math.random()` */
  seed: number;
}

export type EffectEvent =
  | { type: "end" }
  | { type: "remove" }
  | { type: "sound"; id: string }
  | { type: "timeout" };

export interface VisibleClip {
  /** pieza horneada: `<charId>` o `<charId>r<ratio>` (morph) */
  piece: string;
  /** matriz de mundo (espacio del contenedor del efecto, px de Flash) */
  m: Matrix6;
  /** color concatenado; ausente = identidad */
  cx?: Cx8;
  /** esta hoja es la forma de la máscara `mask` (no se pinta) */
  mask?: number;
  /** máscaras activas, de fuera adentro */
  masks?: number[];
}

export interface StepResult {
  clips: VisibleClip[];
  events: EffectEvent[];
  done: boolean;
}

export interface EffectDiagnostics {
  /** instrucciones ejecutadas */
  instructions: number;
  /** llamadas a métodos que no existen (`<objeto>.<método>`), por clave */
  unresolved: Record<string, number>;
  /** avisos (filtros, bloques cortados, etc.) */
  warnings: Record<string, number>;
}

/**
 * API del anfitrión para los ganchos: lo que hace `VisualEffectHandler` por displayType. Las rutas
 * son relativas a la raíz del efecto (`mc`), con puntos para los hijos (`""` = la propia raíz).
 */
export interface HostApi {
  /** fija una propiedad de display o una variable en el clip de la ruta */
  setProp(path: string, prop: string, value: unknown): void;
  getProp(path: string, prop: string): unknown;
  /** llama a un método de MovieClip (`attachMovie`, `gotoAndPlay`, `end`...) en el clip de la ruta */
  call(path: string, method: string, args: unknown[]): void;
}

export type HostHook = (api: HostApi) => void;

/** Corte de seguridad del cliente (`VISUAL_EFFECT_MAX_TIMER` = 20000 ms a 60 fps). */
export const MAX_STEPS = 1200;
