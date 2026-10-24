/**
 * Tira de conjuntos del Inventario (sprint 28, T8): 10 botones de 36 con el icono del conjunto y su
 * índice. Clic = equipar; clic en un hueco libre o clic derecho = abrir el diálogo; arrastrar a la
 * barra de objetos (`application/x-dc-quickset`, dato = hueco 0..9) crea el acceso rápido.
 *
 * Presentacional: recibe los huecos de `selectQuickSets` y el bloqueo de `quickSetBlocked`.
 */

import type { QuickSetBlock, QuickSetSlot } from "@dc/game-core";
import type { DragEvent, MouseEvent, ReactElement } from "react";

import { Tooltip } from "../../components/Tooltip";
import { HudTip } from "../../hud/HudTip";
import { QUICK_SET_DRAG_TYPE } from "../../hud/QuickBar";
import { type I18nKey, t } from "../../i18n";
import { QuickSetIcon } from "./QuickSetIcon";
import styles from "./QuickSetStrip.module.css";

export interface QuickSetStripProps {
  /** Los 10 huecos (`selectQuickSets`). */
  slots: readonly QuickSetSlot[];
  /** Motivo por el que no se puede equipar ahora (`quickSetBlocked`), o `null`. */
  blocked?: QuickSetBlock | null;
  /** Clic en un conjunto: equiparlo (hueco 0..9). */
  onEquip: (index: number) => void;
  /** Abre el diálogo de un hueco (libre: crear; ocupado: editar). */
  onOpen: (index: number) => void;
  /** URL del icono 1..30; `null` o ausente: el número como respaldo. */
  iconFor?: (icon: number) => string | null;
}

export function blockedText(block: QuickSetBlock): string {
  return t(`inventory.quickSets.blocked.${block}` as I18nKey);
}

export function QuickSetStrip({
  slots,
  blocked = null,
  onEquip,
  onOpen,
  iconFor,
}: QuickSetStripProps): ReactElement {
  const renderSlot = (slot: QuickSetSlot): ReactElement => {
    const { index, set, inUse, pending } = slot;
    const number = index + 1;
    if (set === null) {
      return (
        <Tooltip
          key={index}
          content={
            <HudTip
              title={t("inventory.quickSets.emptySlot", { index: number })}
              detail={t("inventory.quickSets.emptyTip")}
            />
          }
        >
          <button
            type="button"
            className={styles.slot}
            data-empty="true"
            data-index={index}
            data-pending={pending !== null || undefined}
            aria-label={t("inventory.quickSets.emptySlot", { index: number })}
            onClick={() => onOpen(index)}
          >
            <span className={styles.plus} aria-hidden="true">
              +
            </span>
            <span className={styles.index} aria-hidden="true">
              {number}
            </span>
          </button>
        </Tooltip>
      );
    }
    const disabled = blocked !== null;
    const name = t("inventory.quickSets.slot", {
      index: number,
      name: set.name,
    });
    return (
      <Tooltip
        key={index}
        content={
          <HudTip
            title={set.name}
            detail={
              <>
                {disabled
                  ? blockedText(blocked)
                  : inUse
                    ? t("inventory.quickSets.inUse")
                    : t("inventory.quickSets.hint")}
                {pending !== null && (
                  <>
                    <br />
                    {t("inventory.quickSets.pending")}
                  </>
                )}
              </>
            }
          />
        }
      >
        <button
          type="button"
          className={styles.slot}
          data-index={index}
          data-in-use={inUse || undefined}
          data-pending={pending !== null || undefined}
          data-disabled={disabled || undefined}
          aria-disabled={disabled || undefined}
          aria-label={name}
          draggable
          onClick={() => {
            if (disabled || pending !== null) return;
            onEquip(index);
          }}
          onContextMenu={(event: MouseEvent) => {
            event.preventDefault();
            onOpen(index);
          }}
          onDragStart={(event: DragEvent) => {
            event.dataTransfer.setData(QUICK_SET_DRAG_TYPE, String(index));
            event.dataTransfer.effectAllowed = "copyMove";
          }}
        >
          <span className={styles.icon}>
            <QuickSetIcon icon={set.icon} src={iconFor?.(set.icon) ?? null} />
          </span>
          <span className={styles.index} aria-hidden="true">
            {number}
          </span>
        </button>
      </Tooltip>
    );
  };

  return (
    // biome-ignore lint/a11y/useSemanticElements: un fieldset arrastraría estilos de formulario
    <div
      className={styles.strip}
      role="group"
      aria-label={t("inventory.quickSets.group")}
      data-testid="quickset-strip"
    >
      <span className={styles.title}>{t("inventory.quickSets.title")}</span>
      <div className={styles.slots}>{slots.map(renderSlot)}</div>
    </div>
  );
}
