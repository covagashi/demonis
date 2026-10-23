import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import type { CSSProperties, ReactElement, ReactNode } from "react";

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
  /** Ancho en px lógicos (por defecto 420). */
  width?: number;
  /** Alto mínimo en px lógicos. */
  minHeight?: number;
  /** Atributos de prueba o de estado del popup (por ejemplo `data-testid`). */
  popupProps?: Record<`data-${string}`, string | undefined>;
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
  width,
  minHeight,
  popupProps,
}: DialogProps): ReactElement {
  const size: CSSProperties = {};
  if (width !== undefined) size.width = `calc(${width} * var(--u))`;
  if (minHeight !== undefined) size.minHeight = `calc(${minHeight} * var(--u))`;
  return (
    <BaseDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className={styles.backdrop} />
        <BaseDialog.Popup className={styles.popup} style={size} {...popupProps}>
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
