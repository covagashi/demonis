import type { FamilyEntry } from "../entry";
import { int, rest } from "../fields";

/**
 * Familia `move`: acciones de juego `GA`. Fuentes relativas a `02-game/src/`.
 * Formato exacto: sprints/sprint-14-movimiento-interaccion.md, T1 y "Ampliación de C3".
 *
 * `GA` es el prefijo de todas las acciones (movimiento, recolección, rechazo, cambio de mapa,
 * acciones de pelea con id 0...). Los prefijos más largos `GAS` y `GAF` los registra el sprint
 * 17 y ganan por el despacho de prefijo más largo.
 */

/**
 * `GA<gaId>;<tipo>;<actorId>[;<params>]`. `gaId` es `null` si va vacío (`GA;0`, `GA;2;<id>;`);
 * `actorId` es `null` si va vacío o ausente; `params` es todo lo que sigue al tercer `;` (puede
 * contener `;`) y `""` si no hay. En pelea el `gaId` puede ser `0`.
 */
export interface MoveActionPacket {
  kind: "move.action";
  gaId: number | null;
  type: number;
  actorId: number | null;
  params: string;
}

export type MovePacket = MoveActionPacket;

// common/SocketManager.java:1840-1850 (difusión al mapa), :1052-1075 (rechazo `GA;0`),
// :1407-1410 (`GA;2;<id>;`); game/GameClient.java:6685,6834-6837
function parseAction(line: string): MoveActionPacket {
  const [gaIdText, typeText, actorText, ...more] = rest(line, "GA").split(";");
  return {
    kind: "move.action",
    gaId:
      gaIdText === undefined || gaIdText === ""
        ? null
        : int(gaIdText, "GA.gaId"),
    type: int(typeText, "GA.type"),
    actorId:
      actorText === undefined || actorText === ""
        ? null
        : int(actorText, "GA.actorId"),
    params: more.join(";"),
  };
}

/** Entradas de la familia (`GA`). */
export const MOVE_ENTRIES: readonly FamilyEntry<MovePacket>[] = [
  {
    prefix: "GA",
    kind: "move.action",
    source:
      "common/SocketManager.java:1052-1075,1407-1410,1840-1850; game/GameClient.java:6685,6834-6837",
    parse: parseAction,
  },
];
