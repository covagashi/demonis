/**
 * Resultado de pelea de la sesión activa (sprint 18, T6). Al llegar `GE` (`FightState.result`, y
 * `lastFightResult` cuando el mapa ya se ha recargado) abre la ventana completa o la compacta según
 * `combat.lightEndFight`; el enlace del chat la reabre. Es la ventana de `GameResult` y
 * `GameResultLight` del Flash: el compacto sin datos del propio cae al completo.
 */

import {
  type FightResult,
  type LangData,
  type SessionState,
  selectFightResultView,
} from "@dc/game-core";
import { FightResultCompact, FightResultWindow, useSetting } from "@dc/ui";
import { type ReactElement, useEffect, useRef } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { useItemIconResolver } from "../panels/itemIcons";
import { useFightSettings } from "../settings/useFightSettings";
import { challengeInfo } from "./fighterData";
import {
  closeFightResult,
  openFightResult,
  useFightResultPanel,
} from "./resultStore";

/** Último resultado de la sesión: el de la pelea que acaba de terminar o el de la anterior. */
export function currentFightResult(state: SessionState): FightResult | null {
  return state.fight?.result ?? state.lastFightResult;
}

function FightResultHostBody({
  lang,
  assetsBaseUrl,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  state: SessionState | null;
}): ReactElement | null {
  // Sin esto el botín salía con el «?» de relleno aunque el inventario tuviera el icono.
  const itemIcon = useItemIconResolver(lang, assetsBaseUrl);
  const { resultMode } = useFightSettings();
  // Sprint 30 (T6a): `combat.hideFightResult` no abre la ventana sola; el enlace del chat la reabre.
  const hideFightResult = useSetting("combat.hideFightResult");
  const sessionId = state?.sessionId ?? "";
  const panel = useFightResultPanel(sessionId);
  const result = state === null ? null : currentFightResult(state);
  // Último resultado visto por sesión: al montar o cambiar de héroe no se abre el de una pelea vieja.
  const seen = useRef(new Map<string, FightResult | null>());
  useEffect(() => {
    if (sessionId === "") return;
    if (!seen.current.has(sessionId)) {
      seen.current.set(sessionId, result);
      return;
    }
    if (seen.current.get(sessionId) === result) return;
    seen.current.set(sessionId, result);
    if (result !== null && !hideFightResult) {
      openFightResult(sessionId, resultMode);
    }
  }, [sessionId, result, resultMode, hideFightResult]);

  if (state === null || result === null || !panel.open) return null;
  const view = selectFightResultView(result, state, lang);
  // El objetivo del reto no se enseña en el resultado: solo nombre, icono y estado.
  const challengeOf = (type: number) =>
    challengeInfo(lang, type, null, assetsBaseUrl);
  const close = (): void => closeFightResult(sessionId);
  if (panel.mode === "compact" && view.me !== null) {
    return (
      <FightResultCompact
        key={sessionId}
        sessionId={sessionId}
        view={view}
        itemIcon={itemIcon}
        challengeInfo={challengeOf}
        onExpand={() => openFightResult(sessionId, "full")}
        onClose={close}
      />
    );
  }
  return (
    <FightResultWindow
      key={sessionId}
      sessionId={sessionId}
      view={view}
      itemIcon={itemIcon}
      challengeInfo={challengeOf}
      onCompact={() => openFightResult(sessionId, "compact")}
      onClose={close}
    />
  );
}

export const FightResultHost = withDeferredSession(FightResultHostBody);
