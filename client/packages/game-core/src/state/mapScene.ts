/**
 * Extras de escena del mapa (sprint 32, T4.2): espadas de peleas, equipos de esas espadas y
 * objetos en el suelo o del cercado (T4.3 añade las marcas de celda `Gf`). Solo datos planos; el dibujo en el mundo es H19 y H25 del
 * backlog. Se vacían en cada `GDM` (`reducers/mapScene.ts`).
 */

import type {
  FightDetailsPacket,
  FightListEntry,
  MapFightFlagSide,
  MapFightTeamMember,
  MapGroundObject,
} from "@dc/protocol";

/** Espadas de una pelea (`Gc+`). */
export interface MapFightFlag {
  fightId: number;
  /** `0` duelo o agresión, `4` contra monstruos, `5` contra recaudador. */
  type: number;
  sides: readonly [MapFightFlagSide, MapFightFlagSide];
}

export interface MapSceneState {
  /** Peleas visibles del mapa por id de pelea. */
  fightFlags: ReadonlyMap<number, MapFightFlag>;
  /** Miembros por id de equipo (`Gt`); el equipo es el id del jefe del bando. */
  fightTeams: ReadonlyMap<number, readonly MapFightTeamMember[]>;
  /** Objetos del suelo y del cercado por celda (`GDO`). */
  groundObjects: ReadonlyMap<number, MapGroundObject>;
  /** Última celda marcada en la pelea por luchador (`Gf`, sprint 32 T4.3); el id puede ser negativo. */
  cellMarks: ReadonlyMap<number, number>;
  /** Lista de peleas del mapa (`fL`, sprint 47 H18); `null` hasta pedirla. */
  fightList: readonly FightListEntry[] | null;
  /** Luchadores por pelea (`fD`). */
  fightDetails: ReadonlyMap<number, FightDetailsPacket["teams"]>;
  /**
   * Fotograma del objeto externo por celda (`GDE`, sprint 52 H51): el cercado lo manda cuando un
   * dragopavo usa un objeto de crianza. En los SWF de esos objetos (`clips/items/93`) el fotograma
   * pedido (4, el último: 2) es igual al primero (comprobado con ffdec en `93/10.swf`), así que el
   * mundo no cambia la imagen; se guarda para que el estado siga al Flash.
   */
  externalFrames?: ReadonlyMap<number, number>;
}

export interface MapSceneSystemsState {
  mapScene: MapSceneState;
}

export function createMapSceneState(): MapSceneState {
  return {
    fightFlags: new Map(),
    fightTeams: new Map(),
    groundObjects: new Map(),
    cellMarks: new Map(),
    fightList: null,
    fightDetails: new Map(),
  };
}
