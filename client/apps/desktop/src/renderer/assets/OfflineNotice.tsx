import { t, useActiveSession } from "@dc/ui";
import type { ReactElement } from "react";

import { screenFor } from "../shell/PhaseRouter";
import styles from "./OfflineNotice.module.css";
import type { AssetsSource } from "./source";
import { useAssetStatus } from "./useSource";

/**
 * Aviso discreto del login cuando no hay red pero hay recursos instalados (regla 7 del sprint 31):
 * «Sin conexión: usando recursos instalados».
 */
export function OfflineNotice({
  source,
}: {
  source: AssetsSource | null;
}): ReactElement | null {
  const status = useAssetStatus(source);
  const screen = useActiveSession(screenFor);
  if (status?.state !== "offline" || screen !== "login") return null;
  return (
    <p className={styles.notice} role="status">
      {t("assets.offlineNotice")}
    </p>
  );
}
