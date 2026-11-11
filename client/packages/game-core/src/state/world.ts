/**
 * Sistemas del mundo del sprint 24 (ampliación de C4: `SessionState.world`). Cada tarea añade
 * su campo en su propio fichero de estado: T2 pone `zaap`, T3 el taller y la recolección
 * (`state/craft.ts`), T4 la montura y el cercado (`state/mount.ts`) y T5 las casas y el
 * teclado de código (`state/house.ts`). El sprint 30 (T8) añade la hora del servidor
 * (`state/serverTime.ts`).
 */

import type { TutorialState } from "../tutorial/types";
import { type CraftSystemsState, createCraftSystemsState } from "./craft";
import {
  type CraftersSystemsState,
  createCraftersSystemsState,
} from "./crafters";
import { createHouseSystemsState, type HouseSystemsState } from "./house";
import { createMapSceneState, type MapSceneSystemsState } from "./mapScene";
import { createMountState, type MountState, type ParkState } from "./mount";
import { createServerTimeState, type ServerTimeState } from "./serverTime";
import type { ZaapState } from "./zaap";

export interface WorldSystemsState
  extends HouseSystemsState,
    CraftSystemsState,
    CraftersSystemsState,
    MapSceneSystemsState {
  zaap: ZaapState;
  mount: MountState;
  park: ParkState;
  /** Hora del servidor (`BT`/`BD`, sprint 30 T8; `state/serverTime.ts`). */
  serverTime: ServerTimeState;
  /** Documento abierto (`dCK<id>_<versión>`, sprint 47 H16); `null` sin documento. */
  document: string | null;
  /** Tasa del modo mercante pendiente de confirmar (`Eq1|1|<tasa>`, sprint 47 H21). */
  merchantTax: number | null;
  /** Minijuego del PNJ de pago en curso (`TC`, sprint 52 H17); `null` sin minijuego. */
  tutorial: TutorialState | null;
  /**
   * Pregunta de boda al personaje (`GA;617;<A>;<A>,<B>,<sacerdote>`, sprint 52 H51): `refId` es el
   * id que vuelve en `GA618`/`GA619` (`GameActionsEx.as:234-246`); `null` sin pregunta.
   */
  marriage: { refId: number; askedId: number; otherId: number } | null;
  /**
   * Respuestas de la consola de MJ (`BAT<nivel>|0||<texto>`, sprint 52 H30), las últimas
   * `GM_CONSOLE_MAX` con un `seq` creciente (`dofus/aks/Basics.as:237-330`).
   */
  gmConsole: readonly GmConsoleLine[];
  /**
   * Cinemática en pantalla (`GA;2;<id>;<n>`, sprint 52 H29; `GameActionsEx.as:179-201`): desde el
   * 11-nov-2026 el cliente web muestra la pantalla de carga en lugar de `clips/cinematics/<n>.swf`;
   * `seq` distingue dos seguidas iguales.
   */
  cinematic: { id: number; seq: number } | null;
  /**
   * Bienvenida tras crear personaje (`TB`, sprint 53 H75): primero la cinemática 8
   * (`"cinematic"`, sobre `cinematic`), luego la ventana `AskGameBegin` (`"welcome"`) con la
   * música 129 (`dofus/aks/Tutorial.as:43-54`).
   */
  gameBegin: "cinematic" | "welcome" | null;
}

/** Línea de la consola de MJ: `level` 0 a 3 (`BAT`: info, error, aviso, MJ). */
export interface GmConsoleLine {
  seq: number;
  at: number;
  level: number;
  text: string;
}

export const GM_CONSOLE_MAX = 300;

export function createWorldSystemsState(): WorldSystemsState {
  return {
    ...createHouseSystemsState(),
    ...createCraftSystemsState(),
    ...createCraftersSystemsState(),
    mapScene: createMapSceneState(),
    zaap: null,
    mount: createMountState(),
    park: null,
    serverTime: createServerTimeState(),
    document: null,
    merchantTax: null,
    tutorial: null,
    marriage: null,
    gmConsole: [],
    cinematic: null,
    gameBegin: null,
  };
}
