import { type ReactElement, useEffect, useRef, useState } from "react";

import type { AssetStatus } from "../../shared/ipc";
import { AssetsScreen } from "./AssetsScreen";
import { averageSpeed, pushSample, type SpeedSample } from "./format";
import type { AssetsSource, UpdatesSource } from "./source";
import { useAssetStatus, useUpdateStatus } from "./useSource";

/** Pausa entre «listo» y el paso al login (maqueta). */
export const READY_DELAY_MS = 600;

/**
 * Con versión instalada la app abre sin esta pantalla (descarga en segundo plano, regla 7); sin
 * ella hay que descargar antes de poder pintar nada.
 */
export function needsAssetsScreen(status: AssetStatus): boolean {
  return status.installedVersion === null && status.state !== "ready";
}

export interface AssetsGateProps {
  source: AssetsSource;
  updates?: UpdatesSource | null;
  /** Velocidad fija (capturas); sin ella se mide con las muestras de los últimos 10 s. */
  speedOverride?: number | null | undefined;
  now?: () => number;
  /** La descarga terminó (o ya había versión): la app puede seguir arrancando. */
  onDone: () => void;
}

/** Conecta `AssetsScreen` con `window.dc.assets` y avisa cuando los recursos están listos. */
export function AssetsGate({
  source,
  updates = null,
  speedOverride,
  now = Date.now,
  onDone,
}: AssetsGateProps): ReactElement | null {
  const samples = useRef<SpeedSample[]>([]);
  const [speed, setSpeed] = useState<number | null>(null);
  const track = useRef((next: AssetStatus): void => {
    if (next.state !== "downloading") {
      samples.current = [];
      setSpeed(null);
      return;
    }
    samples.current = pushSample(samples.current, {
      at: now(),
      bytes: next.progress.doneBytes,
    });
    setSpeed(averageSpeed(samples.current));
  });
  const status = useAssetStatus(source, track.current);
  const updateStatus = useUpdateStatus(updates);
  const done = useRef(onDone);
  done.current = onDone;
  const finished =
    status !== null &&
    (status.state === "ready" || status.installedVersion !== null);
  useEffect(() => {
    if (!finished) return;
    // Con versión instalada no hay nada que enseñar: sigue de inmediato.
    const immediate = status?.state !== "ready";
    const timer = setTimeout(
      () => done.current(),
      immediate ? 0 : READY_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [finished, status?.state]);
  if (status === null) return null;
  return (
    <AssetsScreen
      status={status}
      speed={speedOverride === undefined ? speed : speedOverride}
      updateMode={updateStatus?.mode ?? null}
      onPause={() => source.pause()}
      onResume={() => void source.start()}
      onRetry={() => source.retry()}
      onDownload={() => updates?.openDownload()}
    />
  );
}
