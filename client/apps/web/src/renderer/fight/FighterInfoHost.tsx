/**
 * Ficha del luchador (sprint 50, H42) en el hueco `hudWindows`: la de `fighterInfoStore` para la
 * sesión activa, con los datos vivos de `selectFighterInfo`. Se cierra sola al acabar la pelea o
 * si el luchador ya no está.
 */

import {
  type LangData,
  type SessionState,
  selectFighterInfo,
  selectPlayedTeam,
  selectTimeline,
} from "@dc/game-core";
import { FighterInfoWindow } from "@dc/ui";
import { type ReactElement, useEffect, useMemo } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { portraitUrl } from "./fighterData";
import { closeFighterInfo, useFighterInfo } from "./fighterInfoStore";

function FighterInfoHostBody({
  lang,
  assetsBaseUrl,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  state: SessionState | null;
}): ReactElement | null {
  const sessionId = state?.sessionId ?? "";
  const fighterId = useFighterInfo(sessionId);
  const inFight = state?.fight != null;
  useEffect(() => {
    if (!inFight && sessionId !== "") closeFighterInfo(sessionId);
  }, [inFight, sessionId]);
  const info = useMemo(
    () =>
      state === null || fighterId === null
        ? null
        : selectFighterInfo(state, lang, fighterId),
    [state, lang, fighterId],
  );
  if (state === null || info === null) return null;
  const row = selectTimeline(state, lang).find((r) => r.id === info.id);
  const own = selectPlayedTeam(state);
  return (
    <FighterInfoWindow
      sessionId={sessionId}
      info={info}
      portrait={row === undefined ? null : portraitUrl(assetsBaseUrl, row)}
      {...(own === null ? {} : { side: info.team === own ? "own" : "rival" })}
      effectIcon={(c) => `${assetsBaseUrl}icons/effects/${c}.svg`}
      stateIcon={(id) => `${assetsBaseUrl}icons/states/${id}.svg`}
      onClose={() => closeFighterInfo(sessionId)}
    />
  );
}

export const FighterInfoHost = withDeferredSession(FighterInfoHostBody);
