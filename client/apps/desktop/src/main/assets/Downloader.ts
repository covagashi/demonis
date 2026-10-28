/**
 * Descarga diferencial de assets (sprint 31, T3; reglas en el sprint, «Reglas de la descarga
 * diferencial»). Máquina de estados sobre el `AssetStore` de T2:
 *
 *   idle -> checking -> downloading -> verifying -> ready
 *                \-> offline | appTooOld | incompatible | noSpace | error
 *   downloading <-> paused
 *
 * Sin Electron: el `main` pasa la URL base, la versión de la app y la política de sesiones.
 * La primera instalación se activa sola (`commit`); una versión nueva con otra ya instalada se
 * descarga pero solo se activa con `apply()` (sin sesiones conectadas) o en el siguiente
 * arranque (`applyPendingAtBoot`), porque cambiar `current.json` bajo una partida en curso
 * mezclaría versiones de assets.
 */

import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  mkdir,
  open,
  readFile,
  rename,
  rm,
  stat,
  statfs,
} from "node:fs/promises";
import { dirname, join } from "node:path";

import type { AssetProgress, AssetStatus } from "../../shared/ipc";
import { type AssetStore, AssetStoreError } from "./AssetStore";
import {
  type AssetChannel,
  CHANNEL_NAME_RE,
  ChannelError,
  checkChannel,
  parseChannel,
  SHA1_RE,
} from "./channel";
import { ManifestError, parseRemoteManifest, sha1Hex } from "./manifestHash";

export const DOWNLOAD_CONCURRENCY = 4;
export const HEAD_CONCURRENCY = 8;
/** Esperas antes de cada reintento por fichero: 3 reintentos, 4 intentos en total. */
export const RETRY_DELAYS_MS: readonly number[] = [1000, 4000, 16000];
export const PROGRESS_INTERVAL_MS = 250;
export const SPACE_MARGIN_RATIO = 0.1;
export const SPACE_MARGIN_BYTES = 200 * 1024 * 1024;
const SMALL_REQUEST_TIMEOUT_MS = 30_000;
const PENDING_FILE = "pending.json";

/** Contrato que ve el IPC; `Downloader` lo cumple y en desarrollo hay una versión inerte. */
export interface AssetsController {
  status(): Promise<AssetStatus>;
  onProgress(cb: (status: AssetStatus) => void): () => void;
  /** Arranca la comprobación y la descarga; la promesa vuelve al terminar la ejecución. */
  start(): Promise<void>;
  pause(): void;
  retry(): void;
  apply(): Promise<ApplyOutcome>;
}

export type ApplyOutcome = "applied" | "none" | "busy" | "failed";

export interface DownloaderOptions {
  store: AssetStore;
  /** Sin barra final; `null` si no está configurada (estado `error` con `noBaseUrl`). */
  baseUrl: string | null;
  appVersion: string;
  channel?: string;
  fetch?: typeof fetch;
  /** Bytes libres en el disco de `dir`. Por defecto `fs.statfs`. */
  freeBytes?: (dir: string) => Promise<number>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  /** ¿Hay sesiones de juego conectadas? Bloquea `apply`. */
  hasSessions?: () => boolean;
  concurrency?: number;
  retryDelaysMs?: readonly number[];
  progressIntervalMs?: number;
}

const ZERO: AssetProgress = {
  doneFiles: 0,
  totalFiles: 0,
  doneBytes: 0,
  totalBytes: 0,
  currentPath: null,
};

class PausedError extends Error {
  constructor() {
    super("paused");
    this.name = "PausedError";
  }
}

class StopRun extends Error {
  readonly status: Partial<AssetStatus>;
  constructor(status: Partial<AssetStatus>) {
    super("stop");
    this.name = "StopRun";
    this.status = status;
  }
}

export interface Downloader extends AssetsController {
  /** Activa una versión descargada en la ejecución anterior; se llama antes de abrir la ventana. */
  applyPendingAtBoot(): Promise<ApplyOutcome>;
}

