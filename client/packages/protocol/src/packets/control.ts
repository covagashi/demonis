import type { FamilyEntry } from "../entry";
import type { ColorsWire } from "./actor";

/**
 * Cambio de control en pelea (sprint 17): `AI`, `Aa`, `AB`, `SC`, `SLA`, `SLo` y `XC`. T1 fija los
 * tipos; T2 escribe los parsers y llena `CONTROL_ENTRIES`. Formatos: `sprints/sprint-17-combate-nucleo.md`,
 * «Cambio de control»; lectura del cliente en `dofus/aks/DataProcessor.as:225-236` y
 * `dofus/aks/Spells.as:41-90,164-185`. Fuentes relativas a `02-game/src/`.
 */

/**
 * `AI<id>` y `Aa<id>`: el cliente pasa a jugar la entidad `id` (`Player.ID = id`); los dos hacen lo
 * mismo (`common/SocketManager.java:2950-2953,3037-3040`).
 */
export interface AccountPlayedIdPacket {
  kind: "account.playedId";
  id: number;
  source: "AI" | "Aa";
}

/**
 * `AB<id>|<nombre>|<nivel>|<clase>|<sexo>|<gfx>|<c1>|<c2>|<c3>|<objetos>` (colores hex o `-1`;
 * `SocketManager.java:3067-3090`). El Flash lo ignora; aquí se guarda para la UI. `items` va sin
 * interpretar.
 */
export interface AccountLeaderInfoPacket {
  kind: "account.leaderInfo";
  id: number;
  name: string;
  level: number;
  classId: number;
  sex: number;
  gfx: number;
  colors: ColorsWire;
  items: string;
}

/**
 * `SC` vacío (Demonis, `fight/Fight.java:1973`) o `SC<hechizo>;<turnos>` (`dofus/aks/Spells.as:164-185`).
 * Vacío: los dos campos `null` y el reducer no hace nada.
 */
export interface SpellCooldownPacket {
  kind: "spell.cooldown";
  spellId: number | null;
  turns: number | null;
}

/**
 * `SLA<idLuchador>,<hechizo>,<celda>,<enfriamiento>` (`SocketManager.java:3006-3015,3023-3032`). El
 * Flash solo lo aplica si son 4 campos, `fighterId == Player.ID` y `cooldown >= 0`
 * (`Spells.as:41-52`); el filtro por id lo hace el reducer, el resto el parser (`malformed`).
 */
export interface SpellLaunchedCooldownPacket {
  kind: "spell.launchedCooldown";
  fighterId: number;
  spellId: number;
  cell: number;
  cooldown: number;
}

/**
 * `SLo+` / `SLo-`: `Basics.canUseSeeAllSpell` (`client/Player.java:2155`; `Spells.as:88-91`). Solo se
 * registra (el reducer no lo guarda en el sprint 17).
 */
export interface SpellOptionPacket {
  kind: "spell.option";
  canSeeAll: boolean;
}

/**
 * `XC<invocaciones>,<máximo>|<id>;<id>;...` de Demonis: invocaciones controlables
 * (`SocketManager.java:3127-3140`). Lista vacía si no hay ids.
 */
export interface DemonisControllableSummonsPacket {
  kind: "demonis.controllableSummons";
  count: number;
  max: number;
  ids: readonly number[];
}

export type ControlPacket =
  | AccountPlayedIdPacket
  | AccountLeaderInfoPacket
  | SpellCooldownPacket
  | SpellLaunchedCooldownPacket
  | SpellOptionPacket
  | DemonisControllableSummonsPacket;

/** Entradas de la familia. Vacía en T1: T2 añade `AI`, `Aa`, `AB`, `SC`, `SLA`, `SLo` y `XC`. */
export const CONTROL_ENTRIES: readonly FamilyEntry<ControlPacket>[] = [];
