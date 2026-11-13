/**
 * Tienda de PNJ de la sesión activa (sprint 22, T7). Se abre sola al recibir `ECK0` y se cierra
 * con `EV` (o con la «x», que envía `leaveExchange`). `@dc/ui` es presentacional: aquí se lee el
 * estado, las intenciones salen por `session.do` y los iconos por el resolutor del sprint 21.
 */

import type { LangData, SessionState } from "@dc/game-core";
import { type ItemPrices, NpcShop, useActiveSessionDo } from "@dc/ui";
import type { ReactElement } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { useItemIconResolver } from "./itemIcons";

function npcNameOf(state: SessionState, lang: LangData): string {
  const id = state.exchange?.npcId;
  const wire = id === undefined ? undefined : state.actors.get(id)?.wire;
  if (wire?.type !== "npc") return "";
  const names = (lang.npc as { N?: { d?: Record<string, { n?: unknown }> } })?.N
    ?.d;
  const name = names?.[String(wire.templateId)]?.n;
  return typeof name === "string" ? name : "";
}

function ShopHostBody({
  lang,
  assetsBaseUrl,
  prices,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  /** `prix` del servidor (`session/itemPrices.ts`); `null` si no se pudo leer. */
  prices?: ItemPrices | null;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const iconFor = useItemIconResolver(lang, assetsBaseUrl);
  const exchange = state?.exchange;
  if (
    state === null ||
    exchange == null ||
    exchange.type !== 0 ||
    exchange.phase !== "open" ||
    exchange.result !== undefined
  ) {
    return null;
  }
  return (
    <NpcShop
      key={state.sessionId}
      state={state}
      lang={lang}
      npcName={npcNameOf(state, lang)}
      iconFor={iconFor}
      {...(prices == null ? {} : { prices })}
      onIntent={send}
      onClose={() => void send({ type: "leaveExchange" })}
    />
  );
}

export const ShopHost = withDeferredSession(ShopHostBody);
