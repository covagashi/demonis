/**
 * Diálogo de un conjunto (sprint 28, T8): nombre (3 a 20), rejilla 6×5 de iconos 1..30 y los botones
 * «Guardar equipo actual», «Equipar», «Borrar» (con confirmación) y «Aceptar» (crea o renombra).
 *
 * Presentacional: emite las intenciones de equipamientos rápidos de `@dc/game-core` por `onIntent`;
 * si una se rechaza en local, enseña el motivo dentro del diálogo y no se cierra.
 */

import {
  type Intent,
  type IntentResult,
  type InventoryQuickSet,
  QUICK_SET_ICON_MAX,
  QUICK_SET_NAME_MAX,
  QUICK_SET_NAME_MIN,
  type QuickSetAction,
  type QuickSetBlock,
  validateQuickSetName,
} from "@dc/game-core";
import { type ReactElement, useEffect, useState } from "react";

import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { TextField } from "../../components/TextField";
import { type I18nKey, t } from "../../i18n";
import styles from "./QuickSetDialog.module.css";
import { QuickSetIcon } from "./QuickSetIcon";
import { blockedText } from "./QuickSetStrip";

export interface QuickSetDialogProps {
  open: boolean;
  /** Hueco 0..9 que se edita; `null` mientras está cerrado. */
  index: number | null;
  /** Conjunto del hueco, o `null` si está libre (crear). */
  set: InventoryQuickSet | null;
  /** Acción pendiente del hueco (se espera el `xC`). */
  pending?: QuickSetAction | null;
  /** Motivo por el que no se puede equipar ahora (`quickSetBlocked`). */
  blocked?: QuickSetBlock | null;
  onIntent: (intent: Intent) => IntentResult;
  onClose: () => void;
  iconFor?: (icon: number) => string | null;
}

const ICONS = Array.from({ length: QUICK_SET_ICON_MAX }, (_, i) => i + 1);

function failureText(reason: string): string {
  const key = `inventory.error.${reason}` as I18nKey;
  const text = t(key);
  return text === key ? t("inventory.error.generic") : text;
}

export function QuickSetDialog({
  open,
  index,
  set,
  pending = null,
  blocked = null,
  onIntent,
  onClose,
  iconFor,
}: QuickSetDialogProps): ReactElement {
  const [name, setName] = useState(set?.name ?? "");
  const [icon, setIcon] = useState(set?.icon ?? 1);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  // Cada vez que se abre un hueco se parte de su conjunto (o de un formulario en blanco).
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo reinicia al abrir o cambiar de hueco
  useEffect(() => {
    if (!open) return;
    setName(set?.name ?? "");
    setIcon(set?.icon ?? 1);
    setConfirmDelete(false);
    setFailure(null);
  }, [open, index]);

  const trimmed = name.trim();
  const valid = validateQuickSetName(name) !== null;
  const lengthOk =
    trimmed.length >= QUICK_SET_NAME_MIN &&
    trimmed.length <= QUICK_SET_NAME_MAX;
  const nameError =
    name === ""
      ? undefined
      : !lengthOk
        ? t("inventory.quickSets.dialog.nameLength")
        : !valid
          ? t("inventory.quickSets.dialog.nameChars")
          : undefined;
  const exists = set !== null;
  const busy = pending !== null;

  const send = (intent: Intent): void => {
    const result = onIntent(intent);
    if (result.ok) {
      onClose();
      return;
    }
    setFailure(
      blocked !== null && intent.type === "quickSetEquip"
        ? blockedText(blocked)
        : failureText(result.reason),
    );
  };

  const accept = (): void => {
    if (index === null || !valid) return;
    send({
      type: exists ? "quickSetRename" : "quickSetCreate",
      index,
      icon,
      name: trimmed,
    });
  };

  return (
    <Dialog
      open={open}
      onCancel={onClose}
      onConfirm={accept}
      title={t(
        exists
          ? "inventory.quickSets.dialog.editTitle"
          : "inventory.quickSets.dialog.createTitle",
        { index: (index ?? 0) + 1 },
      )}
      confirmLabel={t("inventory.quickSets.dialog.accept")}
      confirmDisabled={!valid || busy}
      width={420}
      minHeight={360}
      popupProps={{ "data-testid": "quickset-dialog" }}
    >
      <div className={styles.body}>
        <TextField
          label={t("inventory.quickSets.dialog.name")}
          value={name}
          maxLength={QUICK_SET_NAME_MAX}
          showCounter
          help={t("inventory.quickSets.dialog.nameHelp")}
          error={nameError}
          autoComplete="off"
          onChange={(event) => setName(event.target.value)}
        />
        <div
          className={styles.icons}
          role="radiogroup"
          aria-label={t("inventory.quickSets.dialog.icon")}
        >
          {ICONS.map((n) => (
            // biome-ignore lint/a11y/useSemanticElements: botón con icono dentro de un radiogroup
            <button
              key={n}
              type="button"
              role="radio"
              className={styles.icon}
              aria-checked={icon === n}
              aria-label={t("inventory.quickSets.dialog.iconOption", { n })}
              onClick={() => setIcon(n)}
            >
              <QuickSetIcon icon={n} src={iconFor?.(n) ?? null} />
            </button>
          ))}
        </div>
        {!exists && (
          <p className={styles.help}>
            {t("inventory.quickSets.dialog.createHelp")}
          </p>
        )}
        {exists && index !== null && (
          <div className={styles.actions}>
            <Button
              size="s"
              variant="secondary"
              disabled={busy}
              onClick={() => send({ type: "quickSetSave", index })}
            >
              {t("inventory.quickSets.dialog.save")}
            </Button>
            <Button
              size="s"
              variant="secondary"
              disabled={busy || blocked !== null}
              title={blocked === null ? undefined : blockedText(blocked)}
              onClick={() => send({ type: "quickSetEquip", index })}
            >
              {t("inventory.quickSets.dialog.equip")}
            </Button>
            {confirmDelete ? (
              <span className={styles.confirm} role="alert">
                {t("inventory.quickSets.dialog.deleteAsk")}
                <Button
                  size="s"
                  variant="danger"
                  onClick={() => send({ type: "quickSetDelete", index })}
                >
                  {t("inventory.quickSets.dialog.deleteConfirm")}
                </Button>
                <Button
                  size="s"
                  variant="secondary"
                  onClick={() => setConfirmDelete(false)}
                >
                  {t("inventory.quickSets.dialog.deleteCancel")}
                </Button>
              </span>
            ) : (
              <Button
                size="s"
                variant="danger"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
              >
                {t("inventory.quickSets.dialog.delete")}
              </Button>
            )}
          </div>
        )}
        {failure !== null && (
          <p className={styles.failure} role="alert">
            {failure}
          </p>
        )}
      </div>
    </Dialog>
  );
}
