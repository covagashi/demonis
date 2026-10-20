import { t } from "@dc/ui";
import type { ReactElement } from "react";

import styles from "./LoadingScreen.module.css";
import { PreGameFrame } from "./PreGameFrame";
import shared from "./preGame.module.css";

/** Fase `entering`: entre elegir personaje y el primer mapa. */
export function LoadingScreen(): ReactElement {
  return (
    <PreGameFrame title={t("login.title")} state="loading">
      <div className={styles.center} role="status" aria-live="polite">
        <span
          className={`${shared.spinner} ${styles.spinner}`}
          aria-hidden="true"
        />
        <b>{t("loading.title")}</b>
        <span>{t("loading.subtitle")}</span>
      </div>
    </PreGameFrame>
  );
}
