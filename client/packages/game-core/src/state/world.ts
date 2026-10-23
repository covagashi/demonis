/**
 * Sistemas del mundo del sprint 24 (ampliación de C4: `SessionState.world`). Cada tarea añade
 * su campo en su propio fichero de estado: T2 pone `zaap`, T3 el taller y la recolección
 * (`state/craft.ts`) y T5 las casas y el teclado de código (`state/house.ts`); T4 añade `mount`
 * y `park`.
 */

import { type CraftSystemsState, createCraftSystemsState } from "./craft";
import { createHouseSystemsState, type HouseSystemsState } from "./house";
import type { ZaapState } from "./zaap";

export interface WorldSystemsState
  extends HouseSystemsState,
    CraftSystemsState {
  zaap: ZaapState;
}

export function createWorldSystemsState(): WorldSystemsState {
  return {
    ...createHouseSystemsState(),
    ...createCraftSystemsState(),
    zaap: null,
  };
}
