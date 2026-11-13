/**
 * Ilustración del turno de la sesión activa (sprint 51, resto de H50; `StringCourse` del Flash).
 * Sale al empezar cada turno no pasivo de la pelea en curso (`Game.as:383-390`) con
 * `combat.turnIllustration` encendido; el atajo `toggleTurnIllustration` (`Mayús+1`,
 * `KeyManager.as:616-619`) la enciende o la apaga.
 */

import {
  type LangData,
  type SessionState,
  selectTimeline,
} from "@dc/game-core";
import {
  getSettings,
  setSetting,
  TURN_ILLUSTRATION_MS,
  TurnIllustration,
  useSetting,
  useShortcut,
} from "@dc/ui";
import { type ReactElement, useEffect, useMemo, useState } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { portraitUrl } from "./fighterData";

function TurnIllustrationHostBody({
  lang,
  assetsBaseUrl,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  state: SessionState | null;
}): ReactElement | null {
  const on = useSetting("combat.turnIllustration");
  useShortcut(
    "toggleTurnIllustration",
    () => {
      setSetting(
        "combat.turnIllustration",
        !getSettings().combat.turnIllustration,
      );
    },
    { context: "world" },
  );
  const fight = state?.fight ?? null;
  const turn = fight?.phase === "active" ? fight.turn : null;
  const key =
    turn === null || turn.passive
      ? null
      : `${state?.sessionId}:${turn.actorId}:${turn.startedAt}`;
  const [shownKey, setShownKey] = useState<string | null>(null);
  useEffect(() => {
    if (key === null || !on) {
      setShownKey(null);
      return;
    }
    setShownKey(key);
    const timer = setTimeout(() => setShownKey(null), TURN_ILLUSTRATION_MS);
    return () => clearTimeout(timer);
  }, [key, on]);
  const row = useMemo(() => {
    if (state === null || turn === null) return undefined;
    return selectTimeline(state, lang).find((r) => r.id === turn.actorId);
  }, [state, lang, turn]);
  if (shownKey === null || shownKey !== key || row === undefined || row.hidden)
    return null;
  return (
    <TurnIllustration
      key={shownKey}
      name={row.name}
      level={row.level}
      team={row.team}
      artwork={
        row.gfxId === null
          ? null
          : `${assetsBaseUrl}artworks/big/${row.gfxId}.webp`
      }
      portrait={portraitUrl(assetsBaseUrl, row)}
    />
  );
}

export const TurnIllustrationHost = withDeferredSession(
  TurnIllustrationHostBody,
);
