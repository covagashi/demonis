/**
 * Cinemática a pantalla completa (sprint 52, H29; `dofus/graphics/gapi/ui/Cinematic.as`): el
 * vídeo que la etapa `cinematics` saca de `clips/cinematics/<n>.swf`, sobre fondo negro, con
 * «Cargando...» hasta que empieza y el botón para saltarla, que pregunta antes
 * (`LEAVE_CINEMATIC`). Al acabar o al saltarla llama a `onEnd`; si el vídeo no carga, también.
 */

import { type ReactElement, useEffect, useRef, useState } from "react";

import { Button } from "../../components/Button";
import { Dialog } from "../../components/Dialog";
import { t } from "../../i18n";
import styles from "./CinematicOverlay.module.css";

export interface CinematicOverlayProps {
  src: string;
  onEnd: () => void;
  /**
   * Duración máxima en segundos: pasado ese plazo se da por acabada (el `Sequencer` del Flash
   * espera la cinemática de introducción como mucho `INTRO_CINEMATIC_MAX_LEN` = 120 s,
   * `dofus/aks/Tutorial.as:7,45`).
   */
  maxSeconds?: number;
}

export function CinematicOverlay({
  src,
  onEnd,
  maxSeconds,
}: CinematicOverlayProps): ReactElement {
  const [playing, setPlaying] = useState(false);
  const [asking, setAsking] = useState(false);
  const endRef = useRef(onEnd);
  endRef.current = onEnd;
  useEffect(() => {
    if (maxSeconds === undefined) return;
    const timer = setTimeout(() => endRef.current(), maxSeconds * 1000);
    return () => clearTimeout(timer);
  }, [maxSeconds]);
  return (
    <div className={styles.root} data-testid="cinematic">
      {!playing && <p className={styles.loading}>{t("cinematic.loading")}</p>}
      <video
        className={styles.video}
        src={src}
        autoPlay
        muted
        playsInline
        onPlaying={() => setPlaying(true)}
        onEnded={onEnd}
        onError={onEnd}
      />
      <div className={styles.skip}>
        <Button size="s" onClick={() => setAsking(true)}>
          {t("cinematic.skip")}
        </Button>
      </div>
      <Dialog
        open={asking}
        title={t("cinematic.skip")}
        description={t("cinematic.leave")}
        confirmLabel={t("cinematic.skip")}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          onEnd();
        }}
      />
    </div>
  );
}
