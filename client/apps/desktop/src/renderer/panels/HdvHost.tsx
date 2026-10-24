/**
 * Mercadillo (HDV) de la sesión activa (sprint 25, T6). Se abre solo al recibir `ECK11` (compra) o
 * `ECK10` (venta) y se cierra con `EV` (o con la «x», que envía `leaveExchange`). `@dc/ui` es
 * presentacional: aquí se lee el estado, las intenciones salen por `session.do` y los iconos por
 * el resolutor del sprint 21.
 *
 * Ganchos de T7: `onSellMode` y `onStats` son de momento funciones vacías (los botones se ven
 * activos, como en la maqueta); T7 conecta aquí el cambio a `ECK10` y el diálogo de estadísticas,
 * y pasa su panel de venta en `sellContent`.
 */

import type { LangData, SessionState } from "@dc/game-core";
import { HdvWindow, useActiveSession, useActiveSessionDo } from "@dc/ui";
import type { ReactElement } from "react";

import { useItemIconResolver } from "./itemIcons";

const selectState = (s: SessionState | null): SessionState | null => s;

/** Tipos de intercambio del mercadillo: 10 venta, 11 compra (`GameClient.java:5576, 5647`). */
const HDV_EXCHANGE_TYPES: readonly number[] = [10, 11];

const noop = (): void => {};

export function HdvHost({
  lang,
  assetsBaseUrl,
  now,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  /** Reloj de la sesión (el mismo que el mundo y el banner). */
  now: () => number;
}): ReactElement | null {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  const iconFor = useItemIconResolver(lang, assetsBaseUrl);
  const exchange = state?.exchange;
  if (
    state === null ||
    exchange == null ||
    !HDV_EXCHANGE_TYPES.includes(exchange.type) ||
    exchange.phase !== "open" ||
    exchange.hdv === undefined
  ) {
    return null;
  }
  return (
    <HdvWindow
      key={state.sessionId}
      state={state}
      lang={lang}
      now={now}
      iconFor={iconFor}
      onIntent={send}
      onClose={() => void send({ type: "leaveExchange" })}
      onSellMode={noop}
      onStats={noop}
    />
  );
}
