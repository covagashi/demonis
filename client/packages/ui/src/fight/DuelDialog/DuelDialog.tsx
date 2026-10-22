import type { ReactElement } from "react";

import { Dialog } from "../../components/Dialog";
import { t } from "../../i18n";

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

/**
 * Diálogo de duelo (sprint 18, T6). Con `challenged`, Aceptar y Rechazar; con `challenger`, un
 * aviso con Cancelar. `Esc` equivale a rechazar o cancelar, como cerrar el cuadro en el Flash.
 */
export function DuelDialog({
  sessionId,
  role,
  otherName,
  onAccept,
  onRefuse,
}: DuelDialogProps): ReactElement {
  const challenged = role === "challenged";
  return (
    <div data-session={sessionId} data-fight="duel-dialog" data-role={role}>
      <Dialog
        open
        title={t(
          challenged ? "fight.duel.challenged" : "fight.duel.challenger",
          {
            name: otherName,
          },
        )}
        description={t(
          challenged
            ? "fight.duel.challengedText"
            : "fight.duel.challengerText",
          { name: otherName },
        )}
        confirmLabel={t("fight.duel.accept")}
        cancelLabel={t(challenged ? "fight.duel.refuse" : "fight.duel.cancel")}
        hideConfirm={!challenged}
        onConfirm={onAccept}
        onCancel={onRefuse}
      />
    </div>
  );
}
