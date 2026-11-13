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
import { PointsShop, useActiveSessionDo } from "@dc/ui";
import type { ReactElement } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { useItemIconResolver } from "./itemIcons";
import { openWindow } from "./windowStore";

function PointsShopHostBody({
  lang,
  assetsBaseUrl,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  state: SessionState | null;
}): ReactElement | null {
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

export const PointsShopHost = withDeferredSession(PointsShopHostBody);
