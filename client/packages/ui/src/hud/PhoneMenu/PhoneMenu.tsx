import { type ReactElement, useEffect, useState } from "react";

import { Dialog } from "../../components/Dialog";
import { t } from "../../i18n";
import { HudIcon, type HudIconName, RoundButton } from "../RoundButton";
import styles from "./PhoneMenu.module.css";

/** Confirmación antes de la acción (Salir, Abandonar): el mismo `Dialog` que en el PC. */
export interface PhoneMenuConfirm {
  title: string;
  description: string;
  confirmLabel: string;
}

export interface PhoneMenuEntry {
  /** Atributo `data-entry` (pruebas) y clave de React. */
  id: string;
  icon: HudIconName;
  label: string;
  /** Contador rojo del botón; `null` o ausente = nada. */
  count?: number | string | null;
  /** Estado de un interruptor (modo táctico, rejilla, sonido). */
  pressed?: boolean;
  /** Sin efecto y atenuado (panel que aún no existe, Héroes sin modo Héroes). */
  disabled?: boolean;
  /** Pide confirmar antes de `onSelect`. */
  confirm?: PhoneMenuConfirm;
  /** El menú se queda abierto tras elegir (interruptores). */
  keepOpen?: boolean;
  onSelect: () => void;
}

export interface PhoneMenuGroup {
  id: string;
  /** Título de la fila (la de «Combate»); sin él, solo la línea de separación. */
  label?: string;
  entries: readonly PhoneMenuEntry[];
}

export interface PhoneMenuProps {
  groups: readonly PhoneMenuGroup[];
  onClose: () => void;
}

/**
 * Menú del móvil (sprint 55, T1; maqueta v17 estado `menu`): una rejilla de cristal con todo lo que
 * en el PC va en la columna de botones, el «+» y el grupo de sistema; en pelea, la fila «Combate» al
 * principio. Velo oscuro detrás: tocarlo, el ✕ o `Esc` lo cierran. Elegir una entrada la ejecuta y
 * cierra el menú, salvo los interruptores.
 */
export function PhoneMenu({ groups, onClose }: PhoneMenuProps): ReactElement {
  const [asking, setAsking] = useState<PhoneMenuEntry | null>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  const run = (entry: PhoneMenuEntry): void => {
    if (entry.disabled) return;
    if (entry.confirm !== undefined) {
      setAsking(entry);
      return;
    }
    entry.onSelect();
    if (!entry.keepOpen) onClose();
  };
  const shown = groups.filter((g) => g.entries.length > 0);
  return (
    <>
      <button
        type="button"
        className={styles.veil}
        data-hud="phone-menu-veil"
        aria-label={t("hud.phone.close")}
        tabIndex={-1}
        onClick={onClose}
      />
      <div
        className={styles.menu}
        role="dialog"
        aria-label={t("hud.phone.menu")}
        data-hud="phone-menu"
      >
        <div className={styles.header}>
          <span>{t("hud.phone.menu")}</span>
          <RoundButton
            size="s"
            aria-label={t("hud.phone.close")}
            data-part="close"
            onClick={onClose}
          >
            <HudIcon name="close" />
          </RoundButton>
        </div>
        <div className={styles.grid}>
          {shown.map((group, index) => (
            <div key={group.id} className={styles.group} data-group={group.id}>
              {group.label !== undefined ? (
                <div className={styles.groupLabel}>{group.label}</div>
              ) : (
                index > 0 && <hr className={styles.rule} />
              )}
              {group.entries.map((entry) => (
                <div key={entry.id} className={styles.cell}>
                  <RoundButton
                    aria-label={entry.label}
                    aria-disabled={entry.disabled || undefined}
                    aria-pressed={entry.pressed}
                    count={entry.count ?? null}
                    data-entry={entry.id}
                    onClick={() => run(entry)}
                  >
                    <HudIcon name={entry.icon} />
                  </RoundButton>
                  <span className={styles.label} aria-hidden="true">
                    {entry.label}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <Dialog
        open={asking !== null}
        title={asking?.confirm?.title ?? ""}
        description={asking?.confirm?.description ?? ""}
        confirmLabel={asking?.confirm?.confirmLabel ?? ""}
        tone="danger"
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          const entry = asking;
          setAsking(null);
          if (entry === null) return;
          entry.onSelect();
          onClose();
        }}
      />
    </>
  );
}
