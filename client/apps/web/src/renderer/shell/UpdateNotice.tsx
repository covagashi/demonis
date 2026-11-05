import { Button, t } from "@dc/ui";
import { type ReactElement, useEffect, useState } from "react";

import type { UpdatesApi } from "../../contract/api";
import styles from "./UpdateNotice.module.css";

/**
 * Aviso de versión nueva (sprint 43, T1): «Hay una versión nueva de Pippop. Recarga la página para
 * usarla.» con el botón «Recargar». Nunca recarga solo: una partida abierta no se interrumpe.
 */
export function UpdateNotice({
  updates,
}: {
  updates: UpdatesApi | undefined;
}): ReactElement | null {
  const [available, setAvailable] = useState(
    () => updates?.available() ?? false,
  );
  useEffect(() => {
    if (updates === undefined) return;
    setAvailable(updates.available());
    return updates.subscribe(setAvailable);
  }, [updates]);
  if (updates === undefined || !available) return null;
  return (
    <div className={styles.toast} role="status" data-notice="update">
      <p className={styles.text}>{t("update.message")}</p>
      <Button variant="primary" size="s" onClick={() => updates.reload()}>
        {t("update.reload")}
      </Button>
    </div>
  );
}
