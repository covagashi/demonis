/**
 * Diario de misiones de la sesión activa (sprint 29, T4). Se abre y cierra con `Q` y con el botón
 * «Misiones» del menú del banner (`panelStore`). Al abrir manda `questsOpen` (pide `QL` y activa el
 * refresco automático) y al cerrar `questsClose`, siempre a la sesión que abrió el diario. El
 * enlace de posición de un objetivo pone la bandera del minimapa (la misma función que los enlaces
 * `[x,y]` del chat) y abre el mapa del mundo con esa casilla marcada, como pide la maqueta v13.
 */

import {
  type LangData,
  type SessionState,
  selectQuestJournal,
} from "@dc/game-core";
import {
  QuestJournalWindow,
  useActiveSessionDo,
  useActiveSessionHandle,
  useShortcut,
} from "@dc/ui";
import { type ReactElement, useCallback, useEffect, useMemo } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { setMapFlag } from "../hud/flagStore";
import { JobItemIcon } from "./jobIcons";
import { setPanelOpen, togglePanel, useOpenPanels } from "./panelStore";
import { setWorldMapPin } from "./worldMapPin";

/** Atajo `openQuests` (`Q`): abre y cierra el diario con el mundo en pantalla. */
function useQuestsShortcut(active: boolean): void {
  useShortcut(
    "openQuests",
    () => {
      if (!active) return false;
      togglePanel("quests");
    },
    { context: "world" },
  );
}

function QuestsHostBody({
  lang,
  assetsBaseUrl,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const session = useActiveSessionHandle();
  const open = useOpenPanels().includes("quests");
  const inWorld = state !== null && state.phase === "world";
  useQuestsShortcut(inWorld);
  const sessionId = state?.sessionId;
  const quests = state?.quests;

  // `questsOpen` al abrir y `questsClose` al cerrar o al cambiar de sesión, a la sesión que abrió.
  const active = open && inWorld && session !== undefined;
  useEffect(() => {
    if (!active || session === undefined) return;
    session.do({ type: "questsOpen" });
    return () => {
      session.do({ type: "questsClose" });
    };
  }, [active, session]);

  const journal = useMemo(
    () => (quests === undefined ? null : selectQuestJournal(quests, lang)),
    [quests, lang],
  );
  const onSelect = useCallback(
    (id: number) => void send({ type: "questDetail", id }),
    [send],
  );
  const onRetry = useCallback(() => void send({ type: "questsOpen" }), [send]);
  const onPosition = useCallback(
    (x: number, y: number) => {
      if (sessionId === undefined) return;
      setMapFlag(sessionId, { x, y });
      setWorldMapPin(sessionId, { x, y });
      setPanelOpen("worldMap", true);
    },
    [sessionId],
  );
  const renderItemIcon = useCallback(
    (itemId: number, size: number) => (
      <JobItemIcon
        baseUrl={assetsBaseUrl}
        lang={lang}
        itemId={itemId}
        size={size}
      />
    ),
    [assetsBaseUrl, lang],
  );

  if (!open || !inWorld || journal === null || sessionId === undefined)
    return null;
  return (
    <QuestJournalWindow
      key={sessionId}
      journal={journal}
      onSelect={onSelect}
      onPosition={onPosition}
      onRetry={onRetry}
      onClose={() => setPanelOpen("quests", false)}
      renderItemIcon={renderItemIcon}
    />
  );
}

export const QuestsHost = withDeferredSession(QuestsHostBody);
