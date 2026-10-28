/**
 * Canal de assets (sprint 31, T3): `<base>/assets/channels/<canal>.json`, lo que publica
 * `tools/release`. Se valida todo lo que llega de la red antes de usarlo.
 */

/**
 * Versión del pipeline que esta app sabe leer. Solo importa el mayor: un canal con otro mayor
 * es `incompatible` (reglas de la descarga diferencial, regla 1).
 */
export const REQUIRED_PIPELINE = "0.1.0";

export interface AssetChannel {
  /** `version` del manifiesto (12 hex). */
  version: string;
  /** `sha1` de los bytes de `manifests/<version>.json`. */
  manifestSha1: string;
  totalBytes: number;
  fileCount: number;
  minApp: string;
  pipelineVersion: string;
}

export class ChannelError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ChannelError";
  }
}

const SEMVER = /^(\d{1,9})\.(\d{1,9})\.(\d{1,9})(?:-([0-9A-Za-z.-]{1,32}))?$/;
export const MANIFEST_VERSION_RE = /^[0-9a-f]{12}$/;
export const SHA1_RE = /^[0-9a-f]{40}$/;
/** Nombre de canal permitido en la URL (sin barras ni puntos dobles). */
export const CHANNEL_NAME_RE = /^[a-z0-9][a-z0-9-]{0,31}$/;

function nonNegInt(x: unknown): x is number {
  return typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
}

export function parseChannel(text: string): AssetChannel {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ChannelError("el canal no es JSON");
  }
  const c = raw as Partial<Record<keyof AssetChannel, unknown>> | null;
  if (c === null || typeof c !== "object") {
    throw new ChannelError("el canal no es un objeto");
  }
  const { version, manifestSha1, totalBytes, fileCount, minApp } = c;
  const { pipelineVersion } = c;
  if (typeof version !== "string" || !MANIFEST_VERSION_RE.test(version)) {
    throw new ChannelError("version no válida");
  }
  if (typeof manifestSha1 !== "string" || !SHA1_RE.test(manifestSha1)) {
    throw new ChannelError("manifestSha1 no válido");
  }
  if (!nonNegInt(totalBytes) || !nonNegInt(fileCount)) {
    throw new ChannelError("totalBytes o fileCount no válidos");
  }
  if (typeof minApp !== "string" || !SEMVER.test(minApp)) {
    throw new ChannelError("minApp no válido");
  }
  if (typeof pipelineVersion !== "string" || !SEMVER.test(pipelineVersion)) {
    throw new ChannelError("pipelineVersion no válido");
  }
  return {
    version,
    manifestSha1,
    totalBytes,
    fileCount,
    minApp,
    pipelineVersion,
  };
}

/** Negativo si `a` < `b` (`x.y.z[-pre]`; sin prerrelease gana a con prerrelease). */
export function compareSemver(a: string, b: string): number {
  const pa = SEMVER.exec(a);
  const pb = SEMVER.exec(b);
  if (pa === null || pb === null) return Number.NaN;
  for (let i = 1; i <= 3; i++) {
    const d = Number(pa[i]) - Number(pb[i]);
    if (d !== 0) return d;
  }
  const preA = pa[4];
  const preB = pb[4];
  if (preA === preB) return 0;
  if (preA === undefined) return 1;
  if (preB === undefined) return -1;
  return preA < preB ? -1 : 1;
}

export type ChannelVerdict = "ok" | "appTooOld" | "incompatible";

/** Reglas 1 de la descarga: primero `minApp`, después el mayor del pipeline. */
export function checkChannel(
  channel: AssetChannel,
  appVersion: string,
): ChannelVerdict {
  if (compareSemver(channel.minApp, appVersion) > 0) return "appTooOld";
  const major = (v: string): number => Number((SEMVER.exec(v) ?? [])[1]);
  if (major(channel.pipelineVersion) !== major(REQUIRED_PIPELINE)) {
    return "incompatible";
  }
  return "ok";
}
