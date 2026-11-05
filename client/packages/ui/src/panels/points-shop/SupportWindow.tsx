/**
 * Ventana «Apoyar a Pippop» (sprint 42, T2; `docs/donaciones.md`). Explica que Pippop se sostiene
 * con donaciones en Ko-fi, que cada euro da 100 puntos de tienda, enseña el código de apoyo de la
 * cuenta (`EYC`) con un botón para copiarlo y abre la página de Ko-fi en una pestaña nueva.
 *
 * Presentacional. Sin `support` (el servidor no mandó `EYC`: donaciones apagadas) no hay código ni
 * botón de Ko-fi. `onOpenUrl` lo resuelve la capa de la app (`window.open` en el navegador).
 */

import type { SupportInfo } from "@dc/game-core";
import { type ReactElement, useState } from "react";

import { Button } from "../../components/Button";
import { Window } from "../../components/Window";
import { t } from "../../i18n";
import styles from "./SupportWindow.module.css";

/** Puntos de tienda por euro (`donations.points_per_euro`, `docs/donaciones.md`). */
const POINTS_PER_EURO = 100;

export interface SupportWindowProps {
  support: SupportInfo | null;
  onOpenUrl: (url: string) => void;
  onClose: () => void;
}

export function SupportWindow({
  support,
  onOpenUrl,
  onClose,
}: SupportWindowProps): ReactElement {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const copy = (code: string): void => {
    const clipboard = navigator.clipboard;
    if (clipboard === undefined) {
      setCopied("no");
      return;
    }
    clipboard.writeText(code).then(
      () => setCopied("yes"),
      () => setCopied("no"),
    );
  };
  return (
    <Window
      id="support"
      title={t("panels.support.title")}
      width={460}
      initialPosition={{ x: 410, y: 80 }}
      onClose={onClose}
      initialFocus="button"
    >
      <div className={styles.root}>
        <p className={styles.text}>
          {t("panels.support.intro", { points: POINTS_PER_EURO })}
        </p>
        <p className={styles.text}>{t("panels.support.cosmetic")}</p>
        {support === null ? (
          <p className={styles.muted} role="status" data-part="off">
            {t("panels.support.off")}
          </p>
        ) : (
          <>
            <section
              className={styles.code}
              aria-label={t("panels.support.code")}
            >
              <span className={styles.codeLabel}>
                {t("panels.support.code")}
              </span>
              <b className={styles.codeValue} data-part="code">
                {support.code}
              </b>
              <Button size="s" onClick={() => copy(support.code)}>
                {t("panels.support.copy")}
              </Button>
              <span className={styles.copied} role="status">
                {copied === "yes"
                  ? t("panels.support.copied")
                  : copied === "no"
                    ? t("panels.support.copyFailed")
                    : ""}
              </span>
            </section>
            <p className={styles.text}>{t("panels.support.instructions")}</p>
            {support.url !== "" && (
              <div className={styles.actions}>
                <Button
                  variant="confirm"
                  size="m"
                  onClick={() => onOpenUrl(support.url)}
                >
                  {t("panels.support.open")}
                </Button>
              </div>
            )}
          </>
        )}
        <p className={styles.legal}>
          <a href="/donaciones/" target="_blank" rel="noopener">
            {t("panels.support.terms")}
          </a>
          <a href="/privacidad/" target="_blank" rel="noopener">
            {t("panels.support.privacy")}
          </a>
        </p>
      </div>
    </Window>
  );
}
