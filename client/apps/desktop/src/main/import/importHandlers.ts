/**
 * Manejadores `dc:import:*` (sprint 32, T5). Misma comprobación de remitente que el resto de
 * canales; contestan `{ ok, value } | { ok:false, code }` y el `main` nunca lanza hacia el
 * renderer.
 */

import {
  type ImportHeroesFlashApplyResult,
  type ImportHeroesFlashPreviewResult,
  IPC,
} from "../../shared/ipc";
import type { IpcMainLike } from "../sessionHost";
import { type HeroesFlashImporter, ImportError } from "./heroesFlash";

export function registerImportHandlers(opts: {
  ipc: IpcMainLike;
  windowId: number;
  importer: HeroesFlashImporter;
}): () => void {
  const { ipc, windowId, importer } = opts;
  const allowed = (event: { senderId: number }): boolean =>
    event.senderId === windowId;
  let busy = false;

  ipc.handle(
    IPC.importHeroesFlashPreview,
    async (event, ...args): Promise<ImportHeroesFlashPreviewResult> => {
      if (!allowed(event)) return { ok: false, code: "forbidden" };
      if (args.length > 0) return { ok: false, code: "invalid" };
      if (busy) return { ok: false, code: "invalid" };
      busy = true;
      try {
        return { ok: true, value: await importer.preview() };
      } catch (err) {
        return {
          ok: false,
          code: err instanceof ImportError ? err.code : "invalid",
        };
      } finally {
        busy = false;
      }
    },
  );
  ipc.handle(
    IPC.importHeroesFlashApply,
    async (event, ...args): Promise<ImportHeroesFlashApplyResult> => {
      if (!allowed(event)) return { ok: false, code: "forbidden" };
      const [mode] = args;
      if (args.length !== 1 || (mode !== "replace" && mode !== "merge")) {
        return { ok: false, code: "invalid" };
      }
      try {
        return { ok: true, value: await importer.apply(mode) };
      } catch (err) {
        return {
          ok: false,
          code: err instanceof ImportError ? err.code : "invalid",
        };
      }
    },
  );
  return () => {
    ipc.removeHandler(IPC.importHeroesFlashPreview);
    ipc.removeHandler(IPC.importHeroesFlashApply);
  };
}
