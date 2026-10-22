/**
 * Iconos de la tarjeta de héroe (`mode-heros.png`): corazón de vida, rayo de energía, saco de
 * pods, moneda de kamas y chincheta de posición. SVG propios con los tokens de color de cada
 * barra; sin assets, para que la tarjeta se vea igual sin `assets-out/`.
 */

import type { ReactElement } from "react";

import styles from "./icons.module.css";

export function HeartIcon(): ReactElement {
  return (
    <svg viewBox="0 0 20 20" className={styles.heart} aria-hidden="true">
      <path d="M10 17.5 3.2 10.9A4.1 4.1 0 0 1 10 5.2a4.1 4.1 0 0 1 6.8 5.7Z" />
    </svg>
  );
}

export function EnergyIcon(): ReactElement {
  return (
    <svg viewBox="0 0 20 20" className={styles.energy} aria-hidden="true">
      <circle cx="10" cy="10" r="8.2" />
      <path className={styles.bolt} d="M11 3.8 6.4 11h3l-.8 5.2L13.6 9h-3Z" />
    </svg>
  );
}

export function PodsIcon(): ReactElement {
  return (
    <svg viewBox="0 0 20 20" className={styles.pods} aria-hidden="true">
      <path d="M7.4 3h5.2l-1.4 3h-2.4ZM8.2 6.6h3.6c2.9 1.6 4.6 4.6 4.6 7.4 0 2.2-1.6 3.4-6.4 3.4S3.6 16.2 3.6 14c0-2.8 1.7-5.8 4.6-7.4Z" />
    </svg>
  );
}

export function KamasIcon(): ReactElement {
  return (
    <svg viewBox="0 0 20 20" className={styles.kamas} aria-hidden="true">
      <circle cx="10" cy="10" r="8.2" />
      <path className={styles.k} d="M7.4 5.6v8.8M12.8 5.6 8 10l5 4.4" />
    </svg>
  );
}

export function PinIcon(): ReactElement {
  return (
    <svg viewBox="0 0 20 20" className={styles.pin} aria-hidden="true">
      <path d="M10 18.4s-5.6-5.8-5.6-9.8a5.6 5.6 0 0 1 11.2 0c0 4-5.6 9.8-5.6 9.8Z" />
      <circle className={styles.pinHole} cx="10" cy="8.6" r="2.2" />
    </svg>
  );
}
