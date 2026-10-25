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
  useActiveSession,
  useActiveSessionDo,
  useActiveSessionHandle,
} from "@dc/ui";
import { type ReactElement, useCallback, useEffect, useMemo } from "react";

import { setMapFlag } from "../hud/flagStore";
import { JobItemIcon } from "./jobIcons";
import { setPanelOpen, togglePanel, useOpenPanels } from "./panelStore";
import { setWorldMapPin } from "./worldMapPin";

const selectState = (s: SessionState | null): SessionState | null => s;

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

/** `Q` abre y cierra el diario (sin modificadores y fuera de los campos de texto). */
function useQuestsShortcut(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent): void => {
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.shiftKey ||
        isEditable(event.target) ||
        event.key.toLowerCase() !== "q"
      ) {
        return;
      }
      togglePanel("quests");
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);
}

export function QuestsHost({
  lang,
  assetsBaseUrl,
}: {
  lang: LangData;
  assetsBaseUrl: string;
}): ReactElement | null {
  const state = useActiveSession(selectState);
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
