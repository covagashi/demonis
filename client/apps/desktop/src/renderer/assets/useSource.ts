import { useEffect, useRef, useState } from "react";

import type { AssetStatus, UpdateStatus } from "../../shared/ipc";
import type { AssetsSource, UpdatesSource } from "./source";

/** Último `AssetStatus` de la fuente (`null` hasta la primera lectura). */
export function useAssetStatus(
  source: AssetsSource | null,
  onStatus?: (status: AssetStatus) => void,
): AssetStatus | null {
  const [status, setStatus] = useState<AssetStatus | null>(null);
  const listener = useRef(onStatus);
  listener.current = onStatus;
  useEffect(() => {
    if (source === null) return;
    let live = true;
    const apply = (next: AssetStatus): void => {
      if (!live) return;
      listener.current?.(next);
      setStatus(next);
    };
    const off = source.onProgress(apply);
    source.status().then(apply, () => undefined);
    return () => {
      live = false;
      off();
    };
  }, [source]);
  return status;
}

/** Último `UpdateStatus` de la fuente (`null` hasta la primera lectura o sin fuente). */
export function useUpdateStatus(
  source: UpdatesSource | null,
): UpdateStatus | null {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  useEffect(() => {
    if (source === null) return;
    let live = true;
    const apply = (next: UpdateStatus): void => {
      if (live) setStatus(next);
    };
    const off = source.onStatus(apply);
    source.status().then(apply, () => undefined);
    return () => {
      live = false;
      off();
    };
  }, [source]);
  return status;
}
