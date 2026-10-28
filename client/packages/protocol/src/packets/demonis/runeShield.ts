import type { FamilyEntry } from "../../entry";
import { fail, nonEmpty, rest } from "../../fields";

/**
 * Escudo rúnico de Demonis (sprint 32 T4.1, hueco H05). Fuente relativa a `02-game/src/`:
 * `client/Player.java:2418`.
 */

/**
 * `YRC1|<modo de color>|<activo>`: configuración del escudo rúnico que el servidor manda al entrar
 * (`feature/runeshield/RuneShieldSystem.config()`: `colorMode` y `enabled`). El `1` inicial es
 * la versión del paquete. `colorMode` se guarda como texto (en las capturas, `base`).
 */
export interface RuneShieldConfigPacket {
  kind: "demonis.runeShield";
  colorMode: string;
  enabled: boolean;
}

// client/Player.java:2418
function parseRuneShield(line: string): RuneShieldConfigPacket {
  const f = rest(line, "YRC").split("|");
  if (f.length !== 3) fail("YRC: se esperaban 3 campos");
  if (f[0] !== "1") fail("YRC: versión de paquete desconocida");
  const enabled = nonEmpty(f[2], "YRC.enabled");
  if (enabled !== "true" && enabled !== "false")
    fail("YRC.enabled: se esperaba true o false");
  return {
    kind: "demonis.runeShield",
    colorMode: nonEmpty(f[1], "YRC.colorMode"),
    enabled: enabled === "true",
  };
}

export const RUNE_SHIELD_ENTRIES: readonly FamilyEntry<RuneShieldConfigPacket>[] =
  [
    {
      prefix: "YRC",
      kind: "demonis.runeShield",
      source: "client/Player.java:2418",
      parse: parseRuneShield,
    },
  ];
