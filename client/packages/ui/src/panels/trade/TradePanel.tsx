/**
 * Intercambio con jugador de la sesión activa (sprint 22, T8): petición entrante («Aceptar /
 * Rechazar»), petición enviada, ventana abierta y avisos de fin («Intercambio realizado»,
 * «Intercambio cancelado»). Solo atiende el tipo 1 (jugador); tienda y banco son de otras ventanas.
 */

import type {
  Intent,
  IntentResult,
  LangData,
  SessionState,
} from "@dc/game-core";
import { type ReactElement, useEffect, useRef, useState } from "react";

import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { Window } from "../../components/Window";
import { t } from "../../i18n";
import { TradeWindow, tradePeerName } from "./TradeWindow";
import styles from "./TradeWindow.module.css";

/** Tipo `ECK1`/`ERK<a>|<b>|1`: intercambio entre jugadores. */
const PLAYER_TRADE = 1;
/** Trueque con PNJ (`ECK2`): la misma ventana, sin petición previa. */
const NPC_TRADE = 2;
export const TRADE_TOAST_MS = 2500;

export interface TradePanelProps {
  state: SessionState;
  lang: LangData;
  onIntent: (intent: Intent) => IntentResult;
  iconFor?: ((templateId: number) => string | null) | undefined;
}

function errorToast(code: string): string {
  if (code === "E") return t("trade.error.E");
  if (code === "O") return t("trade.error.O");
  return t("trade.error.other");
}

export function TradePanel({
  state,
  lang,
  onIntent,
  iconFor,
}: TradePanelProps): ReactElement {
  const exchange = state.exchange;
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const trade =
    exchange?.type === PLAYER_TRADE || exchange?.type === NPC_TRADE
      ? exchange
      : null;
  const result = trade?.result;
  const failure =
    exchange !== null && exchange.phase !== "open" ? exchange.lastError : null;

  // Los avisos se disparan al verse el resultado; el estado lo borra con el paquete siguiente.
  useEffect(() => {
    const text =
      result === "done"
        ? t("trade.done")
        : result === "cancelled"
          ? t("trade.cancelled")
          : failure !== null
            ? errorToast(failure)
            : null;
    if (text === null) return;
    if (timer.current !== null) clearTimeout(timer.current);
    setToast(text);
    timer.current = setTimeout(() => setToast(null), TRADE_TOAST_MS);
  }, [result, failure]);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  const me = state.character?.id;
  let body: ReactElement | null = null;
  if (trade !== null && trade.result === undefined) {
    const peer = tradePeerName(state, trade.peerId, lang);
    if (trade.phase === "open") {
      body = (
        <TradeWindow
          state={state}
          exchange={trade}
          lang={lang}
          onIntent={onIntent}
          iconFor={iconFor}
        />
      );
    } else if (trade.phase === "requested" && trade.requestedBy !== me) {
      body = (
        <Dialog
          open
          onCancel={() => onIntent({ type: "leaveExchange" })}
          onConfirm={() => onIntent({ type: "acceptTrade" })}
          title={t("trade.request.title")}
          description={t("trade.request.ask", { name: peer })}
          confirmLabel={t("trade.request.accept")}
          cancelLabel={t("trade.request.reject")}
        >
          <Button
            variant="secondary"
            onClick={() => {
              onIntent({ type: "ignorePlayer", name: peer });
              onIntent({ type: "leaveExchange" });
            }}
          >
            {t("social.ignore")}
          </Button>
        </Dialog>
      );
    } else if (trade.phase === "requested") {
      body = (
        <Window
          id="trade-request"
          title={t("trade.sent.title")}
          width={340}
          onClose={() => onIntent({ type: "leaveExchange" })}
        >
          <p className={styles.sent}>
            {t("trade.sent.waiting", { name: peer })}
          </p>
          <div className={styles.sentActions}>
            <Button
              variant="secondary"
              onClick={() => onIntent({ type: "leaveExchange" })}
            >
              {t("trade.cancel")}
            </Button>
          </div>
        </Window>
      );
    }
  }
  return (
    <>
      {body}
      {toast !== null && (
        <div className={styles.toast} role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </>
  );
}
