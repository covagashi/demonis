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
      className={[
        styles.stage,
        row ? styles.row : undefined,
        width === undefined ? undefined : styles.fixed,
      ]
        .filter(Boolean)
        .join(" ")}
      style={
        width === undefined ? undefined : { width: `calc(${width} * var(--u))` }
      }
    >
      {children}
    </div>
  );
}
