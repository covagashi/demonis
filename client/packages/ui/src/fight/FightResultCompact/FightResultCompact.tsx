import type { FightResultView } from "@dc/game-core";
import type { ReactElement } from "react";

export interface FightResultCompactProps {
  sessionId: string;
  /** `selectFightResultView(result, state, lang)`; usa `title` y `me`. */
  view: FightResultView;
  itemIcon?: (templateId: number) => string | null;
  /** Botón `+`: abre la completa. */
  onExpand: () => void;
  onClose: () => void;
}

/** Resultado compacto de Demonis (sprint 18, T6; 392 × 82). Stub de T1. */
export function FightResultCompact({
  sessionId,
}: FightResultCompactProps): ReactElement {
  return <div data-session={sessionId} data-fight="result-compact" />;
}
