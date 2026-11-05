import { Button, setSetting, t, useSetting } from "@dc/ui";
import type { ReactElement } from "react";

import styles from "./SoftwareRenderNotice.module.css";

/**
 * Aviso de WebGL por software (sprint 38, T3): el navegador dibuja sin la tarjeta gráfica
 * (SwiftShader, llvmpipe...) y el juego irá lento. Se enseña una vez; «Entendido» lo guarda en
 * `display.softwareWarned`.
 */
export function SoftwareRenderNotice({
  software,
}: {
  software: boolean;
}): ReactElement | null {
  const warned = useSetting("display.softwareWarned");
  if (!software || warned) return null;
  return (
    <div className={styles.toast} role="alert" data-notice="software-render">
      <p className={styles.title}>{t("world.softwareRender.title")}</p>
      <p className={styles.note}>{t("world.softwareRender.text")}</p>
      <div className={styles.actions}>
        <Button
          variant="primary"
          size="s"
          onClick={() => setSetting("display.softwareWarned", true)}
        >
          {t("world.softwareRender.ok")}
        </Button>
      </div>
    </div>
  );
}
