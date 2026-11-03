import { wireInt } from "./numbers";

/** Emisores de zaap y zaapi (sprint 24 T2). Fuentes relativas a `02-game/src/`. */
export interface ZaapOut {
  /** `WU<idMapa>`: viajar en zaap (`game/GameClient.java:10130`, `10127-10145`). */
  use(mapId: number): string;
  /** `WV`: cerrar el zaap (`game/GameClient.java:10139`, `10171-10173`; `client/Player.java:5770-5776`). */
  close(): string;
  /** `Wu<idMapa>`: viajar en zaapi (`game/GameClient.java:10133`, `10146-10161`). */
  useZaapi(mapId: number): string;
  /** `Wv`: cerrar el zaapi (`game/GameClient.java:10142`, `10175-10177`; `client/Player.java:5778-5783`). */
  closeZaapi(): string;
}

export const zaap: ZaapOut = Object.freeze({
  use: (mapId: number) => `WU${wireInt(mapId, "WU.map")}`,
  close: () => "WV",
  useZaapi: (mapId: number) => `Wu${wireInt(mapId, "Wu.map")}`,
  closeZaapi: () => "Wv",
});
