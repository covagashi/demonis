/**
 * Vista de runtime de los efectos de hechizo del sprint 09 (`assets-out/spells/<gfx>/`, C6;
 * ampliación de C6 del sprint 18, T1). La produce `adaptSpellFxMeta` (`adapters/sprint09.ts`, T3),
 * único sitio que conoce el JSON del pipeline (`tools/pipeline/schemas/spell-meta.schema.json`).
 */

import type { Texture } from "pixi.js";

/** Animaciones con nombre que usa `VisualEffectHandler` por `displayType`. */
export type SpellFxSymbolName = "root" | "move" | "shoot" | "duplicate";

/** Frame horneado: textura `f<n>` del atlas y posición del (0,0) del símbolo en ella (px de Flash). */
export interface SpellFxFrame {
  tex: string;
  origin: readonly [number, number];
}

/**
 * Evento de un frame horneado. `end` (impacto), `sound` (con `soundId`) y `remove` vienen del
 * pipeline; `stop` lo añade el adaptador en el último frame de un símbolo sin bucle
 * (`loopFrom === null`): el clip se queda parado y la vista lo quita.
 */
export interface SpellFxEvent {
  frame: number;
  type: "end" | "sound" | "remove" | "stop";
  soundId?: string;
}

/** Símbolo horneado (escenario por defecto del sprint 09). */
export interface SpellFxBakedSymbol {
  kind: "baked";
  frames: number;
  /** Frame al que vuelve al acabar; `null` = se para. */
  loopFrom: number | null;
  /** Ticks vacíos descartados al principio. */
  leadIn: number;
  /** `[x, y, ancho, alto]` en px de Flash. */
  boundsPx: readonly [number, number, number, number];
  anchorOffset: readonly [number, number] | null;
  bakedFrames: readonly SpellFxFrame[];
  events: readonly SpellFxEvent[];
}

/** Símbolo de un procedural: lo ejecuta `effects-vm` con el programa; sin frames horneados. */
export interface SpellFxProgramSymbol {
  kind: "program";
  frames: number;
}

export type SpellFxSymbol = SpellFxBakedSymbol | SpellFxProgramSymbol;

/**
 * `program.json` sin interpretar (`EffectProgram` schema 1 de `effects-vm`). `assets-runtime` no
 * puede importar `effects-vm` (dependency-cruiser), así que el tipo es opaco y `@dc/world` lo
 * convierte a `EffectProgram` en un único sitio (T4, `fight/SpellFxPlayer.ts`).
 */
export interface SpellFxProgram {
  readonly schema: 1;
  readonly gfx: string;
  readonly [field: string]: unknown;
}

export interface SpellFxMeta {
  /** Carpeta de `spells/` (el id numérico en texto, o el nombre: `transition`). */
  gfx: string;
  cls: "timeline" | "parametric" | "procedural" | "noAs";
  /** Celda en la que el horneado se ancla (`cellFrom`/`cellTo`); `null` = en el origen. */
  anchor: "cellFrom" | "cellTo" | null;
  /** Parámetros que lee el SWF (`level`, `angle`, `cellFrom`...). */
  params: readonly string[];
  /** Símbolos con nombre ya resueltos (los alias del pipeline, como `effet`, se siguen). */
  symbols: Readonly<Partial<Record<SpellFxSymbolName, SpellFxSymbol>>>;
  /**
   * Programa del efecto (procedurales y `needsProgram`). Si existe, **se reproduce el programa**
   * y no el horneado (pregunta abierta 6 del sprint 18).
   */
  program: SpellFxProgram | null;
}

/** Textura de un efecto: `tex` es `f<n>` (horneado) o `p<id>[r<ratio>]` (pieza del programa). */
export interface TextureRef {
  gfx: string;
  tex: string;
}

/** Lectura de efectos (ampliación de C6, sprint 18). */
export interface SpellFxLibrary {
  /**
   * `spells/<gfx>/meta.json`, sus atlas y, si lo hay, `program.json`. `null` = no existe (la vista
   * usa el efecto genérico). Caché por `gfx`; peticiones concurrentes comparten la promesa. Nunca
   * rechaza.
   */
  load(gfx: string): Promise<SpellFxMeta | null>;
  /** Textura del atlas del efecto; `undefined` si no está cargada. */
  texture(ref: TextureRef): Texture | undefined;
}
