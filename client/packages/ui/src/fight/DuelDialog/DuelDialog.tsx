import type { ReactElement } from "react";

export interface DuelDialogProps {
  sessionId: string;
  /** `challenged`: «<nombre> te desafía» (Aceptar, Rechazar); `challenger`: «Has desafiado a <nombre>» (Cancelar). */
  role: "challenged" | "challenger";
  otherName: string;
  /** `acceptChallenge`. Solo con `role = "challenged"`. */
  onAccept: () => void;
  /** `refuseChallenge` (rechazar o cancelar). */
  onRefuse: () => void;
}

/** Diálogo de duelo (sprint 18, T6). Stub de T1. */
export function DuelDialog({ sessionId }: DuelDialogProps): ReactElement {
  return <div data-session={sessionId} data-fight="duel-dialog" />;
}