export function createDownloader(opts: DownloaderOptions): Downloader {
  const { store, baseUrl, appVersion } = opts;
  const channelName = opts.channel ?? "stable";
  const doFetch = opts.fetch ?? fetch;
  const now = opts.now ?? Date.now;
  const concurrency = opts.concurrency ?? DOWNLOAD_CONCURRENCY;
  const retryDelays = opts.retryDelaysMs ?? RETRY_DELAYS_MS;
  const progressEvery = opts.progressIntervalMs ?? PROGRESS_INTERVAL_MS;
  const freeBytes =
    opts.freeBytes ??
    (async (dir: string): Promise<number> => {
      const s = await statfs(dir);
      return Number(s.bavail) * Number(s.bsize);
    });
  const sleepRaw =
    opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  if (!CHANNEL_NAME_RE.test(channelName)) {
    throw new RangeError(`canal no válido: ${channelName}`);
  }

  let status: AssetStatus = {
    state: "idle",
    installedVersion: null,
    targetVersion: null,
    pendingApply: false,
    progress: { ...ZERO },
    errorPath: null,
    detail: null,
    minApp: null,
  };
  const listeners = new Set<(s: AssetStatus) => void>();
  let lastEmit = Number.NEGATIVE_INFINITY;

  let run: Promise<void> | null = null;
  let abort: AbortController | null = null;
  let paused = false;

  function snapshot(): AssetStatus {
    return { ...status, progress: { ...status.progress } };
  }

  function emit(): void {
    lastEmit = now();
    const copy = snapshot();
    for (const cb of [...listeners]) {
      try {
        cb(copy);
      } catch (err) {
        console.error(
          "assets: progress listener threw",
          err instanceof Error ? err.name : typeof err,
        );
      }
    }
  }

  /** Cambio de estado: se emite siempre. */
  function set(patch: Partial<AssetStatus>): void {
    status = { ...status, ...patch };
    emit();
  }

  /** Cambio de avance: se emite como mucho cada `progressEvery` ms. */
  function setProgress(patch: Partial<AssetProgress>): void {
    status = { ...status, progress: { ...status.progress, ...patch } };
    if (now() - lastEmit >= progressEvery) emit();
  }

  const url = (path: string): string => `${baseUrl}/assets/${path}`;

  function throwIfPaused(): void {
    if (paused) throw new PausedError();
  }

  async function sleep(ms: number): Promise<void> {
    const signal = abort?.signal;
    await Promise.race([
      sleepRaw(ms),
      new Promise<never>((_, reject) => {
        if (signal === undefined) return;
        if (signal.aborted) reject(new PausedError());
        signal.addEventListener("abort", () => reject(new PausedError()), {
          once: true,
        });
      }),
    ]);
  }

  /** Petición corta con tiempo límite; se cancela también al pausar. */
  async function getSmall(
    path: string,
    init: RequestInit = {},
  ): Promise<Response> {
    const signals: AbortSignal[] = [
      AbortSignal.timeout(SMALL_REQUEST_TIMEOUT_MS),
    ];
    if (abort !== null) signals.push(abort.signal);
    try {
      return await doFetch(url(path), {
        ...init,
        signal: AbortSignal.any(signals),
      });
    } catch (err) {
      throwIfPaused();
      throw err;
    }
  }

  async function readPendingVersion(): Promise<string | null> {
    try {
      const raw = JSON.parse(
        await readFile(join(store.dir, PENDING_FILE), "utf8"),
      ) as { version?: unknown };
      return typeof raw.version === "string" ? raw.version : null;
    } catch {
      return null;
    }
  }

  async function writePending(version: string): Promise<void> {
    await mkdir(store.dir, { recursive: true });
    const file = join(store.dir, PENDING_FILE);
    const tmp = `${file}.tmp`;
    const handle = await open(tmp, "w");
    try {
      await handle.writeFile(`${JSON.stringify({ version })}\n`, "utf8");
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(tmp, file);
  }

  async function clearPending(): Promise<void> {
    await rm(join(store.dir, PENDING_FILE), { force: true });
  }

  async function applyPending(): Promise<ApplyOutcome> {
    const version = await readPendingVersion();
    if (version === null) return "none";
    if (opts.hasSessions?.() === true) return "busy";
    const current = await store.current();
    if (current?.version === version) {
      await clearPending();
      return "none";
    }
    try {
      await store.commit(version);
    } catch (err) {
      if (err instanceof AssetStoreError) await clearPending();
      return "failed";
    }
    await clearPending();
    await store.gc().catch(() => undefined);
    set({ installedVersion: version, pendingApply: false });
    return "applied";
  }

  // ---- ejecución -----------------------------------------------------------------------------

  async function fetchChannel(): Promise<AssetChannel> {
    const res = await getSmall(`channels/${channelName}.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return parseChannel(await res.text());
  }

  async function fetchManifest(
    channel: AssetChannel,
  ): Promise<{ text: string; files: Record<string, string> }> {
    const res = await getSmall(`manifests/${channel.version}.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (sha1Hex(bytes) !== channel.manifestSha1) {
      throw new StopRun({ state: "error", detail: "manifestSha1" });
    }
    const text = new TextDecoder().decode(bytes);
    const parsed = parseRemoteManifest(text);
    if (parsed.version !== channel.version) {
      throw new StopRun({ state: "error", detail: "manifestVersion" });
    }
    return { text, files: parsed.files };
  }

  async function writeManifest(version: string, text: string): Promise<void> {
    const dir = join(store.dir, "manifests");
    await mkdir(dir, { recursive: true });
    const file = join(dir, `${version}.json`);
    const tmp = `${file}.tmp`;
    const handle = await open(tmp, "w");
    try {
      await handle.writeFile(text, "utf8");
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(tmp, file);
  }

  async function fetchSizes(
    version: string,
    shas: readonly string[],
  ): Promise<Map<string, number>> {
    const sizes = new Map<string, number>();
    try {
      const res = await getSmall(`manifests/${version}.sizes.json`);
      if (res.ok) {
        const raw = JSON.parse(await res.text()) as Record<string, unknown>;
        for (const sha of shas) {
          const n = raw[sha];
          if (typeof n === "number" && Number.isSafeInteger(n) && n >= 0) {
            sizes.set(sha, n);
          }
        }
      } else {
        await res.body?.cancel();
      }
    } catch (err) {
      if (err instanceof PausedError) throw err;
    }
    const unknown = shas.filter((sha) => !sizes.has(sha));
    let next = 0;
    const worker = async (): Promise<void> => {
      while (next < unknown.length) {
        throwIfPaused();
        const sha = unknown[next++] as string;
        try {
          const res = await getSmall(`objects/${sha.slice(0, 2)}/${sha}`, {
            method: "HEAD",
          });
          const n = Number(res.headers.get("content-length"));
          sizes.set(sha, res.ok && Number.isSafeInteger(n) && n >= 0 ? n : 0);
        } catch (err) {
          if (err instanceof PausedError) throw err;
          sizes.set(sha, 0);
        }
      }
    };
    await Promise.all(
      Array.from(
        { length: Math.min(HEAD_CONCURRENCY, unknown.length) },
        worker,
      ),
    );
    return sizes;
  }

  async function partSize(sha: string): Promise<number> {
    try {
      return (await stat(store.partPathFor(sha))).size;
    } catch {
      return 0;
    }
  }

  function hashFile(path: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = createHash("sha1");
      const stream = createReadStream(path);
      stream.on("error", reject);
      stream.on("data", (chunk) => hash.update(chunk));
      stream.on("end", () => resolve(hash.digest("hex")));
    });
  }

  async function renameFinal(from: string, to: string): Promise<void> {
    for (let attempt = 0; ; attempt++) {
      try {
        await rename(from, to);
        return;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code ?? "";
        const retry = code === "EPERM" || code === "EBUSY" || code === "EACCES";
        if (!retry || attempt >= 2) throw err;
        await sleepRaw(200);
      }
    }
  }

  interface Plan {
    paths: Map<string, string>;
    sizes: Map<string, number>;
    /** Bytes ya contados (suma de `.part` presentes) por objeto. */
    credited: Map<string, number>;
  }

  async function downloadOnce(sha: string, plan: Plan): Promise<void> {
    const part = store.partPathFor(sha);
    const final = store.pathFor(sha);
    await mkdir(dirname(final), { recursive: true });
    const size = plan.sizes.get(sha);
    const known = size !== undefined && size > 0 ? size : undefined;

    const credit = (delta: number): void => {
      plan.credited.set(sha, (plan.credited.get(sha) ?? 0) + delta);
      setProgress({ doneBytes: status.progress.doneBytes + delta });
    };
    const discardPart = async (): Promise<void> => {
      await rm(part, { force: true });
      credit(-(plan.credited.get(sha) ?? 0));
    };

    let offset = await partSize(sha);
    if (known !== undefined && offset > known) {
      await discardPart();
      offset = 0;
    }
    if (known === undefined || offset < known) {
      const headers: Record<string, string> = {};
      if (offset > 0) headers.Range = `bytes=${offset}-`;
      let res: Response;
      try {
        const signal = abort?.signal;
        res = await doFetch(url(`objects/${sha.slice(0, 2)}/${sha}`), {
          headers,
          ...(signal === undefined ? {} : { signal }),
        });
      } catch (err) {
        throwIfPaused();
        throw err;
      }
      if (res.status === 416) {
        await res.body?.cancel();
        await discardPart();
        throw new Error("HTTP 416");
      }
      if (!res.ok) {
        await res.body?.cancel();
        throw new Error(`HTTP ${res.status}`);
      }
      const resumed =
        res.status === 206 &&
        offset > 0 &&
        (res.headers.get("content-range") ?? "").startsWith(`bytes ${offset}-`);
      if (!resumed && offset > 0) {
        await discardPart();
        offset = 0;
      }
      const handle = await open(part, resumed ? "a" : "w");
      try {
        const reader = res.body?.getReader();
        if (reader !== undefined) {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            await handle.write(value);
            credit(value.byteLength);
          }
        }
        await handle.sync();
      } catch (err) {
        throwIfPaused();
        throw err;
      } finally {
        await handle.close();
      }
    }

    const actual = await partSize(sha);
    if (known !== undefined && actual < known) {
      throw new Error("incomplete");
    }
    if ((await hashFile(part)) !== sha) {
      await discardPart();
      throw new Error("sha1");
    }
    await renameFinal(part, final);
  }

  async function downloadObject(sha: string, plan: Plan): Promise<void> {
    for (let attempt = 0; ; attempt++) {
      throwIfPaused();
      try {
        await downloadOnce(sha, plan);
        setProgress({ doneFiles: status.progress.doneFiles + 1 });
        return;
      } catch (err) {
        if (err instanceof PausedError) throw err;
        const delay = retryDelays[attempt];
        if (delay === undefined) throw err;
        await sleep(delay);
      }
    }
  }

  async function execute(): Promise<void> {
    const startedFrom = await store.current();
    set({
      state: "checking",
      installedVersion: startedFrom?.version ?? null,
      targetVersion: null,
      pendingApply: (await readPendingVersion()) !== null,
      progress: { ...ZERO },
      errorPath: null,
      detail: null,
      minApp: null,
    });
    const installed = startedFrom?.version ?? null;
    if (baseUrl === null) {
      throw new StopRun({ state: "error", detail: "noBaseUrl" });
    }

    let channel: AssetChannel;
    try {
      channel = await fetchChannel();
    } catch (err) {
      if (err instanceof PausedError) throw err;
      if (err instanceof ChannelError) {
        throw new StopRun({ state: "error", detail: "channelInvalid" });
      }
      throw new StopRun({
        state: installed === null ? "error" : "offline",
        detail: "network",
      });
    }
    set({ targetVersion: channel.version });
    const verdict = checkChannel(channel, appVersion);
    if (verdict === "appTooOld") {
      throw new StopRun({ state: "appTooOld", minApp: channel.minApp });
    }
    if (verdict === "incompatible") {
      throw new StopRun({ state: "incompatible" });
    }
    if (channel.version === installed) {
      await clearPending();
      throw new StopRun({ state: "ready", pendingApply: false });
    }

    let manifest: { text: string; files: Record<string, string> };
    try {
      manifest = await fetchManifest(channel);
    } catch (err) {
      if (err instanceof PausedError || err instanceof StopRun) throw err;
      if (err instanceof ManifestError) {
        throw new StopRun({ state: "error", detail: err.code });
      }
      throw new StopRun({
        state: installed === null ? "error" : "offline",
        detail: "network",
      });
    }

    // Pendientes: un objeto por `sha1`, con la primera ruta que lo usa para informar.
    const paths = new Map<string, string>();
    for (const [path, sha] of Object.entries(manifest.files)) {
      if (!SHA1_RE.test(sha)) continue;
      if (!paths.has(sha)) paths.set(sha, path);
    }
    const missing: string[] = [];
    for (const sha of paths.keys()) {
      throwIfPaused();
      if (!(await store.has(sha))) missing.push(sha);
    }

    const sizes =
      missing.length > 0
        ? await fetchSizes(channel.version, missing)
        : new Map<string, number>();
    const credited = new Map<string, number>();
    let doneBytes = 0;
    let totalBytes = 0;
    let remaining = 0;
    for (const sha of missing) {
      const size = sizes.get(sha) ?? 0;
      const had = Math.min(await partSize(sha), size > 0 ? size : Infinity);
      credited.set(sha, had);
      doneBytes += had;
      totalBytes += size;
      remaining += Math.max(0, size - had);
    }

    if (missing.length > 0) {
      await mkdir(store.dir, { recursive: true });
      const need =
        Math.ceil(remaining * (1 + SPACE_MARGIN_RATIO)) + SPACE_MARGIN_BYTES;
      if ((await freeBytes(store.dir)) < need) {
        set({ progress: { ...ZERO, totalFiles: missing.length, totalBytes } });
        throw new StopRun({ state: "noSpace" });
      }
    }

    await writeManifest(channel.version, manifest.text);
    set({
      state: "downloading",
      progress: {
        doneFiles: 0,
        totalFiles: missing.length,
        doneBytes,
        totalBytes,
        currentPath: null,
      },
    });

    const plan: Plan = { paths, sizes, credited };
    const queue = [...missing];
    const failures: { path: string; code: string }[] = [];
    const worker = async (): Promise<void> => {
      while (queue.length > 0) {
        throwIfPaused();
        const sha = queue.shift() as string;
        setProgress({ currentPath: paths.get(sha) ?? null });
        try {
          await downloadObject(sha, plan);
        } catch (err) {
          if (err instanceof PausedError) throw err;
          failures.push({
            path: paths.get(sha) ?? sha,
            code: err instanceof Error ? err.message : "download",
          });
        }
      }
    };
    const results = await Promise.allSettled(
      Array.from({ length: Math.min(concurrency, missing.length) }, worker),
    );
    for (const r of results) {
      if (r.status === "rejected") throw r.reason;
    }
    const first = failures[0];
    if (first !== undefined) {
      throw new StopRun({
        state: "error",
        errorPath: first.path,
        detail: "download",
      });
    }

    set({ state: "verifying" });
    if (installed === null) {
      await store.commit(channel.version);
      await store.gc().catch(() => undefined);
      throw new StopRun({
        state: "ready",
        installedVersion: channel.version,
        pendingApply: false,
      });
    }
    await writePending(channel.version);
    throw new StopRun({ state: "ready", pendingApply: true });
  }

  async function runAll(): Promise<void> {
    try {
      await execute();
    } catch (err) {
      if (err instanceof PausedError) {
        set({ state: "paused" });
      } else if (err instanceof StopRun) {
        set(err.status);
      } else {
        console.error(
          "assets: unexpected failure",
          err instanceof Error ? err.name : typeof err,
        );
        set({ state: "error", detail: "unexpected" });
      }
    }
  }

  function start(): Promise<void> {
    if (run !== null) {
      // Reanudar mientras la ejecución pausada termina de parar: se encadena otra.
      if (paused) return run.then(() => start());
      return run;
    }
    paused = false;
    abort = new AbortController();
    const current = runAll().finally(() => {
      if (run === current) run = null;
      abort = null;
    });
    run = current;
    return current;
  }

  return {
    async status() {
      if (run === null && status.state === "idle") {
        const cur = await store.current();
        status = {
          ...status,
          installedVersion: cur?.version ?? null,
          pendingApply: (await readPendingVersion()) !== null,
        };
      }
      return snapshot();
    },
    onProgress(cb) {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
    start,
    pause() {
      if (run === null || paused) return;
      paused = true;
      abort?.abort();
    },
    retry() {
      void start();
    },
    async apply() {
      return applyPending();
    },
    async applyPendingAtBoot() {
      return applyPending();
    },
  };
}
