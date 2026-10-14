/**
 * `@dc/effects-vm`: máquina de efectos de los hechizos procedurales (sprint 09 T4, ADR 0001).
 * TS puro: sin DOM, Pixi, React, Electron ni `node:*`; no importa nada del proyecto.
 */

export type * from "./ir";
export { mulberry32 } from "./rng";
export {
  type EffectDiagnostics,
  type EffectEvent,
  type EffectInputs,
  type HostApi,
  type HostHook,
  MAX_STEPS,
  type Point,
  type StepResult,
  type VisibleClip,
} from "./types";
export { createEffect, Effect } from "./vm";
