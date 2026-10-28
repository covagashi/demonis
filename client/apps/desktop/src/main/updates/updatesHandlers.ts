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

  ipc.handle(
    IPC.updatesStatus,
    (event): UpdatesStatusResult =>
      allowed(event)
        ? { ok: true, value: updater.status() }
        : { ok: false, code: "forbidden" },
  );
  ipc.on(IPC.updatesRestartNow, (event) => {
    if (allowed(event)) updater.restartNow();
  });
  ipc.on(IPC.updatesLater, (event) => {
    if (allowed(event)) updater.later();
  });
  ipc.on(IPC.updatesOpenDownload, (event) => {
    if (allowed(event)) void updater.openDownload();
  });

  return () => {
    ipc.removeHandler(IPC.updatesStatus);
    ipc.removeAllListeners(IPC.updatesRestartNow);
    ipc.removeAllListeners(IPC.updatesLater);
    ipc.removeAllListeners(IPC.updatesOpenDownload);
  };
}
