/**
 * Retos y efectos del jugado en la columna de estado bajo el retrato (sprint 54, T7; maqueta v16b
 * `.cards`): `FightStatus` con los datos de la sesión activa. Va en el hueco `fightStatus` de
 * `FloatingHud` (`ActiveBanner`) para no pisarse con las bonificaciones. Las líneas del chat al
 * cumplirse o fallar un reto siguen en `ActiveFightHud`.
 */

import {
  type LangData,
  type SessionState,
  selectPlayedId,
} from "@dc/game-core";
import { FightStatus, t, useActiveSessionDo } from "@dc/ui";
import type { ReactElement } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { pushFightNotice } from "../hud/fightLog";
import { fightReasonText } from "../world/WorldInput";
import { challengeInfo, effectChips, timelineRows } from "./fighterData";

function FightStatusHostBody({
  lang,
  assetsBaseUrl,
  now = Date.now,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  /** Reloj de la sesión (`Clock.now`), para las líneas de rechazo en el chat. */
  now?: () => number;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const fight = state?.fight ?? null;
  if (state === null || fight === null) return null;
  const playedId = selectPlayedId(state);
  // El objetivo del reto lleva su nivel y el icono sale del lang (sprint 50, H43;
  // `FightChallengeData.as`).
  const infoOf = (type: number) => {
    const challenge = fight.challenges.find((c) => c.type === type);
    const id = challenge?.targetId ?? null;
    const row =
      id === null
        ? undefined
        : timelineRows(state, lang).find((r) => r.id === id);
    const target =
      row === undefined
        ? null
        : t("fight.challenge.target", { name: row.name, level: row.level });
    return challengeInfo(lang, type, target, assetsBaseUrl);
  };
  return (
    <FightStatus
      challenges={fight.challenges}
      challengeInfo={infoOf}
      onShowTarget={(type) => {
        const result = send({
          type: "fightChallengeTarget",
          challengeType: type,
        });
        if (!result.ok) {
          pushFightNotice(
            state.sessionId,
            fightReasonText(result.reason),
            now(),
          );
        }
      }}
      effects={playedId === null ? [] : effectChips(state, lang, playedId)}
    />
  );
}

export const FightStatusHost = withDeferredSession(FightStatusHostBody);
