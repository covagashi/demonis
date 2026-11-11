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

/** Cuándo vive el subtítulo `n` (fotogramas del SWF, base 1, ambos incluidos). */
interface CinematicSubtitleSpan {
  n: number;
  from: number;
  to: number;
  /** Campo del centro (`_tfCenterTitle`) en vez del del pie (`_tfSubtitle`). */
  center?: boolean | undefined;
}

/** Subtítulos del vídeo: lo que la etapa `cinematics` deja en `index.json` y el texto del lang. */
export interface CinematicSubtitles {
  spans: readonly CinematicSubtitleSpan[];
  /** Fotogramas por segundo del vídeo. */
  fps: number;
  /** `SUB.<id>.<n>` del lang (`getSubtitle`); `null` o vacío = nada que pintar. */
  text: (n: number) => string | null;
}

interface Captions {
  bottom: string[];
  center: string[];
}

const NO_CAPTIONS: Captions = { bottom: [], center: [] };

/** Textos vigentes en el instante `seconds` del vídeo (fotograma = segundos × fps + 1). */
function captionsAt(subtitles: CinematicSubtitles, seconds: number): Captions {
  const frame = Math.floor(seconds * subtitles.fps) + 1;
  const out: Captions = { bottom: [], center: [] };
  for (const span of subtitles.spans) {
    if (frame < span.from || frame > span.to) continue;
    const text = subtitles.text(span.n);
    if (text === null || text === "") continue;
    (span.center === true ? out.center : out.bottom).push(text);
  }
  return out;
}

export interface CinematicOverlayProps {
  src: string;
  /** Subtítulos en el idioma del juego (`Cinematic.onSubtitle`); sin ellos, el vídeo va mudo. */
  subtitles?: CinematicSubtitles | undefined;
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
  subtitles,
  onEnd,
  maxSeconds,
}: CinematicOverlayProps): ReactElement {
  const [playing, setPlaying] = useState(false);
  const [captions, setCaptions] = useState<Captions>(NO_CAPTIONS);
  const videoRef = useRef<HTMLVideoElement>(null);
  const subsRef = useRef(subtitles);
  subsRef.current = subtitles;
  // Sigue el reloj del vídeo fotograma a fotograma; `timeupdate` solo avisa cuatro veces por segundo.
  useEffect(() => {
    let raf = 0;
    const tick = (): void => {
      const video = videoRef.current;
      const subs = subsRef.current;
      const next =
        video === null || subs === undefined
          ? NO_CAPTIONS
          : captionsAt(subs, video.currentTime);
      // Mismo contenido, mismo estado: el bucle de fotogramas no repinta sin cambios.
      setCaptions((prev) =>
        prev.bottom.join("\n") === next.bottom.join("\n") &&
        prev.center.join("\n") === next.center.join("\n")
          ? prev
          : next,
      );
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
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
        ref={videoRef}
        className={styles.video}
        src={src}
        autoPlay
        muted
        playsInline
        onPlaying={() => setPlaying(true)}
        onEnded={onEnd}
        onError={onEnd}
      />
      {captions.bottom.length > 0 && (
        <p className={styles.subtitle} data-testid="cinematic-subtitle">
          {captions.bottom.join("\n")}
        </p>
      )}
      {captions.center.length > 0 && (
        <p
          className={`${styles.subtitle} ${styles.center}`}
          data-testid="cinematic-title"
        >
          {captions.center.join("\n")}
        </p>
      )}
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
