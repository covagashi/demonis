import type { FamilyEntry } from "../../entry";
import { fail, int } from "../../fields";

/**
 * Doble clase de Demonis (sprint 28 T2): `YDC`. Fuente: `game/GameClient.java:525-548`
 * (`sendDemonisDualClassState`, relativa a `02-game/src/`). Llega siempre el último de cada
 * `YDQ` (`:482-485`), `YDS` (`:487-501`) y `YDR` (`:502-505`), también tras un rechazo.
 */

/** `YDC|<principal>|<secundaria, 0 = ninguna>|<ids permitidos separados por coma o vacío>`. */
export interface DualClassPacket {
  kind: "demonis.dualClass";
  primary: number;
  secondary: number;
  allowed: number[];
}

// game/GameClient.java:543-547 (`"YDC|" + clase + "|" + secundaria + "|" + allowed`)
function parseDualClass(line: string): DualClassPacket {
  const parts = line.split("|");
  if (parts.length !== 4) return fail(`YDC: ${parts.length} campos`);
  const list = parts[3] ?? "";
  return {
    kind: "demonis.dualClass",
    primary: int(parts[1], "YDC.primary"),
    secondary: int(parts[2], "YDC.secondary"),
    allowed:
      list === "" ? [] : list.split(",").map((id) => int(id, "YDC.allowed")),
  };
}

/** Entradas de la familia. */
export const DUAL_CLASS_ENTRIES: readonly FamilyEntry<DualClassPacket>[] = [
  {
    prefix: "YDC|",
    kind: "demonis.dualClass",
    source: "game/GameClient.java:525-548",
    parse: parseDualClass,
  },
];
