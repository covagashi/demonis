/**
 * Casas, compra y venta, y teclado de código de la sesión activa (sprint 24, T10): se abren con
 * `world.houseDialog` y `world.codePad`. Tras un `KKE` el servidor cierra el teclado (`KV`), así que
 * se mantiene a la vista `CODE_LINGER_MS` con el aviso «Código incorrecto».
 */

import type {
  CodePadState,
  Intent,
  IntentResult,
  LangData,
  SessionState,
} from "@dc/game-core";
import { selectHouseView } from "@dc/game-core";
import { type ReactElement, useEffect, useRef, useState } from "react";

import { CodePad } from "./CodePad";
import { HouseSaleDialog } from "./HouseSaleDialog";

export const CODE_LINGER_MS = 1400;

export interface HousePanelProps {
  state: SessionState;
  lang: LangData;
  onIntent: (intent: Intent) => IntentResult;
}

export function HousePanel({
  state,
  lang,
  onIntent,
}: HousePanelProps): ReactElement | null {
  const view = selectHouseView(state, lang);
  const pad = view?.codePad ?? null;
  const wrongCount = view?.codeWrongCount ?? 0;
  const last = useRef<CodePadState | null>(null);
  const seenWrong = useRef(wrongCount);
  const [lingering, setLingering] = useState(false);
  if (pad !== null) last.current = pad;

  useEffect(() => {
    if (wrongCount === seenWrong.current) return;
    seenWrong.current = wrongCount;
    if (pad !== null || last.current === null) return;
    setLingering(true);
    const timer = setTimeout(() => {
      setLingering(false);
      last.current = null;
    }, CODE_LINGER_MS);
    return () => clearTimeout(timer);
  }, [wrongCount, pad]);

  // Un teclado nuevo (otra skill) sustituye al que se quedaba a la vista.
  useEffect(() => {
    if (pad !== null) setLingering(false);
  }, [pad]);

  if (view === null && !lingering) return null;
  const shown = pad ?? (lingering ? last.current : null);
  return (
    <>
      {view?.dialog != null && (
        <HouseSaleDialog
          key={view.dialog.houseId}
          view={view.dialog}
          onBuy={() => onIntent({ type: "buyHouse" })}
          onSell={(price) => onIntent({ type: "sellHouse", price })}
          onClose={() => onIntent({ type: "closeHouseDialog" })}
        />
      )}
      {shown !== null && (
        <CodePad
          pad={shown}
          wrongCount={wrongCount}
          closed={pad === null}
          onSubmit={(code) => onIntent({ type: "submitCode", code })}
          onClose={() => {
            if (pad === null) {
              setLingering(false);
              last.current = null;
            } else {
              onIntent({ type: "closeCode" });
            }
          }}
        />
      )}
    </>
  );
}
