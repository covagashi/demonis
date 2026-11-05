/**
 * Ventana de amigos y enemigos de la sesión activa (sprint 23, T8). `@dc/ui` es presentacional;
 * aquí se pasan el estado, las intenciones (`session.do`), el nombre de la clase (lang `classes`),
 * la cara del gfx (`artworks/faces/<gfx>.webp`) y el relleno del chat para el mensaje privado.
 * Se abre desde el botón Amigos del menú del banner o con `F` (`panelStore`).
 */

import {
  type LangData,
  modernClassById,
  type SessionState,
} from "@dc/game-core";
import {
  chatPrefill,
  FriendsPanel,
  useActiveSession,
  useActiveSessionDo,
} from "@dc/ui";
import { type ReactElement, useCallback } from "react";

import { setPanelOpen, useOpenPanels } from "./panelStore";

const selectState = (s: SessionState | null): SessionState | null => s;

function classNameOf(lang: LangData, classId: number): string {
  const modern = modernClassById(classId);
  if (modern !== undefined) return modern.name;
  const classes = (
    lang as { classes?: { G?: Record<string, { sn?: unknown }> } }
  ).classes;
  const sn = classes?.G?.[String(classId)]?.sn;
  return typeof sn === "string" ? sn : "";
}

export function FriendsHost({
  lang,
  assetsBaseUrl,
}: {
  lang: LangData;
  assetsBaseUrl: string;
}): ReactElement | null {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  const open = useOpenPanels().includes("friends");
  const className = useCallback(
    (classId: number) => classNameOf(lang, classId),
    [lang],
  );
  const face = useCallback(
    (gfx: number) => `${assetsBaseUrl}artworks/faces/${gfx}.webp`,
    [assetsBaseUrl],
  );
  if (!open || state === null || state.phase !== "world") return null;
  return (
    <FriendsPanel
      key={state.sessionId}
      state={state}
      onIntent={send}
      classNameOf={className}
      faceFor={face}
      onWhisper={(name) => chatPrefill(state.sessionId, `/w ${name} `)}
      initialPosition={{ x: 330, y: 40 }}
      onClose={() => setPanelOpen("friends", false)}
    />
  );
}
