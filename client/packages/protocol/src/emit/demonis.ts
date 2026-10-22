import { wireInt } from "./numbers";

/**
 * Emisores de las extensiones de Demonis (prefijo `Y`). Fuentes relativas a `02-game/src/`.
 */
export interface DemonisOut {
  /** `YAC`: cancela el Autopilot (`game/GameClient.java:410-426`). */
  cancelAutopilot(): string;
  /** `YAM|<idGrupo>`: ataca un grupo de monstruos (`game/GameClient.java:428-449`). */
  attackGroup(groupId: number): string;
  /**
   * `YHQE1`: declara la conexión como cliente Héroes (`heroQuestClient=true`); sin él, el
   * servidor ignora `YHT|` y `YHQ|` (`game/GameClient.java:406-408`, 1.8.102).
   */
  heroesEnable(): string;
}

// game/GameClient.java:410-426 (comparación exacta con "YAC")
function cancelAutopilot(): string {
  return "YAC";
}

// game/GameClient.java:428-449 (`Integer.parseInt(packet.substring(4))`)
function attackGroup(groupId: number): string {
  return `YAM|${wireInt(groupId, "YAM.groupId")}`;
}

// game/GameClient.java:406 (comparación exacta con "YHQE1")
function heroesEnable(): string {
  return "YHQE1";
}

export const demonis: DemonisOut = Object.freeze({
  cancelAutopilot,
  attackGroup,
  heroesEnable,
});
