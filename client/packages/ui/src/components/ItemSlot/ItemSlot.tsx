import type { CSSProperties, DragEvent, MouseEvent, ReactElement } from "react";
import { useState } from "react";

import { isTouchDevice, useDeviceMode } from "../../device";
import { formatNumber } from "../../format";
import styles from "./ItemSlot.module.css";
import { clearPick, resolveTap, setPick, usePick } from "./pick";

/** Tipo MIME de los datos de un objeto arrastrado entre huecos. */
export const ITEM_DRAG_TYPE = "application/x-dc-item";

/** Rareza de Demonis (D §3.15, `feature/rarity/ItemRarity.java`). */
export type ItemRarity = "common" | "rare" | "epic" | "legendary";

export interface ItemSlotItem {
  /** URL del icono (`clips/items/<tipo>/<gfx>`, vía `@dc/assets-runtime`). */
  icon: string;
  /** Texto corto que se pinta en lugar del icono cuando `icon` está vacío (icono aún sin cargar). */
  marker?: string;
  name?: string;
  quantity?: number;
  rarity?: ItemRarity;
}

export interface ItemSlotProps {
  item?: ItemSlotItem | null;
  /** 32, 44 (por defecto) o 64 unidades. */
  size?: "s" | "m" | "l";
  selected?: boolean;
  disabled?: boolean;
  /** Datos que viajan en `application/x-dc-item`; sin ellos no se arrastra. */
  dragData?: string;
  /**
   * En táctil, tocar el hueco lo elige (y tocar un destino lo suelta ahí, sprint 55 T4) en lugar de
   * solo llamar a `onClick`. Solo tiene efecto con `dragData`.
   */
  pickable?: boolean;
  onDragStart?: (event: DragEvent<HTMLButtonElement>) => void;
  /** Se llama con los datos de `application/x-dc-item` al soltar un objeto encima. */
  onDrop?: (
    data: string,
    event: DragEvent<HTMLButtonElement> | MouseEvent<HTMLButtonElement>,
  ) => void;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  onDoubleClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  onContextMenu?: (event: MouseEvent<HTMLButtonElement>) => void;
  ariaLabel?: string;
}

/** Hueco de objeto (sprint 15, T3): icono, cantidad, marco de rareza y arrastre. */
export function ItemSlot({
  item,
  size = "m",
  selected = false,
  disabled = false,
  dragData,
  pickable = false,
  onDragStart,
  onDrop,
  onClick,
  onDoubleClick,
  onContextMenu,
  ariaLabel,
}: ItemSlotProps): ReactElement {
  const touch = isTouchDevice(useDeviceMode());
  const pick = usePick();
  const [dragging, setDragging] = useState(false);
  const [over, setOver] = useState(false);
  const empty = item === undefined || item === null;
  const canDrag = !empty && !disabled && dragData !== undefined;
  const quantity = item?.quantity ?? 1;
  const rarity = item?.rarity;
  const itemPick = pick !== null && pick.type === ITEM_DRAG_TYPE;
  const canPick = touch && pickable && canDrag;
  const picked = canPick && itemPick && pick.data === dragData;
  // Destino posible: hay un objeto elegido y la casilla acepta soltados.
  const target = touch && !disabled && onDrop !== undefined && itemPick;
  return (
    <button
      type="button"
      className={`${styles.slot} ${styles[size]}`}
      aria-label={ariaLabel ?? item?.name}
      aria-pressed={selected}
      aria-disabled={disabled || undefined}
      data-empty={empty || undefined}
      data-dragging={dragging || undefined}
      data-over={over || undefined}
      data-picked={picked || undefined}
      data-target={(target && !picked) || undefined}
      data-rarity={rarity}
      style={
        rarity === undefined || rarity === "common"
          ? undefined
          : ({ "--slot-rarity": `var(--c-rarity-${rarity})` } as CSSProperties)
      }
      draggable={canDrag}
      onClick={(event) => {
        if (disabled) return;
        if (touch && (pickable || onDrop !== undefined)) {
          // Elegir y soltar (sprint 55, T4): sin arrastre, dos toques.
          const outcome = resolveTap(pick, {
            ...(canPick ? { dragData } : {}),
            type: ITEM_DRAG_TYPE,
            accepts: onDrop !== undefined,
          });
          if (outcome.action === "drop") {
            clearPick();
            onDrop?.(outcome.pick.data, event);
            return;
          }
          if (outcome.action === "clear") {
            clearPick();
            return;
          }
          if (outcome.action === "pick") setPick(outcome.pick);
        }
        onClick?.(event);
      }}
      onDoubleClick={(event) => {
        if (!disabled) onDoubleClick?.(event);
      }}
      onContextMenu={onContextMenu}
      onDragStart={(event) => {
        if (!canDrag) {
          event.preventDefault();
          return;
        }
        event.dataTransfer.setData(ITEM_DRAG_TYPE, dragData);
        event.dataTransfer.effectAllowed = "move";
        setDragging(true);
        onDragStart?.(event);
      }}
      onDragEnd={() => setDragging(false)}
      onDragOver={(event) => {
        if (disabled || onDrop === undefined) return;
        if (!event.dataTransfer.types.includes(ITEM_DRAG_TYPE)) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        setOver(false);
        if (disabled || onDrop === undefined) return;
        const data = event.dataTransfer.getData(ITEM_DRAG_TYPE);
        if (data === "") return;
        event.preventDefault();
        onDrop(data, event);
      }}
    >
      {!empty && item.icon !== "" && (
        <img className={styles.icon} src={item.icon} alt="" draggable={false} />
      )}
      {!empty && item.icon === "" && (
        <span className={styles.marker}>{item.marker ?? "?"}</span>
      )}
      {quantity > 1 && (
        <span className={styles.quantity}>{formatNumber(quantity)}</span>
      )}
    </button>
  );
}
