import type { FightResultView } from "@dc/game-core";
import type { ReactElement } from "react";

export interface FightResultWindowProps {
  sessionId: string;
  /** `selectFightResultView(result, state, lang)`. */
  view: FightResultView;
  /** URL del icono de un objeto; `null` = sin icono. */
  itemIcon?: (templateId: number) => string | null;
  /** Botón `-`: vuelve a la compacta. */
  onCompact: () => void;
  onClose: () => void;
  /** «Repetir combate» de la maqueta v10; sin él no se muestra. */
  onReplay?: () => void;
}

/** Resultado completo de la pelea (sprint 18, T6; `Window` de 640 × 420). Stub de T1. */
export function FightResultWindow({
  sessionId,
}: FightResultWindowProps): ReactElement {
  return <div data-session={sessionId} data-fight="result-window" />;
}
