/**
 * Cliente `YHT` de una conexión (sprint 20, T3). Firma congelada por T1 (`docs/heroes.md` §11).
 * `seq` crece desde 1 solo en acciones y es por conexión (`HeroTeamActions.java:63`); `read`
 * respeta 400 ms (`HeroTeamProtocol.java:35`); 16 pendientes como mucho; 10 s sin respuesta =
 * `uncertain` sin reenvío (I9). Todo sale por `options.session` (I8).
 */

import type { TimerHandle } from "../clock";
import type { Intent } from "../intents/types";
import {
  HERO_TEAM_LIMITS,
  type HeroTeamAction,
  type HeroTeamLocalReason,
  type HeroTeamReply,
  type HeroTeamRequestKind,
} from "../state/heroTeam";
import type { SessionState } from "../state/types";
import { translateServerMessage } from "./messages";
import type { TeamClient, TeamClientOptions } from "./types";

/** Texto del `uncertain` por tiempo agotado (sprint 20, T3, paso 4). */
export const TEAM_TIMEOUT_MESSAGE =
  "Sin confirmación del servidor; no se repite";

interface Pending {
  readonly uuid: string;
  readonly kind: HeroTeamRequestKind;
  readonly resolve: (reply: HeroTeamReply) => void;
  /** Temporizador de espera del hueco de `read` o de los 10 s, según el momento. */
  timer: TimerHandle | null;
  sent: boolean;
}

