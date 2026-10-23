/**
 * Acciones sociales sobre otro jugador (sprint 23 T6). Lógica pura: devuelve solo las acciones
 * disponibles, cada una con la intención lista para `session.do` (o la acción de interfaz
 * `whisperTo`). Reglas: T2 (grupo, máximo 8), T3 (listas), T5 (invitar exige el derecho
 * `INVITE`) y sprint 22 (intercambio: sin pelea y sin otro intercambio abierto).
 */

import { can, GUILD_RIGHTS } from "../guild/rights";
import type { Intent } from "../intents/types";
import type { MenuUiAction } from "../selectors/actorMenu";
import type { SessionState } from "../state/types";

/** Jugador objetivo; `id` puede faltar (p. ej. un nombre pulsado en el chat). */
export interface PlayerTarget {
  id?: number | null;
  name: string;
}

export type PlayerActionId =
  | "whisper"
  | "partyInvite"
  | "addFriend"
  | "addEnemy"
  | "guildInvite"
  | "exchange";

export interface PlayerAction {
  id: PlayerActionId;
  intent?: Intent;
  ui?: MenuUiAction;
}

/** Tamaño máximo del grupo (`intents/party.ts`). */
const PARTY_MAX = 8;

const inList = (
  list: SessionState["social"]["friends"],
  name: string,
): boolean => {
  for (const entry of list.values()) if (entry.name === name) return true;
  return false;
};

export function selectPlayerActions(
  target: PlayerTarget,
  session: SessionState,
): PlayerAction[] {
  const me = session.character;
  if (session.phase !== "world" || me === null) return [];
  const { name } = target;
  if (name === "" || name === me.name) return [];
  if (target.id != null && target.id === me.id) return [];

  const actions: PlayerAction[] = [
    { id: "whisper", ui: { type: "whisperTo", name } },
  ];
  // En combate solo se susurra.
  if (session.fight !== null) return actions;

  const party = session.party;
  const inMyParty =
    party !== null &&
    [...party.members.values()].some(
      (m) => m.id === target.id || m.name === name,
    );
  if (!inMyParty && (party === null || party.members.size < PARTY_MAX)) {
    actions.push({ id: "partyInvite", intent: { type: "partyInvite", name } });
  }

  const { social } = session;
  if (!inList(social.friends, name)) {
    actions.push({ id: "addFriend", intent: { type: "addFriend", name } });
  }
  if (!inList(social.enemies, name)) {
    actions.push({ id: "addEnemy", intent: { type: "addEnemy", name } });
  }

  const guild = social.guild;
  if (
    guild !== null &&
    can(guild.myRights, GUILD_RIGHTS.INVITE) &&
    !(
      guild.members !== null &&
      [...guild.members.values()].some((m) => m.name === name)
    )
  ) {
    actions.push({
      id: "guildInvite",
      intent: { type: "inviteToGuild", name },
    });
  }

  const busy =
    session.exchange !== null && session.exchange.result === undefined;
  if (target.id != null && !busy && session.dialog === null) {
    actions.push({
      id: "exchange",
      intent: { type: "requestTrade", playerId: target.id },
    });
  }
  return actions;
}
