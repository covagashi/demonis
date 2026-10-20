import type { ReactElement, ReactNode } from "react";

import styles from "./Canvas.module.css";

/** Lienzo lógico de 1280×800 con fondo de madera, para historias de ventanas. */
export function Canvas({ children }: { children: ReactNode }): ReactElement {
  return <div className={styles.canvas}>{children}</div>;
}
