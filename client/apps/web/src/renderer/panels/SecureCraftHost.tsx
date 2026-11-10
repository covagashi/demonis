/**
 * Taller con cliente de la sesión activa (sprint 48, H23). Se abre con `ERK<a>|<b>|12|13` (petición)
 * y `ECK12`/`ECK13` (ventana); lo cierra el `EV`. «Mensaje privado» rellena el chat con `/w`.
 */

import type { LangData, SessionState } from "@dc/game-core";
import {
  chatPrefill,
  SecureCraftPanel,
  useActiveSession,
  useActiveSessionDo,
} from "@dc/ui";
import type { ReactElement } from "react";

import { useItemIconResolver } from "./itemIcons";

const selectState = (s: SessionState | null): SessionState | null => s;

function rec(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : undefined;
}

export function SecureCraftHost({
  lang,
  assetsBaseUrl,
}: {
  lang: LangData;
  assetsBaseUrl: string;
}): ReactElement | null {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  const iconFor = useItemIconResolver(lang, assetsBaseUrl);
  if (state === null || state.phase !== "world") return null;
  const sessionId = state.sessionId;
  return (
    <SecureCraftPanel
      state={state}
      lang={lang}
      onIntent={send}
      onWhisper={(name) => chatPrefill(sessionId, `/w ${name} `)}
      skillName={(id) => {
        const d = rec(rec(rec(lang.skills)?.SK)?.[String(id)])?.d;
        return typeof d === "string" && d !== "" ? d : `#${id}`;
      }}
      iconFor={iconFor}
    />
  );
}
