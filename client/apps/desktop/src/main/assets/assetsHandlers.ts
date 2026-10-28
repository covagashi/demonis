/**
 * Manejadores `dc:assets:*` (sprint 31, T3). Misma norma que `bridgeHandlers`: remitente
 * comprobado, argumentos revalidados y el `main` nunca lanza hacia el renderer.
 */

import {
  type AssetStatus,
  type AssetsApplyResult,
  type AssetsStatusResult,
  type AssetsVoidResult,
  IPC,
} from "../../shared/ipc";
import type { IpcMainLike } from "../sessionHost";
import type { ApplyOutcome, AssetsController } from "./Downloader";

export interface AssetsEventTarget {
  send(channel: string, payload: AssetStatus): void;
  isDestroyed(): boolean;
}

/** Controlador inerte para desarrollo (`assets-out/` o `--assets`): siempre «listo». */
export function createDevAssetsController(): AssetsController {
  const status: AssetStatus = {
    state: "ready",
    installedVersion: "dev",
    targetVersion: "dev",
    pendingApply: false,
    progress: {
      doneFiles: 0,
      totalFiles: 0,
      doneBytes: 0,
      totalBytes: 0,
      currentPath: null,
    },
    errorPath: null,
    detail: null,
    minApp: null,
  };
  return {
    status: async () => ({ ...status, progress: { ...status.progress } }),
    onProgress: () => () => undefined,
    start: async () => undefined,
    pause: () => undefined,
    retry: () => undefined,
    apply: async (): Promise<ApplyOutcome> => "none",
  };
}

export function registerAssetsHandlers(opts: {
  ipc: IpcMainLike;
  windowId: number;
  controller: AssetsController;
  target: AssetsEventTarget;
}): () => void {
  const { ipc, windowId, controller, target } = opts;
  const allowed = (event: { senderId: number }): boolean =>
    event.senderId === windowId;

  ipc.handle(
    IPC.assetsStatus,
    async (event, ...args): Promise<AssetsStatusResult> => {
      if (!allowed(event)) return { ok: false, code: "forbidden" };
      if (args.length > 0) return { ok: false, code: "invalid" };
      try {
        return { ok: true, value: await controller.status() };
      } catch {
        return { ok: false, code: "invalid" };
      }
    },
  );

  ipc.handle(
    IPC.assetsStart,
    async (event, ...args): Promise<AssetsVoidResult> => {
      if (!allowed(event)) return { ok: false, code: "forbidden" };
      if (args.length > 0) return { ok: false, code: "invalid" };
      // Vuelve al arrancar: el avance llega por `dc:assets:progress`.
      void controller.start();
      return { ok: true };
    },
  );

  ipc.handle(
    IPC.assetsApply,
    async (event, ...args): Promise<AssetsApplyResult> => {
      if (!allowed(event)) return { ok: false, code: "forbidden" };
      if (args.length > 0) return { ok: false, code: "invalid" };
      try {
        const outcome = await controller.apply();
        if (outcome === "applied") return { ok: true };
        if (outcome === "none") return { ok: false, code: "nothingPending" };
        return { ok: false, code: outcome };
      } catch {
        return { ok: false, code: "failed" };
      }
    },
  );

  ipc.on(IPC.assetsPause, (event, ...args) => {
    if (allowed(event) && args.length === 0) controller.pause();
  });
  ipc.on(IPC.assetsRetry, (event, ...args) => {
    if (allowed(event) && args.length === 0) controller.retry();
  });

  const off = controller.onProgress((status) => {
    if (target.isDestroyed()) return;
    try {
      target.send(IPC.assetsProgress, status);
    } catch (err) {
      console.error(
        "assets: send to renderer failed",
        err instanceof Error ? err.name : typeof err,
      );
    }
  });

  return () => {
    off();
    for (const channel of [
      IPC.assetsStatus,
      IPC.assetsStart,
      IPC.assetsApply,
    ]) {
      ipc.removeHandler(channel);
    }
    ipc.removeAllListeners(IPC.assetsPause);
    ipc.removeAllListeners(IPC.assetsRetry);
  };
}
