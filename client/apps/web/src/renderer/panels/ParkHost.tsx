/**
 * Establo y cercado de la sesión activa (sprint 24, T9). Se abre con `ECK16` (`park.open`) y se
 * cierra con el cierre del intercambio (`EV`, sprint 22); «Cerrar», la «x» y Esc mandan
 * `leaveExchange`. Los certificados son los objetos del inventario de tipo 97
 * (`ITEM_TYPE_CERTIF_MONTURE`, `lang.items.I.u[plantilla].t`). Al elegir uno se pide su montura
 * (`Rd`, sprint 49): el nivel y el sexo se guardan por montura mientras la ventana está abierta.
 */

import {
  buildMountView,
  certificateMountId,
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
  useActiveSessionDo,
} from "@dc/ui";
import { type ReactElement, useEffect, useMemo, useState } from "react";
import { withDeferredSession } from "../hud/deferredSession";

/** `ITEM_TYPE_CERTIF_MONTURE` del Java de Demonis. */
const CERTIFICATE_TYPE = 97;

type CertificateMount = NonNullable<ParkCertificate["mount"]>;

function certificatesOf(
  state: SessionState,
  lang: LangData,
  known: ReadonlyMap<number, CertificateMount>,
): readonly ParkCertificate[] {
  const list: ParkCertificate[] = [];
  for (const item of state.inventory.items.values()) {
    if (itemTypeOf(lang, item.templateId) !== CERTIFICATE_TYPE) continue;
    const name = itemTemplateOf(lang, item.templateId)?.n;
    const mountId = certificateMountId(item);
    const mount = mountId === null ? undefined : known.get(mountId);
    list.push({
      guid: item.guid,
      name: typeof name === "string" ? name : `#${item.templateId}`,
      ...(mount === undefined ? {} : { mount }),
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

function ParkHostBody({
  lang,
  state,
}: {
  lang: LangData;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const [error, setError] = useState<string | null>(null);
  const [known, setKnown] = useState<ReadonlyMap<number, CertificateMount>>(
    () => new Map(),
  );
  const world = state?.phase === "world";
  const described = state?.world.mount.lastDescription ?? null;
  // Cada `Rd` que llega se guarda: el de un certificado elegido da su nivel y su sexo.
  useEffect(() => {
    if (described === null) return;
    const v = buildMountView(described, lang);
    setKnown((prev) =>
      new Map(prev).set(described.id, {
        level: v.level,
        sex: v.sex,
        raceName: v.raceName,
        raceColors: v.raceColors,
      }),
    );
  }, [described, lang]);
  const view = useMemo(
    () => (state === null || !world ? null : selectParkView(state, lang)),
    [state, lang, world],
  );
  const certificates = useMemo(
    () => (state === null || !world ? [] : certificatesOf(state, lang, known)),
    [state, lang, world, known],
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
          onPickCertificate={(guid) => {
            const item = state.inventory.items.get(guid);
            const id = item === undefined ? null : certificateMountId(item);
            if (id !== null && !known.has(id)) {
              void send({ type: "describeMount", id, time: 0 });
            }
          }}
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

export const ParkHost = withDeferredSession(ParkHostBody);
