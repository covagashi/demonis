import { type ReactElement, useEffect, useId, useRef, useState } from "react";

import { Tooltip } from "../../components/Tooltip";
import { t } from "../../i18n";
import { HudTip } from "../HudTip";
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
  /** Icono bajo `assets-out/demonis/commands/buttons/`. */
  icon: string;
  /** Ventana que abre; las entradas sin ventana quedan deshabilitadas. */
  window?: PlusWindowId;
  /** Clave i18n del motivo del botón deshabilitado. */
  disabledKey?: string;
}

/** Filas del menú «+», en el orden de la maqueta (sprint 27, T8). */
export const PLUS_ENTRIES: readonly PlusEntry[] = [
  { id: "achievements", icon: "achievement.webp", window: "achievements" },
  { id: "encyclopedia", icon: "bestiaire.webp", window: "encyclopedia" },
  {
    id: "dualClass",
    icon: "dualclass.webp",
    window: "dual-class",
  },
  { id: "league", icon: "general.webp", window: "league" },
  { id: "pointsShop", icon: "multi.webp", window: "points-shop" },
  { id: "support", icon: "general.webp", window: "support" },
  {
    id: "commands",
    icon: "general.webp",
    disabledKey: "hud.plus.commandsBacklog",
  },
];

export interface PlusMenuProps {
  /** `selectClaimableBadge`; `null` si no hay logros por reclamar. */
  claimable: { count: number; label: string } | null;
  /** En combate el menú «+» se oculta, igual que en Demonis. */
  fighting?: boolean;
  /** Pide abrir la ventana con ese `id`. */
  onOpenWindow: (id: PlusWindowId) => void;
  /** Base de `assets-out` (con barra final); sin ella el menú sale sin iconos. */
  assetsBaseUrl?: string;
}

/**
 * Menú «+» del banner (sprint 27, T8): botón redondo de 44 a la derecha de los botones de menú
 * que despliega hacia arriba una tarjeta de 220 con filas de 44 (icono de 32 y texto). Se cierra
 * al elegir una fila, con `Esc` o con un clic fuera. En combate no se pinta.
 */
export function PlusMenu({
  claimable,
  fighting = false,
  onOpenWindow,
  assetsBaseUrl,
}: PlusMenuProps): ReactElement | null {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const cardId = useId();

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
    if (fighting) setOpen(false);
  }, [fighting]);

  if (fighting) return null;
  const icon = (file: string): string | null =>
    assetsBaseUrl === undefined
      ? null
      : `${assetsBaseUrl}demonis/commands/buttons/${file}`;
  const plusIcon = icon("plus.svg");
  const label = t("hud.plus");
  return (
    <div ref={rootRef} className={styles.root} data-open={open || undefined}>
      {open && (
        <div id={cardId} className={styles.card} role="menu" aria-label={label}>
          {PLUS_ENTRIES.map((entry) => {
            const name = t(`hud.plus.${entry.id}`);
            const target = entry.window;
            const url = icon(entry.icon);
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
                <span className={styles.rowIcon} aria-hidden="true">
                  {url !== null && <img src={url} alt="" draggable={false} />}
                </span>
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
                content={<HudTip title={name} detail={t(entry.disabledKey)} />}
              >
                {row}
              </Tooltip>
            );
          })}
        </div>
      )}
      <button
        type="button"
        className={styles.button}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? cardId : undefined}
        data-panel="plus"
        onClick={() => setOpen((value) => !value)}
      >
        {plusIcon !== null ? (
          <img src={plusIcon} alt="" draggable={false} />
        ) : (
          <span className={styles.fallback} aria-hidden="true">
            +
          </span>
        )}
        {claimable !== null && !open && (
          <span className={styles.dot} data-part="claimable-dot" />
        )}
      </button>
    </div>
  );
}
