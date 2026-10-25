import { EDGE_WIRE_BY_DIR, type EdgeDir } from "../packets/demonis/navigation";
import { type AchievementArgs, achievementCommand } from "./achievements";
import { wireInt } from "./numbers";

/**
 * Emisores de las extensiones de Demonis (prefijo `Y`). Fuentes relativas a `02-game/src/`.
 */
export interface DemonisOut {
  /** `YAC`: cancela el Autopilot (`game/GameClient.java:410-426`). */
  cancelAutopilot(): string;
  /** `YAC`: alias de `cancelAutopilot` con el nombre del sprint 29 (`GameClient.java:410-426`). */
  autopilotCancel(): string;
  /** `YEQ`: pide las salidas de borde; responde `YEM` (`game/GameClient.java:477-479`). */
  edgeQuery(): string;
  /**
   * `YED|<gauche|droite|haut|bas>`: ruta de un salto hasta el borde (`GameClient.java:469-475`,
   * `WorldNavigation.java:636-663`). Lanza `RangeError` con una dirección desconocida.
   */
  edgeGo(dir: EdgeDir): string;
  /**
   * `YAP|<x>|<y>`: Autopilot a las coordenadas del mapa, admite negativos (`GameClient.java:451-467`).
   * Lanza `RangeError` si no son enteros seguros.
   */
  autopilotTo(x: number, y: number): string;
  /** `YAM|<idGrupo>`: ataca un grupo de monstruos (`game/GameClient.java:428-449`). */
  attackGroup(groupId: number): string;
  /**
   * `YHQE1`: declara la conexión como cliente Héroes (`heroQuestClient=true`); sin él, el
   * servidor ignora `YHT|` y `YHQ|` (`game/GameClient.java:406-408`, 1.8.102).
   */
  heroesEnable(): string;
  /** `YFM|S`: lee o abre el taller moderno (`feature/maging/ModernFmRuntime.java:50-53`). */
  fmRead(): string;
  /**
   * `YFM|C|<session>|<seq>|<guid>|<runa>|<firma o 0>` (7 campos, `ModernFmRuntime.java:56-60,65`).
   * Lanza `RangeError` si un número no cumple `^[0-9]{1,15}$`, si `session` no cumple
   * `^[0-9a-f-]{36}$` o si la línea pasa de 250 caracteres (el servidor la ignora, `:43`).
   */
  fmAttempt(
    session: string,
    seq: number,
    objectGuid: number,
    runeTemplate: number,
    signatureGuid: number,
  ): string;
  /** `YFM|X|<session>`: cierra la sesión moderna, sin respuesta (`ModernFmRuntime.java:55`). */
  fmClose(session: string): string;
  /**
   * Texto del comando `.succes ...` (sin `BM*|` ni `|` final: la cola de comandos arma la línea).
   * `AchievementRuntime.java:184-202`.
   */
  achievementCommand(args: AchievementArgs): string;
  /** `YDQ`: pide el estado de la doble clase; responde `YDC` (`game/GameClient.java:482-485`). */
  dualClassQuery(): string;
  /**
   * `YDS|<classId>`: elige la clase secundaria (`GameClient.java:487-501`). Lanza `RangeError`
   * si `classId` no es un entero seguro.
   */
  dualClassChoose(classId: number): string;
  /** `YDR`: quita la clase secundaria (`GameClient.java:502-505`). */
  dualClassRemove(): string;
  /**
   * `YPR|OPEN` (estado y catálogo) o `YPR|STATE` (solo estado), `GameClient.java:389` y
   * `feature/prestige/PrestigeRuntime.java:45-48`. El servidor ignora una petición a menos de
   * 300 ms de la anterior.
   */
  prestige(open: boolean): string;
}

const FM_MAX_LINE = 250;

