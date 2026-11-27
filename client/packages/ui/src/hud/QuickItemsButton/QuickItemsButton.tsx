import type { ReactElement } from "react";

import { t } from "../../i18n";
import { HudIcon } from "../../icons";
import styles from "./QuickItemsButton.module.css";

export interface QuickItemsButtonProps {
  open: boolean;
  onToggle: () => void;
  shortcutLabel?: string;
}

/**
 * Botón redondo de objetos rápidos en la esquina inferior derecha fuera de combate (sprint 65 T3).
 * Despliega hacia su izquierda la isla de 10 casillas de objetos (`Alt+O`).
 */
export function QuickItemsButton({
  open,
  onToggle,
  shortcutLabel,
}: QuickItemsButtonProps): ReactElement {
  const title =
    shortcutLabel === undefined
      ? t("hud.quickItems.button")
      : `${t("hud.quickItems.button")} (${shortcutLabel})`;
  return (
    <div className={styles.wrap}>
      <span className={styles.label} aria-hidden="true">
        {t("hud.quickItems.short")}
      </span>
      <button
        type="button"
        className={styles.button}
        data-hud="quick-items-button"
        data-state={open ? "open" : "closed"}
        aria-label={t("hud.quickItems.button")}
        aria-expanded={open}
        title={title}
        onClick={onToggle}
      >
        <HudIcon name="bag" />
      </button>
    </div>
  );
}
