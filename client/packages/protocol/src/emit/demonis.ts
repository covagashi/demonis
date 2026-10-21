import { wireInt } from "./numbers";

/**
 * Emisores de las extensiones de Demonis (prefijo `Y`). Fuentes relativas a `02-game/src/`.
 */
export interface DemonisOut {
  /** `YAC`: cancela el Autopilot (`game/GameClient.java:410-426`). */
  cancelAutopilot(): string;
  /** `YAM|<idGrupo>`: ataca un grupo de monstruos (`game/GameClient.java:428-449`). */
  attackGroup(groupId: number): string;
}

// game/GameClient.java:410-426 (comparación exacta con "YAC")
function cancelAutopilot(): string {
  return "YAC";
}

// game/GameClient.java:428-449 (`Integer.parseInt(packet.substring(4))`)
function attackGroup(groupId: number): string {
  return `YAM|${wireInt(groupId, "YAM.groupId")}`;
}

export const demonis: DemonisOut = Object.freeze({
  cancelAutopilot,
  attackGroup,
});
