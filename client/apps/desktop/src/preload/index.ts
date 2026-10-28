/**
 * Preload (sandbox, CommonJS): implementa `DcBridge` (C2) sobre `ipcRenderer` y lo expone como
 * `window.dc`. Solo importa `electron` y `../shared/ipc`. Doble validación: aquí para fallar
 * pronto y de forma síncrona, y de nuevo en el `main` (la que cuenta). Semántica en
 * docs/ipc.md («Preload y `ElectronTransport`»).
 *
 * `contextBridge` copia los valores: los rechazos cruzan como `Error` cuyo `message` es el
 * código (`TransportOpenError`, `Error("tooLong")`...).
 */

import type {
  Endpoint,
  LinkStatus,
  SessionId,
  Transport,
} from "@dc/game-core/transport";
import { contextBridge, ipcRenderer } from "electron";

import pkg from "../../package.json";
import {
  ASSETS_BASE_URL,
  type AssetStatus,
  type ImportHeroesFlashApplied,
  type ImportHeroesFlashPreview,
  type ImportMode,
  IPC,
  isProfileKey,
  isStoreKey,
  isTransportOpenErrorCode,
  isValidEndpoint,
  isValidLine,
  isValidSessionId,
  MAX_SECRET_LENGTH,
  MAX_TITLE_LENGTH,
  type NetEvent,
  type OpenResult,
  parseAppVersion,
  TransportOpenError,
  type UpdateStatus,
} from "../shared/ipc";
import type { DcBridge, StoreKey } from "./api";

type LineListener = (sessionId: SessionId, line: string) => void;
type StatusListener = (
  sessionId: SessionId,
  status: LinkStatus,
  detail?: string,
) => void;

const lineListeners: LineListener[] = [];
const statusListeners: StatusListener[] = [];

function describe(err: unknown): string {
  return err instanceof Error ? err.name : typeof err;
}

// Un único oyente del canal de eventos; reparte en el orden del lote (S9, S10).
ipcRenderer.on(IPC.netEvents, (_event, batch: unknown) => {
  if (!Array.isArray(batch)) return;
  for (const item of batch as NetEvent[]) {
    if (item.type === "lines") {
      for (const line of item.lines) {
        for (const cb of [...lineListeners]) {
          try {
            cb(item.sessionId, line);
          } catch (err) {
            console.error("dc.net: line listener threw", describe(err));
          }
        }
      }
    } else if (item.type === "status") {
      for (const cb of [...statusListeners]) {
        try {
          cb(item.sessionId, item.status, item.detail);
        } catch (err) {
          console.error("dc.net: status listener threw", describe(err));
        }
      }
    }
  }
});

const updateListeners: Array<(status: UpdateStatus) => void> = [];

ipcRenderer.on(IPC.updatesEvent, (_event, status: unknown) => {
  if (typeof status !== "object" || status === null) return;
  for (const cb of [...updateListeners]) {
    try {
      cb(status as UpdateStatus);
    } catch (err) {
      console.error("dc.updates: listener threw", describe(err));
    }
  }
});

function subscribe<T>(list: T[], cb: T): () => void {
  list.push(cb);
  return () => {
    const index = list.indexOf(cb);
    if (index !== -1) list.splice(index, 1);
  };
}

const net: Transport = {
  async open(sessionId: SessionId, endpoint: Endpoint): Promise<void> {
    if (!isValidSessionId(sessionId) || !isValidEndpoint(endpoint)) {
      throw new TransportOpenError("invalid");
    }
    const result = (await ipcRenderer.invoke(IPC.netOpen, sessionId, {
      host: endpoint.host,
      port: endpoint.port,
      role: endpoint.role,
    })) as OpenResult | undefined;
    if (result?.ok === true) return;
    throw new TransportOpenError(
      result !== undefined && isTransportOpenErrorCode(result.code)
        ? result.code
        : "refused",
    );
  },
  send(sessionId: SessionId, line: string): void {
    if (!isValidSessionId(sessionId)) {
      throw new RangeError("send: invalid session id");
    }
    if (!isValidLine(line)) {
      throw new RangeError("send: invalid line (empty, too long or with NUL)");
    }
    ipcRenderer.send(IPC.netSend, sessionId, line);
  },
  close(sessionId: SessionId): void {
    if (!isValidSessionId(sessionId)) return;
    ipcRenderer.send(IPC.netClose, sessionId);
  },
  onLine: (cb) => subscribe(lineListeners, cb),
  onStatus: (cb) => subscribe(statusListeners, cb),
};

interface Reply {
  ok: boolean;
  code?: string;
  value?: unknown;
}

