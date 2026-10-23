/**
 * Sistemas del mundo del sprint 24 (ampliación de C4: `SessionState.world`). Cada tarea añade
 * su campo en su propio fichero de estado: T2 pone `zaap` y T5 las casas y el teclado de código
 * (`state/house.ts`); T3 y T4 añaden `craft`, `harvest`, `mount` y `park`.
 */

import { createHouseSystemsState, type HouseSystemsState } from "./house";
import { createMountState, type MountState, type ParkState } from "./mount";
import type { ZaapState } from "./zaap";

export interface WorldSystemsState extends HouseSystemsState {
  zaap: ZaapState;
  mount: MountState;
  park: ParkState;
}

export function createWorldSystemsState(): WorldSystemsState {
  return {
    ...createHouseSystemsState(),
    zaap: null,
    mount: createMountState(),
    park: null,
  };
}
