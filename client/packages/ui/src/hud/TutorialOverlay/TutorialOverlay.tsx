/**
 * Lo que el minijuego del PNJ de pago pinta encima del mapa (sprint 52, H17): el texto centrado
 * (`CenterText.as`, con o sin fondo), la cuenta atrás del banner (`Banner.startTimer`) y el botón
 * «Salir del modo guía» (`dofus/graphics/gapi/ui/Tutorial.as`), que el Flash solo enseña si el
 * guion se puede cancelar o la cuenta es de MJ. El resto (actores, bocadillos) va en el mundo.
 */

import { type ReactElement, useState } from "react";

import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { t } from "../../i18n";
import styles from "./TutorialOverlay.module.css";

export interface TutorialOverlayProps {
  centerText: { text: string; background: boolean } | null;
  /** Segundos que quedan de la cuenta atrás; `null` sin cuenta atrás. */
  secondsLeft: number | null;
  canCancel: boolean;
  onCancel: () => void;
}

export function TutorialOverlay({
  centerText,
  secondsLeft,
  canCancel,
  onCancel,
}: TutorialOverlayProps): ReactElement {
  const [asking, setAsking] = useState(false);
  return (
    <div className={styles.root} data-testid="tutorial-overlay">
      {centerText !== null && centerText.text !== "" && (
        <div
          className={styles.center}
          data-background={centerText.background ? "true" : "false"}
          role="status"
        >
          {centerText.text}
        </div>
      )}
      {secondsLeft !== null && (
        <div
          className={styles.chrono}
          role="timer"
          aria-label={t("tutorial.chrono", { seconds: secondsLeft })}
        >
          {secondsLeft}
        </div>
      )}
      {canCancel && (
        <div className={styles.cancel}>
          <Button
            variant="secondary"
            size="s"
            title={t("tutorial.cancel")}
            onClick={() => setAsking(true)}
          >
            {t("tutorial.cancel")}
          </Button>
        </div>
      )}
      <Dialog
        open={asking}
        title={t("tutorial.cancel")}
        description={t("tutorial.leave")}
        confirmLabel={t("tutorial.leaveConfirm")}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          onCancel();
        }}
      />
    </div>
  );
}
