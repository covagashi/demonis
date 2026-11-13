/**
 * Diálogo de duelo de la sesión activa (sprint 18, T6). `SessionState.duel` trae el reto pendiente
 * (`GA;900`): si el propio es el retado, Aceptar y Rechazar; si es el retador, un aviso con
 * Cancelar. Las tres salidas son intenciones (`acceptChallenge`, `refuseChallenge`) con el id del
 * otro jugador, como en el Flash (`GA901<id>`, `GA902<id>`).
 */

import type { SessionState } from "@dc/game-core";
import { DuelDialog, useActiveSessionDo } from "@dc/ui";
import type { ReactElement } from "react";
import { withDeferredSession } from "../hud/deferredSession";

function DuelHostBody({
  state,
}: {
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const duel = state?.duel ?? null;
  const ownId = state?.character?.id;
  if (state === null || duel === null || ownId === undefined) return null;
  const challenged = duel.to === ownId;
  if (!challenged && duel.from !== ownId) return null;
  const otherId = challenged ? duel.from : duel.to;
  const wire = state.actors.get(otherId)?.wire;
  const otherName = wire?.type === "player" ? wire.name : String(otherId);
  return (
    <DuelDialog
      key={`${state.sessionId}:${duel.from}:${duel.to}`}
      sessionId={state.sessionId}
      role={challenged ? "challenged" : "challenger"}
      otherName={otherName}
      onAccept={() => void send({ type: "acceptChallenge", playerId: otherId })}
      onRefuse={() => void send({ type: "refuseChallenge", playerId: otherId })}
    />
  );
}

export const DuelHost = withDeferredSession(DuelHostBody);
