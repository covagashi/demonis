/**
 * Sistemas del mundo del sprint 24 (ampliación de C4: `SessionState.world`). Cada tarea añade
 * su campo en su propio fichero de estado: T2 pone `zaap`, T3 el taller y la recolección
 * (`state/craft.ts`), T4 la montura y el cercado (`state/mount.ts`) y T5 las casas y el
 * teclado de código (`state/house.ts`). El sprint 30 (T8) añade la hora del servidor
 * (`state/serverTime.ts`).
 */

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
}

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
  };
}
