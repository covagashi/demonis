/**
 * Estado de la montura y del cercado (sprint 24 T4). Fuentes en `packets/mount.ts` de
 * `@dc/protocol`. Los reducers están en `reducers/mount.ts` y los selectores en
 * `selectors/mount.ts`.
 */

import type { GuildEmblemWire, Mount } from "@dc/protocol";

/** Tipo de intercambio de `ECK16` (establo y cercado, `client/Player.java:4830-4867`). */
export const PARK_EXCHANGE_TYPE = 16;

export interface MountState {
  /** `Re+`; `null` con `Re-`. */
  equipped: Mount | null;
  /** `Rr+` / `Rr-`. */
  riding: boolean;
  /** `Rx`: porcentaje de XP donado a la montura (0 a 90). */
  xpShare: number;
  /** Último `Rd`: descripción de una montura pedida. */
  lastDescription: Mount | null;
}

/**
 * Cercado del mapa actual. `Rp` rellena la cabecera al entrar en el mapa; `ECK16` las listas;
 * `Ee`/`Ef` las mueven. `saleDialog` es el `RD` abierto (compra o venta) hasta el `Rv`.
 */
export interface ParkInfo {
  mapId: number;
  /** `0` en venta, `-1` público, si no el id del dueño. */
  owner: number;
  price: number;
  size: number;
  maxObjects: number;
  guild: { name: string; emblem: GuildEmblemWire | null } | null;
  stable: readonly Mount[];
  paddock: readonly Mount[];
  saleDialog: { mapId: number; price: number } | null;
}

export type ParkState = ParkInfo | null;

export function createMountState(): MountState {
  return { equipped: null, riding: false, xpShare: 0, lastDescription: null };
}
