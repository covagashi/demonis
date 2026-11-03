import { wireInt } from "./numbers";

/** Emisores del diario de misiones (sprint 29 T2). Fuentes relativas a `02-game/src/`. */
export interface QuestOut {
  /** `QL` (`game/GameClient.java:9994-9997`). */
  list(): string;
  /** `QS<idMision>`, id decimal de una misión de la lista (`game/GameClient.java:9999-10006`). */
  detail(id: number): string;
}

export const quest: QuestOut = Object.freeze({
  list: () => "QL",
  detail: (id: number) => `QS${wireInt(id, "QS.id")}`,
});
