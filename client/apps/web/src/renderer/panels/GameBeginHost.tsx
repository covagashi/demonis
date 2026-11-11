/**
 * Bienvenida tras crear personaje (sprint 53, H75): con `state.world.gameBegin === "welcome"`
 * (`TB` y, después, el fin de la cinemática 8) sale `AskGameBegin` con los textos
 * `POPUP_GAME_BEGINNING_*` del lang; Aceptar manda `gameBeginOk` (`AskGameBegin.as:41-48`).
 */

import type { LangData, SessionState } from "@dc/game-core";
import {
  GameBeginWindow,
  t,
  useActiveSession,
  useActiveSessionDo,
} from "@dc/ui";
import type { ReactElement } from "react";

const selectWelcome = (s: SessionState | null): boolean =>
  s?.world.gameBegin === "welcome";

function langText(lang: LangData, key: string, fallback: string): string {
  const base = lang.lang as Record<string, unknown> | undefined;
  const v = base?.[key];
  return typeof v === "string" && v !== "" ? v : fallback;
}

export function GameBeginHost({
  lang,
}: {
  lang: LangData;
}): ReactElement | null {
  const welcome = useActiveSession(selectWelcome);
  const send = useActiveSessionDo();
  if (!welcome) return null;
  return (
    <GameBeginWindow
      title={langText(lang, "POPUP_GAME_BEGINNING_TITLE", t("gameBegin.title"))}
      subtitle={langText(
        lang,
        "POPUP_GAME_BEGINNING_SUBTITLE",
        t("gameBegin.subtitle"),
      )}
      paragraphs={[1, 2, 3].map((n) =>
        langText(lang, `POPUP_GAME_BEGINNING_PARAGRAPH${n}`, ""),
      )}
      okLabel={langText(lang, "OK", t("gameBegin.ok"))}
      onOk={() => void send({ type: "gameBeginOk" })}
    />
  );
}
