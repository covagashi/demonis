/**
 * Invitación entrante a un gremio (`gJr`, sprint 23 T9): diálogo modal de 360×140 con Aceptar y
 * Rechazar. Se monta aparte de la ventana del gremio porque llega sin gremio y con la ventana
 * cerrada. Cerrar con `Esc` equivale a rechazar (`gJE`). Los nombres van siempre como texto.
 */

import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import type { Intent, IntentResult, SessionState } from "@dc/game-core";
import type { ReactElement } from "react";

import { Button } from "../../components/Button";
import { t } from "../../i18n";
import styles from "./GuildInviteDialog.module.css";

export interface GuildInviteDialogProps {
  state: SessionState;
  onIntent: (intent: Intent) => IntentResult;
}

export function GuildInviteDialog({
  state,
  onIntent,
}: GuildInviteDialogProps): ReactElement | null {
  const invite = state.social.guildInvite;
  if (invite === null) return null;
  return (
    <BaseDialog.Root
      open
      onOpenChange={(next) => {
        if (!next) onIntent({ type: "refuseGuildInvite" });
      }}
    >
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className={styles.backdrop} />
        <BaseDialog.Popup className={styles.popup} data-testid="guild-invite">
          <BaseDialog.Title className={styles.title}>
            {t("panels.guild.invite.title")}
          </BaseDialog.Title>
          <BaseDialog.Description className={styles.text}>
            {t("panels.guild.invite.text", {
              from: invite.fromName,
              guild: invite.guildName,
            })}
          </BaseDialog.Description>
          <div className={styles.actions}>
            {/* H36: «Ignorar a este jugador» (`AskYesNoIgnore`): rechaza y deja de oírle. */}
            <Button
              variant="secondary"
              onClick={() => {
                onIntent({ type: "ignorePlayer", name: invite.fromName });
                onIntent({ type: "refuseGuildInvite" });
              }}
            >
              {t("social.ignore")}
            </Button>
            <Button
              variant="secondary"
              onClick={() => onIntent({ type: "refuseGuildInvite" })}
            >
              {t("panels.guild.invite.refuse")}
            </Button>
            <Button onClick={() => onIntent({ type: "acceptGuildInvite" })}>
              {t("panels.guild.invite.accept")}
            </Button>
          </div>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
