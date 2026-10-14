/**
 * Manejadores `dc:store:*`, `dc:secrets:*` y `dc:window:*`. Misma comprobación de remitente que
 * `dc:net:*`; los rechazos viajan como `{ ok:false, code }` y el `main` nunca lanza hacia el
 * renderer (docs/ipc.md, «`store`, `secrets` y `window`»).
 */

import {
  IPC,
  type SecretsDeleteResult,
  type SecretsGetResult,
  type SecretsSetResult,
  type StoreGetResult,
  type StoreSetResult,
} from "../shared/ipc";
import { type Secrets, SecretsError } from "./secrets";
import type { IpcMainLike } from "./sessionHost";
import { type Store, StoreError } from "./store";
import type { WindowApi } from "./windowApi";

export function registerBridgeHandlers(opts: {
  ipc: IpcMainLike;
  /** `webContents.id` de la única ventana; cualquier otro remitente es `forbidden`. */
  windowId: number;
  store: Store;
  secrets: Secrets;
  windowApi: WindowApi;
}): () => void {
  const { ipc, windowId, store, secrets, windowApi } = opts;
  const allowed = (event: { senderId: number }): boolean =>
    event.senderId === windowId;

  ipc.handle(IPC.storeGet, async (event, key): Promise<StoreGetResult> => {
    if (!allowed(event)) return { ok: false, code: "forbidden" };
    try {
      return { ok: true, value: await store.get(key) };
    } catch (err) {
      const invalidKey = err instanceof StoreError && err.code === "invalidKey";
      return { ok: false, code: invalidKey ? "invalidKey" : "invalid" };
    }
  });

  ipc.handle(
    IPC.storeSet,
    async (event, key, value): Promise<StoreSetResult> => {
      if (!allowed(event)) return { ok: false, code: "forbidden" };
      try {
        await store.set(key, value);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          code: err instanceof StoreError ? err.code : "invalid",
        };
      }
    },
  );

  ipc.handle(
    IPC.secretsGet,
    async (event, profileKey): Promise<SecretsGetResult> => {
      if (!allowed(event)) return { ok: false, code: "forbidden" };
      try {
        return { ok: true, value: await secrets.get(profileKey) };
      } catch (err) {
        const invalidKey =
          err instanceof SecretsError && err.code === "invalidKey";
        return { ok: false, code: invalidKey ? "invalidKey" : "invalid" };
      }
    },
  );

  ipc.handle(
    IPC.secretsSet,
    async (event, profileKey, secret): Promise<SecretsSetResult> => {
      if (!allowed(event)) return { ok: false, code: "forbidden" };
      try {
        await secrets.set(profileKey, secret);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          code: err instanceof SecretsError ? err.code : "invalid",
        };
      }
    },
  );

  ipc.handle(
    IPC.secretsDelete,
    async (event, profileKey): Promise<SecretsDeleteResult> => {
      if (!allowed(event)) return { ok: false, code: "forbidden" };
      try {
        await secrets.delete(profileKey);
        return { ok: true };
      } catch (err) {
        const invalidKey =
          err instanceof SecretsError && err.code === "invalidKey";
        return { ok: false, code: invalidKey ? "invalidKey" : "invalid" };
      }
    },
  );

  ipc.on(IPC.windowSetTitle, (event, title) => {
    if (allowed(event)) windowApi.setTitle(title);
  });
  ipc.on(IPC.windowFlashFrame, (event, on) => {
    if (allowed(event)) windowApi.flashFrame(on);
  });

  return () => {
    for (const channel of [
      IPC.storeGet,
      IPC.storeSet,
      IPC.secretsGet,
      IPC.secretsSet,
      IPC.secretsDelete,
    ]) {
      ipc.removeHandler(channel);
    }
    ipc.removeAllListeners(IPC.windowSetTitle);
    ipc.removeAllListeners(IPC.windowFlashFrame);
  };
}
