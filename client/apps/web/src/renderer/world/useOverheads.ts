/**
 * Bocadillos y caritas de la sesión activa hacia la vista del mundo (sprint 51, H34 y H57): cada
 * vez que la cola `chat.overheads` crece se pintan los nuevos. Al montar o cambiar de sesión no se
 * repiten los que ya había. `chat.bubbles` apagado quita los bocadillos, no las caritas.
 */

import {
  type LangData,
  lastOverheadSeq,
  type SessionState,
  selectOverheads,
} from "@dc/game-core";
import { useSetting } from "@dc/ui";
import type { WorldView } from "@dc/world";
import { useEffect, useRef } from "react";

export function useOverheads(
  view: WorldView | null,
  state: SessionState | null,
  lang: LangData,
  censor: ((text: string) => string) | null,
): void {
  const bubbles = useSetting("chat.bubbles");
  const seen = useRef<{ view: WorldView | null; session: string; seq: number }>(
    { view: null, session: "", seq: 0 },
  );
  const overheads = state?.chat.overheads;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `overheads` es el disparador (se lee de `state`)
  useEffect(() => {
    if (view === null || state === null) return;
    const mark = seen.current;
    if (mark.view !== view || mark.session !== state.sessionId) {
      seen.current = {
        view,
        session: state.sessionId,
        seq: lastOverheadSeq(state),
      };
      return;
    }
    const items = selectOverheads(state, lang, mark.seq, censor ?? undefined);
    mark.seq = lastOverheadSeq(state);
    const shown = bubbles ? items : items.filter((i) => i.kind === "smiley");
    if (shown.length > 0) view.showOverheads(shown);
  }, [view, overheads, state?.sessionId, lang, censor, bubbles]);
}
