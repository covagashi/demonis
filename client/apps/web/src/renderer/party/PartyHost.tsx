/**
 * Marcos del grupo de la sesión activa (sprint 23, T7) para el hueco `hudLeft` de `GameLayout`.
 * `@dc/ui` es presentacional; aquí se pasan el estado, las intenciones (`session.do`) y el retrato
 * de la clase. Susurrar prefija el chat (`/w <nombre> `) con la cola de `chatPrefill`.
 */

import type { SessionState } from "@dc/game-core";
import { chatPrefill, PartyFrames, useActiveSessionDo } from "@dc/ui";
import { type ReactElement, useCallback, useEffect, useMemo } from "react";
import { withDeferredSession } from "../hud/deferredSession";

/** Clave de lo que cambia la posición de los miembros: mi mapa y quién está en el grupo. */
function locateKey(state: SessionState | null): string | null {
  const party = state?.party;
  if (state === null || party == null || party.members.size < 2) return null;
  return `${state.map?.id ?? "-"}:${[...party.members.keys()].join(",")}`;
}

function PartyHostBody({
  assetsBaseUrl,
  state,
}: {
  assetsBaseUrl: string;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const sessionId = state?.sessionId ?? null;
  const key = locateKey(state);

  // `IH` solo llega como respuesta a `PW`: se pide al cambiar de mapa o de miembros para saber
  // quién está lejos (`PartyState.locations`).
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` resume el estado que importa
  useEffect(() => {
    if (key !== null) void send({ type: "locateParty" });
  }, [key, send]);

  const portraitUrl = useMemo(
    () => (gfx: number) => `${assetsBaseUrl}artworks/mini/${gfx}.webp`,
    [assetsBaseUrl],
  );
  const onWhisper = useCallback(
    (name: string) => {
      if (sessionId !== null) chatPrefill(sessionId, `/w ${name} `);
    },
    [sessionId],
  );
  if (state === null || state.phase !== "world" || state.character === null) {
    return null;
  }
  return (
    <PartyFrames
      party={state.party}
      selfId={state.character.id}
      selfName={state.character.name}
      mapId={state.map?.id ?? null}
      inFight={state.fight != null}
      portraitUrl={portraitUrl}
      onIntent={send}
      onWhisper={onWhisper}
    />
  );
}

export const PartyHost = withDeferredSession(PartyHostBody);
