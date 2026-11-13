/**
 * Mercadillo (HDV) de la sesión activa (sprint 25, T6 y T7). Se abre solo al recibir `ECK11` (compra)
 * o `ECK10` (venta) y se cierra con `EV` (o con la «x», que envía `leaveExchange`). `@dc/ui` es
 * presentacional: aquí se lee el estado, las intenciones salen por `session.do` y los iconos por
 * el resolutor del sprint 21.
 *
 * T7: «Modo venta» y «Modo compra» mandan `hdvSwitchMode` (`ER10`/`ER11`; el servidor contesta `EV` y
 * el `ECK` del otro modo). «Estadísticas» (`MarketStats`) y «Mis ventas» (`SalesHistory`) son
 * ventanas aparte, como en la maqueta; sobreviven al cambio de modo y se cierran cuando el
 * mercadillo se cierra de verdad.
 */

import type { LangData, SessionState } from "@dc/game-core";
import {
  type HdvSnapshot,
  HdvWindow,
  MarketStats,
  SalesHistory,
  useActiveSessionDo,
} from "@dc/ui";
import {
  type ReactElement,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { useItemIconResolver } from "./itemIcons";

/** Tipos de intercambio del mercadillo: 10 venta, 11 compra (`GameClient.java:5644, 5694`). */
const HDV_EXCHANGE_TYPES: readonly number[] = [10, 11];

function HdvHostBody({
  lang,
  assetsBaseUrl,
  now,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  /** Reloj de la sesión (el mismo que el mundo y el banner). */
  now: () => number;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const iconFor = useItemIconResolver(lang, assetsBaseUrl);
  const [statsFor, setStatsFor] = useState<number | null>(null);
  const [history, setHistory] = useState(false);
  const switching = useRef(false);
  // Filtros, categoría y modelo del modo compra: la ventana se desmonta entre el `EV` y el `ECK`
  // del cambio de modo y se restauran al volver (maqueta `comercio.js`, estado `H`).
  const snapshot = useRef<HdvSnapshot | undefined>(undefined);
  const onSnapshot = useCallback((next: HdvSnapshot): void => {
    snapshot.current = next;
  }, []);
  const exchange = state?.exchange;
  const open =
    state !== null &&
    exchange != null &&
    HDV_EXCHANGE_TYPES.includes(exchange.type) &&
    exchange.phase === "open" &&
    exchange.hdv !== undefined;

  // Entre el `EV` y el `ECK` del cambio de modo no hay mercadillo: las ventanas aparte siguen.
  useEffect(() => {
    if (open) {
      switching.current = false;
    } else if (!switching.current) {
      snapshot.current = undefined;
      setStatsFor(null);
      setHistory(false);
    }
  }, [open]);

  if (state === null) return null;
  const switchMode = (mode: "buy" | "sell"): void => {
    const result = send({ type: "hdvSwitchMode", mode });
    if (result.ok) switching.current = true;
  };

  return (
    <>
      {open && (
        <HdvWindow
          key={state.sessionId}
          state={state}
          lang={lang}
          now={now}
          iconFor={iconFor}
          onIntent={send}
          onClose={() => void send({ type: "leaveExchange" })}
          onSellMode={() => switchMode("sell")}
          onBuyMode={() => switchMode("buy")}
          onStats={setStatsFor}
          onHistory={() => setHistory(true)}
          initial={snapshot.current}
          onSnapshot={onSnapshot}
        />
      )}
      {history && (
        <SalesHistory
          state={state}
          lang={lang}
          onIntent={send}
          iconFor={iconFor}
          onClose={() => setHistory(false)}
        />
      )}
      {statsFor !== null && (
        <MarketStats
          key={statsFor}
          state={state}
          lang={lang}
          templateId={statsFor}
          onIntent={send}
          iconFor={iconFor}
          onClose={() => setStatsFor(null)}
        />
      )}
    </>
  );
}

export const HdvHost = withDeferredSession(HdvHostBody);
