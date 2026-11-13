/**
 * Banco y cofre de la sesión activa (sprint 22, T9). Se abre solo con `ECK5` y se cierra con `EV`
 * (o con la «x», que envía `leaveExchange`). Los «Transferir todo» crean un `BatchRunner` sobre la
 * sesión activa con el reloj real; la UI solo recibe la fábrica.
 */

import {
  createBatchRunner,
  type LangData,
  type SessionState,
  systemClock,
  type TransferEntry,
} from "@dc/game-core";
import {
  StorageWindow,
  useActiveSessionDo,
  useActiveSessionHandle,
} from "@dc/ui";
import type { ReactElement } from "react";
import { withDeferredSession } from "../hud/deferredSession";

import { useItemIconResolver } from "./itemIcons";

function StorageHostBody({
  lang,
  assetsBaseUrl,
  state,
}: {
  lang: LangData;
  assetsBaseUrl: string;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const session = useActiveSessionHandle();
  const iconFor = useItemIconResolver(lang, assetsBaseUrl);
  const exchange = state?.exchange;
  if (
    state === null ||
    session === undefined ||
    exchange == null ||
    (exchange.type !== 5 && exchange.type !== 8 && exchange.type !== 15) ||
    exchange.phase !== "open" ||
    exchange.result !== undefined
  ) {
    return null;
  }
  return (
    <StorageWindow
      key={state.sessionId}
      state={state}
      lang={lang}
      iconFor={iconFor}
      onIntent={send}
      createRunner={(plan: readonly TransferEntry[]) =>
        createBatchRunner({ session, clock: systemClock, plan })
      }
      {...(exchange.type === 8
        ? { kind: "collector" as const }
        : exchange.type === 15
          ? { kind: "mount" as const }
          : {})}
      onClose={() => void send({ type: "leaveExchange" })}
    />
  );
}

export const StorageHost = withDeferredSession(StorageHostBody);
