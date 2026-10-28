/**
 * Manejadores `dc:updates:*` (sprint 31, T5). Misma comprobación de remitente que el resto de
 * canales; los `invoke` contestan `{ ok, value } | { ok:false, code }` y los `send` no contestan.
 */

import { IPC, type UpdatesStatusResult } from "../../shared/ipc";
import type { IpcMainLike } from "../sessionHost";
import type { Updater } from "./Updater";

export function registerUpdatesHandlers(opts: {
  ipc: IpcMainLike;
  windowId: number;
  updater: Updater;
}): () => void {
  const { ipc, windowId, updater } = opts;
  const allowed = (event: { senderId: number }): boolean =>
    event.senderId === windowId;

  ipc.handle(IPC.updatesStatus, (event, ...args): UpdatesStatusResult => {
    if (!allowed(event)) return { ok: false, code: "forbidden" };
    if (args.length > 0) return { ok: false, code: "invalid" };
    return { ok: true, value: updater.status() };
  });
  // `restartNow(confirmedSessions?)`: entero >= 0 o nada; cualquier otra cosa se ignora.
  ipc.on(IPC.updatesRestartNow, (event, ...args) => {
    if (!allowed(event) || args.length > 1) return;
    const confirmed = args[0] ?? 0;
    if (
      typeof confirmed !== "number" ||
      !Number.isSafeInteger(confirmed) ||
      confirmed < 0
    ) {
      return;
    }
    updater.restartNow(confirmed);
  });
  ipc.on(IPC.updatesLater, (event, ...args) => {
    if (allowed(event) && args.length === 0) updater.later();
  });
  ipc.on(IPC.updatesOpenDownload, (event, ...args) => {
    if (allowed(event) && args.length === 0) void updater.openDownload();
  });

  return () => {
    ipc.removeHandler(IPC.updatesStatus);
    ipc.removeAllListeners(IPC.updatesRestartNow);
    ipc.removeAllListeners(IPC.updatesLater);
    ipc.removeAllListeners(IPC.updatesOpenDownload);
  };
}
