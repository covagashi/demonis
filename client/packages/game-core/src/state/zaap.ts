/**
 * Estado del zaap y del zaapi (sprint 24 T2). Datos planos; los reducers están en
 * `reducers/zaap.ts` y el selector en `selectors/zaap.ts`. Fuentes relativas a `02-game/src/`.
 */

/** Espera sin respuesta tras `WU`/`Wu` (sprint 24, regla de silencio). */
export const ZAAP_SILENCE_TIMEOUT_MS = 5_000;

/** Texto de `WUE` (sprint 24 T2). */
export const ZAAP_UNAVAILABLE_ERROR = "Destino no disponible";

/** Texto del tiempo de espera agotado (sprint 24 T2). */
export const ZAAP_TIMEOUT_ERROR = "El servidor no respondió";

export interface ZaapDestination {
  mapId: number;
  /** Coste del zaap o precio del zaapi, en kamas. */
  cost: number;
}

/**
 * Ventana abierta por `WC` (zaap) o `Wc` (zaapi). `pending` es el mapa pedido con `WU`/`Wu` que
 * aún no tiene respuesta (`GDM`, `WUE` o los 5 s de silencio: el servidor no contesta sin kamas,
 * al mapa actual ni a un zaap desconocido, `client/Player.java:5642-5655`); `pendingAt` es el
 * `now` del envío. `saveMapId` solo existe en el zaap.
 */
export interface ZaapOpenState {
  kind: "zaap" | "zaapi";
  saveMapId?: number;
  currentMapId: number;
  entries: readonly ZaapDestination[];
  pending: number | null;
  pendingAt: number | null;
  error: string | null;
}

export type ZaapState = ZaapOpenState | null;
