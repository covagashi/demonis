import type { ReactElement } from "react";

import { useDevice } from "../../device";
import { t } from "../../i18n";
import styles from "./RotateNotice.module.css";

/**
 * Aviso de girar el dispositivo (sprint 55, T1; maqueta v17, pestaña Móvil, marco de la derecha):
 * en un móvil o una tableta en vertical, una capa por encima de todo pide ponerlo en horizontal.
 * Solo tapa la pantalla: la sesión y el mundo siguen debajo y nada se desmonta.
 */
export function RotateNotice(): ReactElement | null {
  const { portrait } = useDevice();
  if (!portrait) return null;
  return (
    <div
      className={styles.notice}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="rotate-notice-title"
      data-hud="rotate-notice"
    >
      <svg className={styles.icon} viewBox="0 0 48 48" aria-hidden="true">
        <rect x="15" y="6" width="18" height="36" rx="4" />
        <path d="M22 37h4" />
      </svg>
      <b id="rotate-notice-title" className={styles.title}>
        {t("device.rotate.title")}
      </b>
      <small className={styles.text}>{t("device.rotate.text")}</small>
    </div>
  );
}
