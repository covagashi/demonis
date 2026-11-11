/**
 * Cinemática de la sesión activa (sprint 52, H29): con `state.world.cinematic` (`GA;2;<id>;<n>`)
 * se reproduce `<assets>cinematics/<n>.mp4` (etapa `cinematics`) a pantalla completa; al acabar o
 * al saltarla, `cinematicEnd` (la introducción de `TB`, sprint 53 H75, como mucho 120 s). El mapa nuevo carga debajo, como en el Flash.
 */

import {
  INTRO_CINEMATIC_ID,
  INTRO_CINEMATIC_MAX_LEN,
  type SessionState,
} from "@dc/game-core";
import { CinematicOverlay, useActiveSession, useActiveSessionDo } from "@dc/ui";
import type { ReactElement } from "react";

const selectCinematic = (
  s: SessionState | null,
): SessionState["world"]["cinematic"] => s?.world.cinematic ?? null;

export function CinematicHost({
  assetsBaseUrl,
}: {
  assetsBaseUrl: string;
}): ReactElement | null {
  const cinematic = useActiveSession(selectCinematic);
  const send = useActiveSessionDo();
  if (cinematic === null) return null;
  return (
    <CinematicOverlay
      key={cinematic.seq}
      src={`${assetsBaseUrl}cinematics/${cinematic.id}.mp4`}
      onEnd={() => void send({ type: "cinematicEnd" })}
      {...(cinematic.id === INTRO_CINEMATIC_ID
        ? { maxSeconds: INTRO_CINEMATIC_MAX_LEN }
        : {})}
    />
  );
}
