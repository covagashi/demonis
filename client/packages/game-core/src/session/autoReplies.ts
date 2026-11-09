/**
 * Respuestas automáticas: lo que el cliente contesta solo a cada paquete (sprint 04, tabla
 * «Respuestas automáticas»). Función pura que no ejecuta nada: devuelve `Effect[]` y el runtime
 * (`createSession`) los ejecuta en orden.
 *
 * No se manda `Ak0` ni el `Af` del game (el servidor los ignora o no los necesita) ni se
 * responde a prefijos desconocidos (el Flash contesta `<2 letras>50`, `DataProcessor.as:16-19`,
 * y el servidor lo tomaría como un paquete).
 */

import { out, type ServerPacket } from "@dc/protocol";

import { questRefreshEffects } from "../intents/quests";
import {
  ENTERING_BN_ACTION,
  isServerPendingAwaiting,
} from "../state/gladiatrool";
import { isQuestStalePacket } from "../state/quests";
import type { SessionState } from "../state/types";

export type Effect =
  | { type: "send"; line: string }
  /** Comando de chat `.xxx` para la cola de la sesión (sprint 27, T2); `key` deduplica. */
  | { type: "command"; text: string; key?: string }
  /**
   * Línea con separación mínima por clave (sprint 28 T2, `YPR|*`): el runtime la manda ya o la
   * programa con el `Clock` (`session/spacedSend.ts`); `weak` no sustituye a una pendiente.
   */
  | {
      type: "sendSpaced";
      key: string;
      line: string;
      gapMs: number;
      weak?: boolean;
    }
  /** El runtime pone cuenta y contraseña (nunca están en el estado). */
  | { type: "sendCredentials"; key: string }
  /** El runtime usa `opts.loginEndpoint`. */
  | { type: "openLogin" }
  | { type: "openGame"; host: string; port: number }
  /** Cierre esperado del enlace actual. */
  | { type: "closeLink" };

const send = (line: string): Effect => ({ type: "send", line });

/**
 * `YGA|view` cuando el paquete abre una espera de Gladiatrool que viene del servidor: un `BN`
 * inesperado o un `cs` de resultado SQL incierto (`reduceGladiatrool`, revisión T6). Se deduce
 * del cambio de estado para no repetir la regla (y su ventana de chat, que necesita `now`).
 */
function gladiaServerPendingView(
  prev: SessionState,
  next: SessionState,
): Effect[] {
  const awaiting = next.demonis.gladiatrool.awaiting;
  if (
    awaiting === prev.demonis.gladiatrool.awaiting ||
    !isServerPendingAwaiting(awaiting)
  ) {
    return [];
  }
  return [
    {
      type: "sendSpaced",
      key: "gladia-view",
      line: out.demonis.gladiaView(),
      gapMs: 300,
    },
  ];
}

/** Versión del cliente que anuncia al login (`01-login/.../login/packet/Version.java:11-20`). */
const CLIENT_VERSION = "1.43.7e";