// feature/maging/ModernFmRuntime.java:65 (`number`: [0-9]{1,15})
function fmNumber(value: number, what: string): string {
  const text = String(value);
  if (!Number.isSafeInteger(value) || !/^[0-9]{1,15}$/.test(text)) {
    throw new RangeError(`${what}: numero invalido ${text}`);
  }
  return text;
}

// ModernFmRuntime.java:54 (el token es un UUID)
function fmSession(session: string): string {
  if (!/^[0-9a-f-]{36}$/.test(session)) {
    throw new RangeError(`YFM.session: token invalido ${session}`);
  }
  return session;
}

function fmBounded(line: string): string {
  if (line.length > FM_MAX_LINE) {
    throw new RangeError(
      `YFM: linea de ${line.length} caracteres (maximo ${FM_MAX_LINE})`,
    );
  }
  return line;
}

// ModernFmRuntime.java:50 (`a.length==2&&a[1].equals("S")`)
function fmRead(): string {
  return "YFM|S";
}

// ModernFmRuntime.java:56-60
function fmAttempt(
  session: string,
  seq: number,
  objectGuid: number,
  runeTemplate: number,
  signatureGuid: number,
): string {
  return fmBounded(
    `YFM|C|${fmSession(session)}|${fmNumber(seq, "YFM.seq")}|${fmNumber(objectGuid, "YFM.guid")}|${fmNumber(runeTemplate, "YFM.rune")}|${fmNumber(signatureGuid, "YFM.signature")}`,
  );
}

// ModernFmRuntime.java:55
function fmClose(session: string): string {
  return fmBounded(`YFM|X|${fmSession(session)}`);
}

// game/GameClient.java:410-426 (comparación exacta con "YAC")
function cancelAutopilot(): string {
  return "YAC";
}

// game/GameClient.java:410-426 (mismo literal que `cancelAutopilot`)
function autopilotCancel(): string {
  return "YAC";
}

// game/GameClient.java:477 (comparación exacta con "YEQ")
function edgeQuery(): string {
  return "YEQ";
}

// game/GameClient.java:469-475 (`split("\\|")` con 2 campos)
function edgeGo(dir: EdgeDir): string {
  const wire = EDGE_WIRE_BY_DIR[dir];
  if (wire === undefined)
    throw new RangeError(`YED.dir: direccion invalida ${dir}`);
  return `YED|${wire}`;
}

// game/GameClient.java:451-467 (`Integer.parseInt` de cada coordenada)
function autopilotTo(x: number, y: number): string {
  return `YAP|${wireInt(x, "YAP.x")}|${wireInt(y, "YAP.y")}`;
}

// game/GameClient.java:428-449 (`Integer.parseInt(packet.substring(4))`)
function attackGroup(groupId: number): string {
  return `YAM|${wireInt(groupId, "YAM.groupId")}`;
}

// game/GameClient.java:406 (comparación exacta con "YHQE1")
function heroesEnable(): string {
  return "YHQE1";
}

// game/GameClient.java:482 (comparación exacta con "YDQ")
function dualClassQuery(): string {
  return "YDQ";
}

// game/GameClient.java:487-495 (`Integer.parseInt(data[1])`)
function dualClassChoose(classId: number): string {
  return `YDS|${wireInt(classId, "YDS.classId")}`;
}

// game/GameClient.java:502 (comparación exacta con "YDR")
function dualClassRemove(): string {
  return "YDR";
}

// feature/prestige/PrestigeRuntime.java:45-48
function prestige(open: boolean): string {
  return open ? "YPR|OPEN" : "YPR|STATE";
}

export const demonis: DemonisOut = Object.freeze({
  cancelAutopilot,
  autopilotCancel,
  edgeQuery,
  edgeGo,
  autopilotTo,
  attackGroup,
  heroesEnable,
  fmRead,
  fmAttempt,
  fmClose,
  achievementCommand,
  dualClassQuery,
  dualClassChoose,
  dualClassRemove,
  prestige,
});
