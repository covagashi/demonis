/**
 * Casas, compra y venta, y teclado de código de la sesión activa (sprint 24, T10): se abren con
 * `world.houseDialog` y `world.codePad`. Tras un `KKE` el servidor cierra el teclado (`KV`), así que
 * se mantiene a la vista `CODE_LINGER_MS` con el aviso «Código incorrecto».
 *
 * Sprint 49 (H37): dentro de la casa propia y con gremio, el icono de casa abre la casa de gremio
 * (`HouseGuildRights`).
 */

import type {
  CodePadState,
  Intent,
  IntentResult,
  LangData,
  SessionState,
} from "@dc/game-core";
import { selectHouseView, selectIndoorHouse } from "@dc/game-core";
import { type ReactElement, useEffect, useRef, useState } from "react";

import { CodePad } from "./CodePad";
import { HouseGuildRights, HouseIndoorButton } from "./HouseGuildRights";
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
  const wrongCount = state.world.codeWrongCount;
  const last = useRef<CodePadState | null>(null);
  const [seenWrong, setSeenWrong] = useState(wrongCount);
  const [linger, setLinger] = useState<CodePadState | null>(null);
  const [guildOpen, setGuildOpen] = useState(false);
  const indoor = selectIndoorHouse(state, lang);
  const guild = state.social.guild;
  const indoorGuild = indoor?.own === true && guild !== null ? indoor : null;
  if (guildOpen && indoorGuild === null) setGuildOpen(false);

  // Todo se calcula durante el render: `KKE` y `KV` llegan en el mismo lote, así que `pad` pasa a
  // null a la vez que sube `wrongCount` y el teclado se conserva ya en modo de error.
  if (seenWrong !== wrongCount) setSeenWrong(wrongCount);
  if (pad !== null) {
    last.current = pad;
    if (linger !== null) setLinger(null);
  } else if (linger === null && last.current !== null) {
    if (wrongCount !== seenWrong || last.current.wrong) {
      setLinger({ ...last.current, wrong: true });
    }
    last.current = null;
  }

  useEffect(() => {
    if (linger === null) return;
    const timer = setTimeout(() => setLinger(null), CODE_LINGER_MS);
    return () => clearTimeout(timer);
  }, [linger]);

  const guildPart =
    indoorGuild === null || guild === null ? null : (
      <>
        <HouseIndoorButton
          house={indoorGuild}
          onOpen={() => setGuildOpen((open) => !open)}
        />
        {guildOpen && (
          <HouseGuildRights
            key={indoorGuild.houseId}
            house={indoorGuild}
            guild={guild}
            onIntent={onIntent}
            onClose={() => setGuildOpen(false)}
          />
        )}
      </>
    );
  if (view === null && linger === null) return guildPart;
  const shown = pad ?? linger;
  return (
    <>
      {guildPart}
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
            if (pad === null) setLinger(null);
            else onIntent({ type: "closeCode" });
          }}
        />
      )}
    </>
  );
}
