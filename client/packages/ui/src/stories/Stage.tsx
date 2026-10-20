import type { ReactElement, ReactNode } from "react";

import styles from "./Stage.module.css";

/** Fondo de pergamino con relleno para las historias del catálogo. */
export function Stage({
  children,
  row = false,
  width,
}: {
  children: ReactNode;
  row?: boolean;
  /** Ancho en unidades lógicas. */
  width?: number;
}): ReactElement {
  return (
    <div
      className={row ? `${styles.stage} ${styles.row}` : styles.stage}
      style={
        width === undefined ? undefined : { width: `calc(${width} * var(--u))` }
      }
    >
      {children}
    </div>
  );
}
