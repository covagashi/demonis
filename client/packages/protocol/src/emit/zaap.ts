import { wireInt } from "./numbers";

/** Emisores de zaap y zaapi (sprint 24 T2). Fuentes relativas a `02-game/src/`. */
export interface ZaapOut {
  /** `WU<idMapa>`: viajar en zaap (`game/GameClient.java:10108`, `10127-10145`). */
  use(mapId: number): string;
  /** `WV`: cerrar el zaap (`game/GameClient.java:10117`, `10171-10173`; `client/Player.java:5765-5771`). */
  close(): string;
  /** `Wu<idMapa>`: viajar en zaapi (`game/GameClient.java:10111`, `10146-10161`). */
  useZaapi(mapId: number): string;
  /** `Wv`: cerrar el zaapi (`game/GameClient.java:10120`, `10175-10177`; `client/Player.java:5773-5778`). */
  closeZaapi(): string;
}

export const zaap: ZaapOut = Object.freeze({
  use: (mapId: number) => `WU${wireInt(mapId, "WU.map")}`,
  close: () => "WV",
  useZaapi: (mapId: number) => `Wu${wireInt(mapId, "Wu.map")}`,
  closeZaapi: () => "Wv",
});
