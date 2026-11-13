/**
 * Modo mercante de la sesión activa (sprint 47, H21): `MerchantWindow` con el intercambio de tipo
 * 4 (tienda de otro) o 6 (la propia), y el diálogo de la tasa (`Eq1|1|<tasa>`) que confirma con
 * `EQ`.
 */

import type { LangData, SessionState } from "@dc/game-core";
import { Dialog, MerchantWindow, t, useActiveSessionDo } from "@dc/ui";
import type { ReactElement } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { useItemIconResolver } from "./itemIcons";

function sellerName(state: SessionState): string {
  const id = state.exchange?.peerId ?? state.exchange?.npcId;
  const wire = id === undefined ? undefined : state.actors.get(id)?.wire;
  return wire !== undefined && "name" in wire && typeof wire.name === "string"
    ? wire.name
    : "";
}

function MerchantHostBody({
  lang,
  assetsBaseUrl,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  state: SessionState | null;
}): ReactElement | null {
  const iconFor = useItemIconResolver(lang, assetsBaseUrl);
  const send = useActiveSessionDo();
  if (state === null || state.phase !== "world") return null;
  const tax = state.world.merchantTax;
  return (
    <>
      <MerchantWindow
        key={state.sessionId}
        state={state}
        lang={lang}
        sellerName={sellerName(state)}
        iconFor={iconFor}
        onIntent={send}
        onClose={() => void send({ type: "leaveExchange" })}
      />
      {tax !== null && (
        <Dialog
          open
          title={t("merchant.modeTitle")}
          description={t("merchant.modeDescription", { tax })}
          confirmLabel={t("merchant.modeConfirm")}
          onConfirm={() => void send({ type: "merchantMode", confirm: true })}
          onCancel={() =>
            void send({ type: "merchantMode", confirm: false, cancel: true })
          }
        />
      )}
    </>
  );
}

export const MerchantHost = withDeferredSession(MerchantHostBody);
