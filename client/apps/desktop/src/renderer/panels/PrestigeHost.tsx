/**
 * Ventana Prestigio de la sesión activa (sprint 28, T7). Se abre con `useWindowOpen("prestige")`
 * (corona de Características, `windowStore.ts`). Al abrirla manda `prestigeOpen` (`YPR|OPEN`:
 * estado y catálogo) por `session.do`; cada `ZPR|S` posterior llega solo (también tras cada `As`) y
 * actualiza la ventana sin pedir nada. Recibir un `ZPR|S` nunca abre la ventana.
 */

import type { SessionState } from "@dc/game-core";
import {
  PrestigeWindow,
  t,
  useActiveSession,
  useActiveSessionDo,
} from "@dc/ui";
import { type ReactElement, useEffect, useState } from "react";

import { setWindowOpen, useWindowOpen } from "./windowStore";

const selectState = (s: SessionState | null): SessionState | null => s;

export function PrestigeHost(): ReactElement | null {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  const open = useWindowOpen("prestige");
  const [error, setError] = useState<string | null>(null);
  const world = state?.phase === "world";
  const sessionId = state?.sessionId ?? null;

  // `prestigeOpen` al abrir y al cambiar de héroe con la ventana abierta.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `send` cambia con la sesión; basta `sessionId`
  useEffect(() => {
    if (!open || !world) return;
    const result = send({ type: "prestigeOpen" });
    setError(result.ok ? null : t("panels.prestige.refused"));
  }, [open, world, sessionId]);

  if (!open || state === null || !world) return null;
  return (
    <PrestigeWindow
      key={state.sessionId}
      prestige={state.demonis.prestige}
      level={state.character?.level ?? null}
      error={error}
      onClose={() => setWindowOpen("prestige", false)}
    />
  );
}
