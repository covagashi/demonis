import type { ReactElement, ReactNode } from "react";

import styles from "./HudFrame.module.css";

/**
 * Lienzo lógico de 1280 por 800 de las historias del HUD: el mundo (650 de alto, sin la imagen de
 * la maqueta: un fondo liso) y el banner de 150 debajo.
 */
export function HudFrame({
  world,
  banner,
}: {
  world: ReactNode;
  banner: ReactNode;
}): ReactElement {
  return (
    <div className={styles.frame}>
      <div className={styles.world}>{world}</div>
      <div className={styles.bannerSlot}>{banner}</div>
    </div>
  );
}
