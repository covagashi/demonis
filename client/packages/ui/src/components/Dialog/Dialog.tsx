import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import type { ReactElement, ReactNode } from "react";

import { t } from "../../i18n";
import { Button } from "../Button";
import styles from "./Dialog.module.css";

export interface DialogProps {
  open: boolean;
  /** Se llama al pulsar «Cancelar», `Esc` o fuera del diálogo. */
  onCancel: () => void;
  onConfirm: () => void;
  title: ReactNode;
  /** Texto de la pregunta. */
  description?: ReactNode;
  /** Contenido extra bajo el texto (por ejemplo, el campo de la respuesta secreta). */
  children?: ReactNode;
  confirmLabel: ReactNode;
  cancelLabel?: ReactNode;
  /** `danger` para acciones destructivas (borrar). */
  tone?: "primary" | "danger";
  confirmDisabled?: boolean;
  confirmLoading?: boolean;
  /** Solo el botón de cancelar (avisos con una única salida). */
  hideConfirm?: boolean;
}

/** Diálogo modal de confirmación con velo (sprint 15, T3). */
export function Dialog({
  open,
  onCancel,
  onConfirm,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel,
  tone = "primary",
  confirmDisabled = false,
  confirmLoading = false,
  hideConfirm = false,
}: DialogProps): ReactElement {
  return (
    <BaseDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className={styles.backdrop} />
        <BaseDialog.Popup className={styles.popup}>
          <BaseDialog.Title className={styles.title}>{title}</BaseDialog.Title>
          {description !== undefined && (
            <BaseDialog.Description className={styles.description}>
              {description}
            </BaseDialog.Description>
          )}
          {children !== undefined && (
            <div className={styles.extra}>{children}</div>
          )}
          <div className={styles.actions}>
            <Button variant="secondary" onClick={onCancel}>
              {cancelLabel ?? t("ui.dialog.cancel")}
            </Button>
            {!hideConfirm && (
              <Button
                variant={tone}
                onClick={onConfirm}
                disabled={confirmDisabled}
                loading={confirmLoading}
              >
                {confirmLabel}
              </Button>
            )}
          </div>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}
