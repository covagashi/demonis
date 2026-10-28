import { Button, Gauge, t } from "@dc/ui";
import type { ReactElement } from "react";

import type { AssetStatus, UpdateMode } from "../../shared/ipc";
import styles from "./AssetsScreen.module.css";
import {
  formatBytes,
  formatEta,
  formatSpeed,
  requiredSpace,
  trimLeft,
} from "./format";

export interface AssetsScreenProps {
  status: AssetStatus;
  /** Velocidad media de los últimos 10 s en bytes por segundo, o `null` si aún no se conoce. */
  speed: number | null;
  /** Modo del actualizador: en `notify`, `appTooOld` ofrece «Descargar». */
  updateMode?: UpdateMode | null;
  onPause: () => void;
  onResume: () => void;
  onRetry: () => void;
  onDownload: () => void;
}

/** Texto de estado de cada fase (maqueta `AssetsScreen`, sprint 31). */
function statusText(status: AssetStatus): string {
  switch (status.state) {
    case "noSpace":
      return t("assets.status.noSpace", {
        size: formatBytes(requiredSpace(status.progress.totalBytes)),
      });
    case "error":
      return t(
        status.detail === "network"
          ? "assets.status.network"
          : "assets.status.error",
      );
    case "offline":
      return t("assets.status.offline");
    default:
      return t(`assets.status.${status.state}`);
  }
}

/** Etiqueta de la barra: «1,2 GB de 1,5 GB · 14 MB/s · quedan 2 min». */
function progressText(status: AssetStatus, speed: number | null): string {
  const { doneBytes, totalBytes } = status.progress;
  const done = formatBytes(doneBytes);
  const total = formatBytes(totalBytes);
  if (status.state !== "downloading" || speed === null || speed <= 0) {
    return t("assets.progress.noSpeed", { done, total });
  }
  return t("assets.progress", {
    done,
    total,
    speed: formatSpeed(speed),
    eta: formatEta(Math.max(0, totalBytes - doneBytes) / speed),
  });
}

const SHOWS_BAR = new Set(["downloading", "paused", "error", "ready"]);

/**
 * Pantalla de descarga de recursos, antes del login (sprint 31, T7). Presentacional: el estado y las
 * acciones llegan por props (`AssetsGate` las conecta con `window.dc.assets`).
 */
export function AssetsScreen({
  status,
  speed,
  updateMode = null,
  onPause,
  onResume,
  onRetry,
  onDownload,
}: AssetsScreenProps): ReactElement {
  const { state, progress } = status;
  const failed = state === "error";
  const bar = SHOWS_BAR.has(state) && progress.totalBytes > 0;
  const spinner =
    state === "checking" || state === "idle" || state === "verifying";
  const ready = state === "ready";
  const shownPath = failed ? status.errorPath : progress.currentPath;
  return (
    <div className={styles.screen} data-screen="assets" data-state={state}>
      <section className={styles.card} aria-label={t("assets.title")}>
        <h1 className={styles.title}>{t("assets.title")}</h1>
        <p className={styles.state} role="status" aria-live="polite">
          {statusText(status)}
        </p>
        {spinner && <span className={styles.spinner} aria-hidden="true" />}
        {bar && (
          <Gauge
            className={styles.gauge ?? ""}
            kind="xp"
            value={ready ? progress.totalBytes : progress.doneBytes}
            max={progress.totalBytes}
            ariaLabel={t("assets.title")}
            text={progressText(status, speed)}
          />
        )}
        {shownPath !== null && (state === "downloading" || failed) && (
          <p className={styles.path} title={shownPath}>
            {trimLeft(shownPath)}
          </p>
        )}
        <div className={styles.actions}>
          {state === "downloading" && (
            <Button variant="secondary" onClick={onPause}>
              {t("assets.pause")}
            </Button>
          )}
          {state === "paused" && (
            <Button variant="secondary" onClick={onResume}>
              {t("assets.resume")}
            </Button>
          )}
          {(failed || state === "noSpace" || state === "offline") && (
            <Button variant="primary" onClick={onRetry}>
              {t("assets.retry")}
            </Button>
          )}
          {state === "appTooOld" && updateMode === "notify" && (
            <Button variant="primary" onClick={onDownload}>
              {t("assets.download")}
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}
