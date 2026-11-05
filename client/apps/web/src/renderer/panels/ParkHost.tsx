/**
 * Establo y cercado de la sesión activa (sprint 24, T9). Se abre con `ECK16` (`park.open`) y se
 * cierra con el cierre del intercambio (`EV`, sprint 22); «Cerrar», la «x» y Esc mandan
 * `leaveExchange`. Los certificados son los objetos del inventario de tipo 97
 * (`ITEM_TYPE_CERTIF_MONTURE`, `lang.items.I.u[plantilla].t`).
 */

import {
  type IntentResult,
  itemTemplateOf,
  itemTypeOf,
  type LangData,
  type SessionState,
  selectParkView,
} from "@dc/game-core";
import {
  type ParkCertificate,
  ParkSaleDialog,
  ParkWindow,
  t,
  useActiveSession,
  useActiveSessionDo,
} from "@dc/ui";
import { type ReactElement, useMemo, useState } from "react";

const selectState = (s: SessionState | null): SessionState | null => s;

/** `ITEM_TYPE_CERTIF_MONTURE` del Java de Demonis. */
const CERTIFICATE_TYPE = 97;

function certificatesOf(
  state: SessionState,
  lang: LangData,
): readonly ParkCertificate[] {
  const list: ParkCertificate[] = [];
  for (const item of state.inventory.items.values()) {
    if (itemTypeOf(lang, item.templateId) !== CERTIFICATE_TYPE) continue;
    const name = itemTemplateOf(lang, item.templateId)?.n;
    list.push({
      guid: item.guid,
      name: typeof name === "string" ? name : `#${item.templateId}`,
    });
  }
  return list;
}

function refusedText(result: IntentResult): string | null {
  if (result.ok) return null;
  switch (result.reason) {
    case "unavailable":
      return t("park.error.unavailable");
    case "notFound":
      return t("park.error.notFound");
    case "occupied":
      return t("park.error.occupied");
    case "fight":
      return t("park.error.fight");
    default:
      return t("park.error.generic");
  }
}

export function ParkHost({ lang }: { lang: LangData }): ReactElement | null {
  const state = useActiveSession(selectState);
  const send = useActiveSessionDo();
  const [error, setError] = useState<string | null>(null);
  const world = state?.phase === "world";
  const view = useMemo(
    () => (state === null || !world ? null : selectParkView(state, lang)),
    [state, lang, world],
  );
  const certificates = useMemo(
    () => (state === null || !world ? [] : certificatesOf(state, lang)),
    [state, lang, world],
  );
  if (state === null || view === null) return null;
  const run = (intent: Parameters<typeof send>[0]): void =>
    setError(refusedText(send(intent)));
  return (
    <>
      {view.open && (
        <ParkWindow
          key={state.sessionId}
          view={view}
          certificates={certificates}
          mine={view.owner > 0 && state.character?.id === view.owner}
          inFight={state.fight !== null}
          error={error}
          onMoveStable={(move, id) =>
            run({ type: "moveStableMount", move, id })
          }
          onMovePark={(move, id) => run({ type: "moveParkMount", move, id })}
          onClose={() => {
            setError(null);
            void send({ type: "leaveExchange" });
          }}
        />
      )}
      {view.saleDialog !== null && (
        <ParkSaleDialog
          key={view.saleDialog.mapId}
          view={view}
          onBuy={() => run({ type: "buyPark" })}
          onSell={(price) => run({ type: "sellPark", price })}
          onClose={() => void send({ type: "closeParkDialog" })}
        />
      )}
    </>
  );
}