export function autoReplies(
  prev: SessionState,
  next: SessionState,
  packet: ServerPacket,
): Effect[] {
  switch (packet.kind) {
    // 01-login/.../login/LoginClient.java:39
    case "login.hello":
      if (next.phase !== "login" || next.account === null) return [];
      // Vuelta del cambio de personaje (`HS`): ticket en vez de contraseña.
      if (prev.account?.switchTicket != null) {
        return [
          send(out.login.version(CLIENT_VERSION, next.account.language)),
          send(out.login.switchTicket(prev.account.switchTicket)),
          send(out.login.queuePosition()),
        ];
      }
      return [
        send(out.login.version(CLIENT_VERSION, next.account.language)),
        { type: "sendCredentials", key: packet.key },
        send(out.login.queuePosition()),
      ];

    // Sprint 47 (H36): peticiones de un jugador ignorado, rechazadas sin preguntar.
    case "party.invite": {
      const me = next.character?.name.toLowerCase();
      if (packet.to.toLowerCase() !== me) return [];
      return next.social.ignored.includes(packet.from.toLowerCase())
        ? [send(out.hud.partyRefuse())]
        : [];
    }
    case "guild.invited":
      return next.social.ignored.includes(packet.fromName.toLowerCase())
        ? [send(out.guild.refuse(packet.fromId))]
        : [];
    case "exchange.request": {
      if (packet.toId !== next.character?.id) return [];
      const wire = next.actors.get(packet.fromId)?.wire;
      const name = wire?.type === "player" ? wire.name.toLowerCase() : null;
      return name !== null && next.social.ignored.includes(name)
        ? [send(out.exchange.leave())]
        : [];
    }

    // 02-game/src/game/GameClient.java:594-613: el game cierra tras `HS<ticket>`.
    case "basic.switchTicket":
      if (next.phase !== "login") return [];
      return [{ type: "closeLink" }, { type: "openLogin" }];

    // 01-login/.../login/packet/AccountQueue.java:134
    case "login.ok":
      return [send(out.login.serverList())];

    // 01-login/.../login/packet/ServerList.java:11-28
    case "login.serverCharacters": {
      const id = next.account?.selectedServerId ?? null;
      if (prev.account?.selectedServerId == null && id !== null) {
        return [send(out.login.selectServer(id))];
      }
      return [];
    }

    // 01-login/.../login/packet/ServerSelected.java:70-82: el login no cierra, lo cierra el cliente
    case "login.gameServer":
      return [
        { type: "closeLink" },
        { type: "openGame", host: packet.host, port: packet.port },
      ];

    // 02-game/src/game/GameClient.java:132,2145-2181
    case "game.hello": {
      const ticket = next.account?.ticket ?? null;
      if (ticket === null) return [];
      const id = Number(ticket);
      // Nunca debería pasar (en Demonis el ticket es el id de cuenta); sin id no hay `AT`.
      if (!Number.isSafeInteger(id) || id < 0) return [{ type: "closeLink" }];
      return [send(out.game.ticket(id))];
    }

    // 02-game/src/game/GameClient.java:2168-2174
    case "account.ticketAccepted":
      if (packet.encrypted) return [{ type: "closeLink" }];
      return [
        send(out.game.regionalVersion()),
        send(out.game.language(next.account?.language ?? "es")),
        send(out.game.characterList()),
      ];

    // 02-game/src/common/SocketManager.java:151-163; GameClient.java:2103-2115
    case "char.list": {
      if (prev.phase === "entering" || next.phase !== "entering") return [];
      const wanted = prev.account?.autoSelect.characterId ?? null;
      const chosen = packet.characters.find((c) => c.id === wanted);
      return chosen === undefined
        ? []
        : [send(out.game.selectCharacter(chosen.id))];
    }

    // 02-game/src/common/SocketManager.java:257-279; fight/Fight.java:1988-2013 (ASK en el mundo).
    // `YSS1` antes de `GC1`: sin él el game 1.8.102 no crea la partida
    // (02-game/src/game/GameClient.java:401-409,6395-6399).
    case "char.selected":
      return prev.phase === "world"
        ? []
        : [send(out.game.soulStoneSlot()), send(out.game.gameCreate())];

    // `GD` pide el mapa completo y descifrado (02-game/src/game/GameClient.java:6343-6345) y va
    // antes del `GI`. Un `GI` por `GDM`: el servidor ignora el segundo en menos de 800 ms
    // (02-game/src/game/GameClient.java:6357-6383).
    case "map.data":
      return [send(out.game.mapFull()), send(out.game.extraInfo())];

    // Sprint 29: el servidor no manda `YEM` solo; `YEQ` tras cada carga de mapa fuera de pelea
    // (02-game/src/game/GameClient.java:490-492, 542-545: sin respuesta en pelea).
    case "map.loaded":
      return prev.map?.loaded !== true &&
        next.map?.loaded === true &&
        next.phase === "world" &&
        next.fight === null
        ? [send(out.demonis.edgeQuery())]
        : [];

    // 02-game/src/game/GameHandler.java:129-139 (comentado en el servidor; defensivo)
    case "basic.rping":
      return [send(out.basic.rpong(packet.payload))];

    // Sprint 29 T2: con el diario abierto, un aviso de misión (`Im054/055/056`, `cs` de fin de
    // misión o de búsqueda) pide `QL` (y `QS` de la abierta) con el hueco de 1 s por clave.
    case "info.message":
    case "chat.server":
      return [
        ...(next.quests.open &&
        next.phase === "world" &&
        isQuestStalePacket(packet)
          ? questRefreshEffects(next.quests)
          : []),
        ...gladiaServerPendingView(prev, next),
      ];
    // Sprint 29 T6: un `BN` que ningún `GKK` explica, con partida de Gladiatrool, delata una
    // transacción pendiente del servidor (02-game/src/game/GameClient.java:190-194). Solo
    // `YGA|view` la resuelve; el estado (`reduceGladiatrool`) ya cerró la espera y la puerta.
    case "basic.noop":
      return gladiaServerPendingView(prev, next);
    // Revisión final del sprint 29: el `YGS` que resuelve una confirmación pendiente detectada
    // durante la entrada (`isEnteringBn`) deja repetir `YSS1` y `GC1`, que el servidor descartó.
    case "demonis.gladiaState":
      return prev.phase === "entering" &&
        next.phase === "entering" &&
        prev.demonis.gladiatrool.awaiting?.action === ENTERING_BN_ACTION
        ? [send(out.game.soulStoneSlot()), send(out.game.gameCreate())]
        : [];

    default:
      return [];
  }
}