/** Desenvuelve `{ ok, value } | { ok:false, code }`; el rechazo es `Error(code)`. */
async function call(channel: string, ...args: unknown[]): Promise<unknown> {
  const reply = (await ipcRenderer.invoke(channel, ...args)) as
    | Reply
    | undefined;
  if (reply?.ok === true) return reply.value;
  throw new Error(typeof reply?.code === "string" ? reply.code : "invalid");
}

const assetListeners: ((status: AssetStatus) => void)[] = [];
ipcRenderer.on(IPC.assetsProgress, (_event, status: unknown) => {
  if (typeof status !== "object" || status === null) return;
  for (const cb of [...assetListeners]) {
    try {
      cb(status as AssetStatus);
    } catch (err) {
      console.error("dc.assets: progress listener threw", describe(err));
    }
  }
});

const bridge: DcBridge = {
  version: parseAppVersion(process.argv, pkg.version),
  net,
  store: {
    async get<T>(key: StoreKey): Promise<T | undefined> {
      if (!isStoreKey(key)) throw new Error("invalidKey");
      return (await call(IPC.storeGet, key)) as T | undefined;
    },
    async set<T>(key: StoreKey, value: T): Promise<void> {
      if (!isStoreKey(key)) throw new Error("invalidKey");
      await call(IPC.storeSet, key, value);
    },
  },
  secrets: {
    async get(profileKey: string): Promise<string | undefined> {
      if (!isProfileKey(profileKey)) throw new Error("invalidKey");
      return (await call(IPC.secretsGet, profileKey)) as string | undefined;
    },
    async set(profileKey: string, secret: string): Promise<void> {
      if (!isProfileKey(profileKey)) throw new Error("invalidKey");
      if (typeof secret !== "string") throw new Error("invalid");
      if (secret.length > MAX_SECRET_LENGTH) throw new Error("tooLong");
      await call(IPC.secretsSet, profileKey, secret);
    },
    async delete(profileKey: string): Promise<void> {
      if (!isProfileKey(profileKey)) throw new Error("invalidKey");
      await call(IPC.secretsDelete, profileKey);
    },
  },
  window: {
    setTitle(title: string): void {
      if (typeof title !== "string") return;
      ipcRenderer.send(IPC.windowSetTitle, title.slice(0, MAX_TITLE_LENGTH));
    },
    flashFrame(on: boolean): void {
      ipcRenderer.send(IPC.windowFlashFrame, on === true);
    },
    isFocused(): boolean {
      return document.hasFocus();
    },
  },
  assetsBaseUrl: ASSETS_BASE_URL,
  assets: {
    async status(): Promise<AssetStatus> {
      return (await call(IPC.assetsStatus)) as AssetStatus;
    },
    onProgress(cb: (status: AssetStatus) => void): () => void {
      if (typeof cb !== "function") throw new Error("invalid");
      return subscribe(assetListeners, cb);
    },
    async start(): Promise<void> {
      await call(IPC.assetsStart);
    },
    pause(): void {
      ipcRenderer.send(IPC.assetsPause);
    },
    retry(): void {
      ipcRenderer.send(IPC.assetsRetry);
    },
    async apply(): Promise<void> {
      await call(IPC.assetsApply);
    },
  },
  importer: {
    async previewHeroesFlash(): Promise<ImportHeroesFlashPreview> {
      return (await call(
        IPC.importHeroesFlashPreview,
      )) as ImportHeroesFlashPreview;
    },
    async applyHeroesFlash(
      mode: ImportMode,
    ): Promise<ImportHeroesFlashApplied> {
      if (mode !== "replace" && mode !== "merge") throw new Error("invalid");
      return (await call(
        IPC.importHeroesFlashApply,
        mode,
      )) as ImportHeroesFlashApplied;
    },
  },
  updates: {
    status: async (): Promise<UpdateStatus> =>
      (await call(IPC.updatesStatus)) as UpdateStatus,
    onStatus: (cb) => subscribe(updateListeners, cb),
    restartNow(confirmedSessions?: number): void {
      if (confirmedSessions === undefined) {
        ipcRenderer.send(IPC.updatesRestartNow);
        return;
      }
      if (!Number.isSafeInteger(confirmedSessions) || confirmedSessions < 0) {
        throw new Error("invalid");
      }
      ipcRenderer.send(IPC.updatesRestartNow, confirmedSessions);
    },
    later(): void {
      ipcRenderer.send(IPC.updatesLater);
    },
    openDownload(): void {
      ipcRenderer.send(IPC.updatesOpenDownload);
    },
  },
};

contextBridge.exposeInMainWorld("dc", bridge);
