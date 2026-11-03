import type { FamilyEntry } from "../../entry";
import { fail, int } from "../../fields";

/**
 * Navegación de Demonis (sprint 29 T3): `YEM` (salidas de borde) y `YAM` S->C (archimonstruos).
 * Fuentes relativas a `02-game/src/`. Formatos reales en `sprints/reports/sprint-29-t1.md` y
 * goldens `fixtures/golden/demonis/{nav-edges,archimonster}.jsonl`.
 *
 * `YAM|` tiene dos sentidos: C->S ataca un grupo (`out.demonis.attackGroup`), S->C lista los
 * grupos con archimonstruo. `parseServer` solo ve el segundo.
 */

/** Dirección normalizada de un borde del mapa. */
export type EdgeDir = "left" | "right" | "top" | "bottom";

export interface EdgeExit {
  dir: EdgeDir;
  cell: number;
}

/**
 * `YEM|<mapId>|<dir>:<celda>,<dir>:<celda>...`. El servidor manda una pareja por celda de salida,
 * así que una dirección puede repetirse (`YEM|20605|bas:555,bas:556,...`); se conservan todas.
 * Lista vacía posible (`YEM|7438|`).
 */
export interface EdgeExitsPacket {
  kind: "demonis.edgeExits";
  mapId: number;
  exits: EdgeExit[];
}

/** `YAM|<idGrupo>,<idGrupo>...`: ids negativos de grupo, ordenados; `YAM|` = ninguno. */
export interface ArchimonstersPacket {
  kind: "demonis.archimonsters";
  groupIds: number[];
}

export type NavigationPacket = EdgeExitsPacket | ArchimonstersPacket;

/** Nombres que manda el servidor (`WorldNavigation.java:673-709`, `Direction.clientName`). */
const EDGE_DIR_BY_WIRE: Readonly<Record<string, EdgeDir>> = Object.freeze({
  gauche: "left",
  droite: "right",
  haut: "top",
  bas: "bottom",
});

/** Nombre francés de cada dirección, para `YED|<dir>`. */
export const EDGE_WIRE_BY_DIR: Readonly<Record<EdgeDir, string>> =
  Object.freeze({
    left: "gauche",
    right: "droite",
    top: "haut",
    bottom: "bas",
  });

// game/GameClient.java:553-578 (`"YEM|" + mapId + "|" + exits`, `exits` = `dir:celda` con comas)
function parseEdgeExits(line: string): EdgeExitsPacket {
  const parts = line.split("|");
  if (parts.length !== 3) return fail(`YEM: ${parts.length} campos`);
  const list = parts[2] ?? "";
  return {
    kind: "demonis.edgeExits",
    mapId: int(parts[1], "YEM.mapId"),
    exits:
      list === ""
        ? []
        : list.split(",").map((raw) => {
            const pair = raw.split(":");
            if (pair.length !== 2)
              return fail(`YEM: salida mal formada ${raw}`);
            const dir = EDGE_DIR_BY_WIRE[pair[0] ?? ""];
            if (dir === undefined) return fail(`YEM: direccion ${pair[0]}`);
            return { dir, cell: int(pair[1], "YEM.cell") };
          }),
  };
}

// feature/archimonster/ArchimonsterMarkerManager.java:34-48 (ids ordenados, `YAM|` si no hay)
function parseArchimonsters(line: string): ArchimonstersPacket {
  const list = line.slice("YAM|".length);
  return {
    kind: "demonis.archimonsters",
    groupIds:
      list === "" ? [] : list.split(",").map((id) => int(id, "YAM.groupId")),
  };
}

/** Entradas de la familia. */
export const NAVIGATION_ENTRIES: readonly FamilyEntry<NavigationPacket>[] = [
  {
    prefix: "YEM|",
    kind: "demonis.edgeExits",
    source: "game/GameClient.java:553-578",
    parse: parseEdgeExits,
  },
  {
    prefix: "YAM|",
    kind: "demonis.archimonsters",
    source: "feature/archimonster/ArchimonsterMarkerManager.java:34-48",
    parse: parseArchimonsters,
  },
];
