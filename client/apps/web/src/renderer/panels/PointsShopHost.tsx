/**
 * Tienda de Pippop de la sesión activa (sprint 42, T3). Se abre sola al llegar `ECK20` (la pide
 * `pointsShopOpen`, el comando `.boutique`) y se cierra con `EV` o con la «x», que envía
 * `leaveExchange`. «Apoyar a Pippop» abre la ventana de apoyo (`SupportHost`).
 */

import {
  type LangData,
  type SessionState,
  selectPointsShop,
} from "@dc/game-core";
import { PointsShop, useActiveSession, useActiveSessionDo } from "@dc/ui";
import type { ReactElement } from "react";

import { useItemIconResolver } from "./itemIcons";
import { openWindow } from "./windowStore";

const selectState = (s: SessionState | null): SessionState | null => s;

export function PointsShopHost({
  lang,
  assetsBaseUrl,
}: {
  lang: LangData;
  assetsBaseUrl: string;
}): ReactElement | null {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  const iconFor = useItemIconResolver(lang, assetsBaseUrl);
  if (state === null) return null;
  const view = selectPointsShop(state);
  if (!view.open) return null;
  return (
    <PointsShop
      key={state.sessionId}
      view={view}
      lang={lang}
      iconFor={iconFor}
      onBuy={(templateId) => void send({ type: "pointsShopBuy", templateId })}
      onSupport={() => openWindow("support")}
      onClose={() => void send({ type: "leaveExchange" })}
    />
  );
}
