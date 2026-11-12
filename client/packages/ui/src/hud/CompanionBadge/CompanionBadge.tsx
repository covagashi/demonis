import { type ReactElement, useEffect, useId, useRef, useState } from "react";

import { Tooltip } from "../../components/Tooltip";
import { t } from "../../i18n";
import { HudTip } from "../HudTip";
import styles from "./CompanionBadge.module.css";

/** Un signo de compañero de la mochila (`companionSigns` de `@dc/game-core`). */
export interface CompanionBadgeSign {
  guid: number;
  /** Nombre del compañero («Inferno»). */
  name: string;
  /** `true` si es el signo activo. */
  active: boolean;
  /** Icono del signo (atlas de objetos, tipo 24); `null` sin assets. */
  iconUrl: string | null;
}

export interface CompanionBadgeProps {
  /** Signos del personaje; vacío = la insignia no se pinta. */
  signs: readonly CompanionBadgeSign[];
  /**
   * Motivo por el que no se puede cambiar ahora (clave i18n: en pelea, nivel fuera de 30 a 200);
   * las filas del menú salen deshabilitadas con ese texto.
   */
  blockedKey?: string | null;
  /** Usa el signo (`toggleCompanion { guid }`). */
  onToggle: (guid: number) => void;
}

/**
 * Insignia del compañero de Frigost en el banner (sprint 29, T7): 32×32 con el icono del signo
 * activo (apagado si no hay compañero activo), globo con el nombre y «Activo», y un menú hacia
 * arriba con los signos para activar, cambiar o desactivar. Sin signos no se pinta.
 */
export function CompanionBadge({
  signs,
  blockedKey = null,
  onToggle,
}: CompanionBadgeProps): ReactElement | null {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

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

  if (signs.length === 0) return null;
  const active = signs.find((s) => s.active) ?? null;
  const shown = active ?? signs[0];
  const label = t("hud.companion");
  const title = active?.name ?? t("hud.companion.none");
  const detail =
    active !== null ? t("hud.companion.active") : t("hud.companion.pick");
  return (
    <div
      ref={rootRef}
      className={styles.root}
      data-part="companion"
      data-active={active !== null || undefined}
      data-open={open || undefined}
    >
      {open && (
        <div id={menuId} className={styles.card} role="menu" aria-label={label}>
          {signs.map((sign) => {
            const action = sign.active
              ? t("hud.companion.deactivate")
              : active !== null
                ? t("hud.companion.switch")
                : t("hud.companion.activate");
            return (
              <button
                key={sign.guid}
                type="button"
                role="menuitem"
                className={styles.row}
                data-sign={sign.guid}
                data-active={sign.active || undefined}
                aria-disabled={blockedKey !== null || undefined}
                title={blockedKey === null ? undefined : t(blockedKey)}
                onClick={() => {
                  if (blockedKey !== null) return;
                  setOpen(false);
                  onToggle(sign.guid);
                }}
              >
                <span className={styles.rowIcon} aria-hidden="true">
                  {sign.iconUrl !== null && (
                    <img src={sign.iconUrl} alt="" draggable={false} />
                  )}
                </span>
                <span className={styles.rowName}>{sign.name}</span>
                <small className={styles.rowAction}>{action}</small>
              </button>
            );
          })}
        </div>
      )}
      <Tooltip
        disabled={open}
        side="bottom"
        content={<HudTip title={title} detail={detail} />}
      >
        <button
          type="button"
          className={styles.button}
          aria-label={
            active === null ? label : `${label}: ${active.name}, ${detail}`
          }
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          onClick={() => setOpen((value) => !value)}
        >
          {shown?.iconUrl != null ? (
            <img src={shown.iconUrl} alt="" draggable={false} />
          ) : (
            <span className={styles.fallback} aria-hidden="true">
              {(shown?.name ?? "?").slice(0, 1)}
            </span>
          )}
        </button>
      </Tooltip>
    </div>
  );
}
