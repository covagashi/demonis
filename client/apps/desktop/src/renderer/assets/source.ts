/**
 * Fuentes de estado de la pantalla de recursos y del aviso de actualización (sprint 31, T7).
 * Reflejan los miembros opcionales `window.dc.assets` y `window.dc.updates`; en las capturas se
 * sustituyen por un estado fijo (`?assetsDemo=` y `?updateDemo=`, solo con `NODE_ENV=test`).
 */

import type { AssetStatus, UpdateStatus } from "../../shared/ipc";

export interface AssetsSource {
  status(): Promise<AssetStatus>;
  onProgress(cb: (status: AssetStatus) => void): () => void;
  start(): Promise<void>;
  pause(): void;
  retry(): void;
}

export interface UpdatesSource {
  status(): Promise<UpdateStatus>;
  onStatus(cb: (status: UpdateStatus) => void): () => void;
  restartNow(confirmedSessions?: number): void;
  later(): void;
  openDownload(): void;
}

const EMPTY_PROGRESS = {
  doneFiles: 0,
  totalFiles: 0,
  doneBytes: 0,
  totalBytes: 0,
  currentPath: null,
} as const;

const GB = 1024 ** 3;
const MB = 1024 ** 2;

function asset(over: Partial<AssetStatus>): AssetStatus {
  return {
    state: "downloading",
    installedVersion: null,
    targetVersion: "3f9a1c7d2b40",
    pendingApply: false,
    progress: { ...EMPTY_PROGRESS },
    errorPath: null,
    detail: null,
    minApp: null,
    ...over,
  };
}

/** Estados fijos para las capturas. `speed` en bytes por segundo (la media real depende del reloj). */
export const ASSET_DEMOS: Readonly<
  Record<string, { status: AssetStatus; speed: number | null }>
> = {
  downloading: {
    speed: 14 * MB,
    status: asset({
      progress: {
        doneFiles: 21_480,
        totalFiles: 35_970,
        doneBytes: Math.round(1.2 * GB),
        totalBytes: Math.round(1.5 * GB),
        currentPath: "maps/0/1234/ground_variant_0042/layer_3/tile_00871.webp",
      },
    }),
  },
  paused: {
    speed: null,
    status: asset({
      state: "paused",
      progress: {
        doneFiles: 21_480,
        totalFiles: 35_970,
        doneBytes: Math.round(1.2 * GB),
        totalBytes: Math.round(1.5 * GB),
        currentPath: "maps/0/1234/ground_variant_0042/layer_3/tile_00871.webp",
      },
    }),
  },
  noSpace: {
    speed: null,
    status: asset({
      state: "noSpace",
      detail: "noSpace",
      progress: { ...EMPTY_PROGRESS, totalFiles: 35_970, totalBytes: 2.5 * GB },
    }),
  },
  error: {
    speed: null,
    status: asset({
      state: "error",
      detail: "download",
      errorPath: "sprites/classes/12/anim_walk_0003.webp",
      progress: {
        doneFiles: 12_000,
        totalFiles: 35_970,
        doneBytes: Math.round(0.6 * GB),
        totalBytes: Math.round(1.5 * GB),
        currentPath: "sprites/classes/12/anim_walk_0003.webp",
      },
    }),
  },
  appTooOld: {
    speed: null,
    status: asset({ state: "appTooOld", minApp: "1.4.0" }),
  },
};

export const UPDATE_DEMOS: Readonly<Record<string, UpdateStatus>> = {
  auto: {
    state: "ready",
    mode: "auto",
    version: "1.3.0",
    progress: null,
    sessionsConnected: 0,
    dismissed: false,
    errorCode: null,
  },
  autoSessions: {
    state: "ready",
    mode: "auto",
    version: "1.3.0",
    progress: null,
    sessionsConnected: 3,
    dismissed: false,
    errorCode: null,
  },
  notify: {
    state: "available",
    mode: "notify",
    version: "1.3.0",
    progress: null,
    sessionsConnected: 0,
    dismissed: false,
    errorCode: null,
  },
};

const noop = (): void => undefined;

/** Fuente de recursos con un estado fijo (capturas). */
export function demoAssetsSource(name: string): {
  source: AssetsSource;
  speed: number | null;
} | null {
  const demo = ASSET_DEMOS[name];
  if (demo === undefined) return null;
  return {
    speed: demo.speed,
    source: {
      status: async () => demo.status,
      onProgress: () => noop,
      start: async () => undefined,
      pause: noop,
      retry: noop,
    },
  };
}

/** Fuente de actualizaciones con un estado fijo (capturas). */
export function demoUpdatesSource(name: string): UpdatesSource | null {
  const demo = UPDATE_DEMOS[name];
  if (demo === undefined) return null;
  return {
    status: async () => demo,
    onStatus: () => noop,
    restartNow: noop,
    later: noop,
    openDownload: noop,
  };
}
