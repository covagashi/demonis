/**
 * Cambio de personaje desde el juego (sprint 47, H15). El cliente manda `HS`; el game guarda al
 * personaje, avisa al login con `WS<cuenta>;<ticket>` y contesta `HS<ticket>` antes de cerrar
 * (`02-game/src/game/GameClient.java:312-318,594-613`). La sesión vuelve al login con el mismo
 * nombre de cuenta y servidor, y tras el `HC` manda `#S` y el ticket en vez de la contraseña
 * (`01-login/.../login/packet/PacketHandler.java:27-35`); el login responde como tras unas
 * credenciales correctas y se llega a la elección de personaje.
 */

import type { ServerPacket } from "@dc/protocol";

import { createAccountState, createInitialState } from "../state/initial";
import type { SessionState } from "../state/types";

/** `HS<ticket>` y el `HC` siguiente; el resto de paquetes no cambia nada. */
export function reduceSwitchCharacter(
  state: SessionState,
  packet: ServerPacket,
): SessionState {
  if (packet.kind === "basic.switchTicket") {
    const account = state.account;
    if (state.phase !== "world" || account === null) return state;
    const fresh = createInitialState(state.sessionId);
    return {
      ...fresh,
      phase: "login",
      account: {
        ...createAccountState(account.name, account.language, {
          serverId: account.selectedServerId,
          characterId: null,
        }),
        switchTicket: packet.ticket,
      },
      link: { role: "login", status: "connecting", detail: null },
    };
  }
  if (packet.kind === "login.hello" && state.account?.switchTicket != null) {
    return { ...state, account: { ...state.account, switchTicket: null } };
  }
  return state;
}