export function createTeamClient(options: TeamClientOptions): TeamClient {
  const { session, clock, uuid: newUuid } = options;
  const pending = new Map<string, Pending>();
  /** Primer instante en que puede salir el siguiente `read` (hueco de 400 ms por personaje). */
  let nextReadAt = Number.NEGATIVE_INFINITY;
  let seq = 0;
  let closed = false;

  function local(
    uuid: string,
    reason: HeroTeamLocalReason,
    status: "refused" | "uncertain",
    message: string,
  ): HeroTeamReply {
    return {
      uuid,
      at: clock.now(),
      raw: null,
      json: null,
      character: null,
      status,
      message,
      error: message,
      grant: null,
      snapshot: null,
      sets: null,
      items: null,
      local: reason,
    };
  }

  function finish(entry: Pending, reply: HeroTeamReply): void {
    if (pending.get(entry.uuid) !== entry) return;
    pending.delete(entry.uuid);
    if (entry.timer !== null) clock.clearTimeout(entry.timer);
    entry.timer = null;
    entry.resolve(reply);
  }

  /** Valida la respuesta del servidor contra la sesión y el tipo de petición. */
  function accept(
    entry: Pending,
    reply: HeroTeamReply,
    state: SessionState,
  ): HeroTeamReply {
    if (reply.error !== null) {
      // «Réponse indisponible» (`HeroTeamProtocol.java:30`) puede llegar con la acción ya
      // ejecutada: para una acción es `uncertain`, como en `team-actions.cjs`.
      const text = translateServerMessage(reply.error);
      return local(
        entry.uuid,
        "identity",
        entry.kind === "action" ? "uncertain" : "refused",
        `El servidor no pudo responder: ${text}`,
      );
    }
    const own = state.character === null ? null : String(state.character.id);
    const from = reply.snapshot?.character ?? reply.character;
    if (own === null || (from !== null && from !== own)) {
      return local(
        entry.uuid,
        "identity",
        "refused",
        "La respuesta es de otro personaje; se descarta",
      );
    }
    const complete =
      entry.kind === "read" ? reply.snapshot !== null : reply.status !== null;
    if (!complete) {
      return local(
        entry.uuid,
        "identity",
        "refused",
        "Respuesta incompleta del servidor; se descarta",
      );
    }
    return reply;
  }

  function onState(state: SessionState): void {
    if (pending.size === 0) return;
    const gone = state.phase === "closed";
    for (const entry of [...pending.values()]) {
      if (!entry.sent) {
        if (gone) {
          finish(
            entry,
            local(entry.uuid, "closed", "uncertain", "Conexión cerrada"),
          );
        }
        continue;
      }
      const reply = state.demonis.heroTeam.replies.get(entry.uuid);
      if (reply !== undefined) {
        finish(entry, accept(entry, reply, state));
      } else if (gone) {
        finish(
          entry,
          local(
            entry.uuid,
            "closed",
            "uncertain",
            "Conexión cerrada sin respuesta; no se repite",
          ),
        );
      }
    }
  }

  const unsubscribe = session.subscribe(onState);

  function armTimeout(entry: Pending): void {
    entry.timer = clock.setTimeout(() => {
      entry.timer = null;
      finish(
        entry,
        local(entry.uuid, "timeout", "uncertain", TEAM_TIMEOUT_MESSAGE),
      );
    }, HERO_TEAM_LIMITS.timeoutMs);
  }

  function send(
    entry: Pending,
    action: HeroTeamAction | undefined,
    args: readonly string[],
  ): void {
    entry.timer = null;
    // Pudo cerrarse o cambiar de fase mientras esperaba su hueco.
    const state = session.getState();
    if (
      state.character === null ||
      (state.phase !== "entering" && state.phase !== "world")
    ) {
      finish(
        entry,
        local(
          entry.uuid,
          "phase",
          "refused",
          "El personaje no está en el mundo; no se envía",
        ),
      );
      return;
    }
    let intent: Intent;
    switch (entry.kind) {
      case "read":
        intent = { type: "heroTeamRead", uuid: entry.uuid };
        break;
      case "sets":
      case "consumables":
        intent = {
          type: "heroTeamQuery",
          uuid: entry.uuid,
          what: entry.kind,
        };
        break;
      case "quests":
        intent = {
          type: "heroTeamQuests",
          uuid: entry.uuid,
          token: args[0] ?? "",
          page: Number(args[1] ?? "0"),
        };
        break;
      default: {
        seq += 1;
        intent = {
          type: "heroTeamAction",
          uuid: entry.uuid,
          action: action as HeroTeamAction,
          seq,
          args,
        };
      }
    }
    // Se marca antes de enviar: la respuesta puede llegar dentro de `do` en un transporte síncrono.
    entry.sent = true;
    const result = session.do(intent);
    if (!result.ok) {
      finish(
        entry,
        local(
          entry.uuid,
          result.reason === "phase" ? "phase" : "invalid",
          "refused",
          result.reason === "phase"
            ? "El personaje no está en el mundo; no se envía"
            : "Petición no válida o demasiado larga; no se envía",
        ),
      );
      return;
    }
    if (pending.get(entry.uuid) === entry) armTimeout(entry);
  }

  function request(
    kind: HeroTeamRequestKind,
    action?: HeroTeamAction,
    args: readonly string[] = [],
  ): Promise<HeroTeamReply> {
    if (closed) {
      return Promise.resolve(
        local("", "closed", "uncertain", "Cliente de equipo cerrado"),
      );
    }
    const state = session.getState();
    if (
      state.character === null ||
      (state.phase !== "entering" && state.phase !== "world")
    ) {
      return Promise.resolve(
        local(
          "",
          "phase",
          "refused",
          "El personaje no está en el mundo; no se envía",
        ),
      );
    }
    if (kind === "action") {
      if (action === undefined) {
        return Promise.resolve(
          local("", "invalid", "refused", "Falta la acción; no se envía"),
        );
      }
      if (state.fight !== null && action !== "world-follow") {
        return Promise.resolve(
          local(
            "",
            "fight",
            "refused",
            "El personaje está en combate; la acción no se envía",
          ),
        );
      }
    }
    if (pending.size >= HERO_TEAM_LIMITS.pending) {
      return Promise.resolve(
        local(
          "",
          "busy",
          "refused",
          "Demasiadas peticiones pendientes; no se envía",
        ),
      );
    }
    return new Promise<HeroTeamReply>((resolve) => {
      const entry: Pending = {
        uuid: newUuid(),
        kind,
        resolve,
        timer: null,
        sent: false,
      };
      pending.set(entry.uuid, entry);
      if (kind !== "read") {
        send(entry, action, args);
        return;
      }
      // `read`: el servidor ignora el que llega a menos de 400 ms del anterior (sin responder),
      // así que se reserva el siguiente hueco y se espera a él.
      const now = clock.now();
      const slot = Math.max(now, nextReadAt);
      nextReadAt = slot + HERO_TEAM_LIMITS.readGapMs;
      if (slot <= now) {
        send(entry, action, args);
      } else {
        entry.timer = clock.setTimeout(
          () => send(entry, action, args),
          slot - now,
        );
      }
    });
  }

  return {
    sessionId: session.id,
    request,
    pending: () => pending.size,
    close(): void {
      if (closed) return;
      closed = true;
      unsubscribe();
      for (const entry of [...pending.values()]) {
        finish(
          entry,
          local(
            entry.uuid,
            "closed",
            "uncertain",
            "Conexión cerrada sin respuesta; no se repite",
          ),
        );
      }
    },
  };
}
