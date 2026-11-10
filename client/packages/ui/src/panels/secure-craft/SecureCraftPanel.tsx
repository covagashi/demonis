/**
 * Taller con cliente de la sesión activa (sprint 48, H23): petición entrante («Aceptar /
 * Rechazar»), petición enviada y ventana abierta. Textos de AS2 `aks/Exchange.as` (`onRequest`):
 * el tipo del `ERK` dice el papel de quien lo recibe (12 artesano, 13 cliente).
 */

import type {
  Intent,
  IntentResult,
  LangData,
  SecureCraftState,
  SessionState,
} from "@dc/game-core";
import type { ReactElement } from "react";

import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { Window } from "../../components/Window";
import { t } from "../../i18n";
import { tradePeerName } from "../trade/TradeWindow";
import trade from "../trade/TradeWindow.module.css";
import { SecureCraftWindow } from "./SecureCraftWindow";

export interface SecureCraftPanelProps {
  state: SessionState;
  lang: LangData;
  onIntent: (intent: Intent) => IntentResult;
  onWhisper: (name: string) => void;
  skillName: (skillId: number) => string;
  iconFor?: ((templateId: number) => string | null) | undefined;
}

const ARTISAN = 12;
const CLIENT = 13;

export function SecureCraftPanel({
  state,
  lang,
  onIntent,
  onWhisper,
  skillName,
  iconFor,
}: SecureCraftPanelProps): ReactElement | null {
  const exchange = state.exchange;
  if (
    exchange === null ||
    exchange.result !== undefined ||
    (exchange.type !== ARTISAN && exchange.type !== CLIENT)
  ) {
    return null;
  }
  const peer = tradePeerName(state, exchange.peerId, lang);
  if (exchange.phase === "open") {
    const secure: SecureCraftState | undefined = exchange.secureCraft;
    if (secure === undefined) return null;
    return (
      <SecureCraftWindow
        state={state}
        exchange={{ ...exchange, secureCraft: secure }}
        lang={lang}
        skillName={skillName(secure.skillId)}
        onIntent={onIntent}
        onWhisper={onWhisper}
        iconFor={iconFor}
      />
    );
  }
  if (exchange.phase !== "requested") return null;
  const mine = exchange.requestedBy === state.character?.id;
  if (!mine) {
    return (
      <Dialog
        open
        onCancel={() => onIntent({ type: "leaveExchange" })}
        onConfirm={() => onIntent({ type: "acceptTrade" })}
        title={t("secureCraft.request.title")}
        description={t(
          exchange.type === ARTISAN
            ? "secureCraft.request.askArtisan"
            : "secureCraft.request.askClient",
          { name: peer },
        )}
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
  }
  return (
    <Window
      id="secure-craft-request"
      title={t("secureCraft.request.title")}
      width={340}
      onClose={() => onIntent({ type: "leaveExchange" })}
    >
      <p className={trade.sent}>
        {t(
          exchange.type === ARTISAN
            ? "secureCraft.request.waitClient"
            : "secureCraft.request.waitArtisan",
          { name: peer },
        )}
      </p>
      <div className={trade.sentActions}>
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
