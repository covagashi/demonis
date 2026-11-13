import { type ReactElement, useEffect, useId, useRef, useState } from "react";

import { Tooltip } from "../../components/Tooltip";
import { isTouchDevice, useDeviceMode } from "../../device";
import { t } from "../../i18n";
import { HudTip } from "../HudTip";
import { HudIcon, RoundButton } from "../RoundButton";
import styles from "./PlusMenu.module.css";

/** Ventanas que el menú «+» pide abrir, por el `id` con el que se registran en `WindowManager`. */
export type PlusWindowId =
  | "achievements"
  | "encyclopedia"
  | "dual-class"
  // Sprint 42: «Apoyar» abre su ventana; «Tienda» no es una ventana de la app, el host manda `.boutique`.
  | "support"
  | "points-shop"
  // Sprint 44: el Kolizeum con fantasmas y la liga.
  | "league";

interface PlusEntry {
  id:
    | "achievements"
    | "encyclopedia"
    | "dualClass"
    | "league"
    | "pointsShop"
    | "support"
    | "commands";
  /** Ventana que abre; las entradas sin ventana quedan deshabilitadas. */
  window?: PlusWindowId;
  /** Clave i18n del motivo del botón deshabilitado. */
  disabledKey?: string;
}

/** Filas del menú «+» tras las de panel, en el orden de la maqueta (sprint 27, T8). */
export const PLUS_ENTRIES: readonly PlusEntry[] = [
  { id: "achievements", window: "achievements" },
  { id: "encyclopedia", window: "encyclopedia" },
  { id: "dualClass", window: "dual-class" },
  { id: "league", window: "league" },
  { id: "pointsShop", window: "points-shop" },
  { id: "support", window: "support" },
  { id: "commands", disabledKey: "hud.plus.commandsBacklog" },
];

/**
 * Entrada de panel que el menú «+» enseña la primera (maqueta v16b: Amigos, Gremio, Oficios,
 * Montura y Héroes), con su tecla a la derecha.
 */
export interface PlusQuickEntry {
  id: "friends" | "guild" | "jobs" | "mount" | "heroes";
  /** Tecla que se muestra («F», «Alt+H»). */
  keyLabel: string;
  /** Sin efecto y atenuada (modo réplica sin Héroes, panel que aún no existe). */
  disabled?: boolean;
  /** Clave i18n del motivo de `disabled`. */
  disabledKey?: string;
  /** El panel está abierto (`aria-pressed`). */
  pressed?: boolean;
  onSelect: () => void;
}

export interface PlusMenuProps {
  /** `selectClaimableBadge`; `null` si no hay logros por reclamar. */
  claimable: { count: number; label: string } | null;
  /** En combate solo quedan las entradas de panel (`quick`); sin ellas, el menú no se pinta. */
  fighting?: boolean;
  /** Pide abrir la ventana con ese `id`. */
  onOpenWindow: (id: PlusWindowId) => void;
  /** Entradas de panel de arriba (sprint 54, T4); ausentes = solo las ventanas. */
  quick?: readonly PlusQuickEntry[];
}

/**
 * Menú «+» (sprint 27, T8; sprint 54, T4): botón naranja de la columna de menú que despliega a su
 * izquierda una tarjeta clara de 220 con Amigos, Gremio, Oficios, Montura y Héroes (con su tecla), una
 * línea y las entradas de ventana. Se cierra al elegir una fila, con `Esc` o con un clic fuera. En
 * combate solo muestra las entradas de panel.
 */
export function PlusMenu({
  claimable,
  fighting = false,
  onOpenWindow,
  quick = [],
}: PlusMenuProps): ReactElement | null {
  // Sprint 55 (T1): sin ratón no hay «pasar por encima»; los nombres no salen al tocar.
  const touch = isTouchDevice(useDeviceMode());
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const cardId = useId();
  const hidden = fighting && quick.length === 0;

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target !== null && rootRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      event.stopPropagation();
    };
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  useEffect(() => {
    if (hidden) setOpen(false);
  }, [hidden]);

  if (hidden) return null;
  const label = t("hud.plus");
  return (
    <div ref={rootRef} className={styles.root} data-open={open || undefined}>
      {open && (
        <div id={cardId} className={styles.card} role="menu" aria-label={label}>
          {quick.map((entry) => {
            const name = t(`hud.menu.${entry.id}`);
            const row = (
              <button
                key={entry.id}
                type="button"
                role="menuitem"
                className={styles.row}
                aria-disabled={entry.disabled || undefined}
                aria-keyshortcuts={entry.keyLabel}
                data-entry={entry.id}
                data-panel={entry.id}
                data-pressed={entry.pressed || undefined}
                onClick={() => {
                  if (entry.disabled) return;
                  setOpen(false);
                  entry.onSelect();
                }}
              >
                <span className={styles.rowName}>{name}</span>
                <kbd className={styles.rowKey}>{entry.keyLabel}</kbd>
              </button>
            );
            return entry.disabled && entry.disabledKey !== undefined ? (
              <Tooltip
                key={entry.id}
                side="left"
                content={<HudTip title={name} detail={t(entry.disabledKey)} />}
              >
                {row}
              </Tooltip>
            ) : (
              <div key={entry.id} className={styles.cell}>
                {row}
              </div>
            );
          })}
          {!fighting && quick.length > 0 && <hr className={styles.rule} />}
          {!fighting &&
            PLUS_ENTRIES.map((entry) => {
              const name = t(`hud.plus.${entry.id}`);
              const target = entry.window;
              const badge = entry.id === "achievements" ? claimable : null;
              const row = (
                <button
                  key={entry.id}
                  type="button"
                  role="menuitem"
                  className={styles.row}
                  aria-disabled={target === undefined || undefined}
                  data-entry={entry.id}
                  onClick={() => {
                    if (target === undefined) return;
                    setOpen(false);
                    onOpenWindow(target);
                  }}
                >
                  <span className={styles.rowName}>{name}</span>
                  {badge !== null && (
                    <span
                      className={styles.badge}
                      data-part="claimable"
                      title={t("hud.plus.claimable", { count: badge.count })}
                    >
                      {badge.label}
                    </span>
                  )}
                </button>
              );
              return entry.disabledKey === undefined ? (
                <div key={entry.id} className={styles.cell}>
                  {row}
                </div>
              ) : (
                <Tooltip
                  key={entry.id}
                  side="left"
                  content={
                    <HudTip title={name} detail={t(entry.disabledKey)} />
                  }
                >
                  {row}
                </Tooltip>
              );
            })}
        </div>
      )}
      <Tooltip
        disabled={open || touch}
        side="left"
        content={<HudTip title={label} />}
      >
        <RoundButton
          aria-label={label}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? cardId : undefined}
          data-panel="plus"
          count={claimable === null || fighting ? null : claimable.label}
          onClick={() => setOpen((value) => !value)}
        >
          <HudIcon name="plus" />
        </RoundButton>
      </Tooltip>
    </div>
  );
}
