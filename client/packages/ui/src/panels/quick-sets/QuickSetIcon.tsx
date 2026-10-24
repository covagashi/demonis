import { type ReactElement, useState } from "react";

import styles from "./QuickSetIcon.module.css";

/**
 * URL del icono 1..30 de un conjunto (`RC/clips/emblems/customset/<n>.swf` convertido por
 * `shapes-icons`) bajo la carpeta de assets.
 */
export function quickSetIconUrl(assetsBaseUrl: string, icon: number): string {
  return `${assetsBaseUrl}icons/emblems/customset/${icon}.svg`;
}

export interface QuickSetIconProps {
  icon: number;
  /** URL del icono; `null` o ausente: el número sobre el fondo de pergamino. */
  src?: string | null | undefined;
}

/** Icono de un conjunto; si el fichero falta o falla, el número como respaldo. */
export function QuickSetIcon({ icon, src }: QuickSetIconProps): ReactElement {
  const [failed, setFailed] = useState(false);
  if (src === undefined || src === null || failed) {
    return (
      <span className={styles.number} data-part="icon-number">
        {icon}
      </span>
    );
  }
  return (
    <img
      className={styles.image}
      src={src}
      alt=""
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}
