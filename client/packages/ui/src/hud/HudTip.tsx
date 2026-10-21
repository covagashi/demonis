import type { ReactElement, ReactNode } from "react";

import styles from "./HudTip.module.css";

/** Contenido de los globos del HUD: título en naranja claro y una línea de detalle (maqueta `.hd-tip`). */
export function HudTip({
  title,
  detail,
}: {
  title: ReactNode;
  detail?: ReactNode;
}): ReactElement {
  return (
    <>
      <b className={styles.title}>{title}</b>
      {detail !== undefined && (
        <small className={styles.detail}>{detail}</small>
      )}
    </>
  );
}
