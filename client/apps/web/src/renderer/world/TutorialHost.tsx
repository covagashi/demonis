/**
 * Capa del minijuego de la sesión activa (sprint 52, H17): texto centrado, cuenta atrás y botón
 * «Salir del modo guía» (`TutorialOverlay`). Los actores, movimientos y bocadillos del guion ya
 * están en el estado de la sesión y los pinta el mundo.
 */

import type { SessionState, TutorialState } from "@dc/game-core";
import { TutorialOverlay, useActiveSession, useActiveSessionDo } from "@dc/ui";
import { type ReactElement, useEffect, useState } from "react";

const selectTutorial = (s: SessionState | null): TutorialState | null =>
  s?.world.tutorial ?? null;
const selectIsGm = (s: SessionState | null): boolean =>
  s?.account?.isGm === true;

/** Cada cuánto se repinta la cuenta atrás y se mira si venció el texto centrado. */
const REPAINT_MS = 250;

export function TutorialHost({
  now,
}: {
  now: () => number;
}): ReactElement | null {
  const tutorial = useActiveSession(selectTutorial);
  const isGm = useActiveSession(selectIsGm);
  const send = useActiveSessionDo();
  const [, repaint] = useState(0);
  const running = tutorial?.phase === "running";
  const timed =
    running && (tutorial.chrono !== null || tutorial.centerText?.until != null);
  useEffect(() => {
    if (!timed) return;
    const timer = setInterval(() => repaint((n) => n + 1), REPAINT_MS);
    return () => clearInterval(timer);
  }, [timed]);
  if (!running || tutorial.script === null) return null;
  const t = now();
  const center = tutorial.centerText;
  const chrono = tutorial.chrono;
  const left =
    chrono === null
      ? null
      : Math.ceil((chrono.startedAt + chrono.durationMs - t) / 1000);
  return (
    <TutorialOverlay
      centerText={
        center === null || (center.until !== null && t >= center.until)
          ? null
          : { text: center.text, background: center.background }
      }
      secondsLeft={left === null || left <= 0 ? null : left}
      // `TutorialManager.start`: el botón solo si el guion se puede cancelar o la cuenta es de MJ.
      canCancel={tutorial.script.canCancel || isGm}
      onCancel={() => void send({ type: "tutorialCancel" })}
    />
  );
}
