/**
 * Política de actualización de la app por plataforma (sprint 31, T5). Función pura con la tabla
 * de «Actualización de la app» del sprint; `readPolicyInputs` reúne las entradas del sistema
 * (fichero `resources/package-type`, `dc-release.json`, `APPIMAGE` y permisos de escritura).
 */

import { access, constants, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import type { UpdateMode } from "../../shared/ipc";

/** Tipo de paquete que escribe `release-build` en `dc-release.json`. */
export type PackageType = "nsis" | "mac" | "appimage" | "deb";

export interface UpdatePolicyInput {
  platform: NodeJS.Platform;
  /** `resources/package-type` o `dc-release.json.packageType`; `undefined` si no hay ninguno. */
  packageType: string | undefined;
  /** `dc-release.json.signed`. */
  signed: boolean;
  /** `process.env.APPIMAGE`. */
  appImagePath: string | undefined;
  /** El fichero de la AppImage y su carpeta admiten escritura. */
  appImageWritable: boolean;
  isPackaged: boolean;
}

export function updatePolicy(input: UpdatePolicyInput): UpdateMode {
  if (!input.isPackaged) return "disabled";
  switch (input.platform) {
    case "win32":
      return "auto";
    case "darwin":
      return input.signed ? "auto" : "notify";
    case "linux":
      if (input.packageType === "deb") return "notify";
      if (input.appImagePath === undefined || input.appImagePath === "") {
        return "notify";
      }
      return input.appImageWritable ? "auto" : "notify";
    default:
      return "disabled";
  }
}

export interface ReleaseInfo {
  baseUrl: string | null;
  signed: boolean;
  packageType: string | undefined;
}

async function readText(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf8");
  } catch {
    return null;
  }
}

async function writable(path: string): Promise<boolean> {
  try {
    await access(path, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/** Lee `resources/dc-release.json` y `resources/package-type`; tolera que falten o estén mal. */
export async function readReleaseInfo(
  resourcesPath: string,
): Promise<ReleaseInfo> {
  const info: ReleaseInfo = {
    baseUrl: null,
    signed: false,
    packageType: undefined,
  };
  const json = await readText(join(resourcesPath, "dc-release.json"));
  if (json !== null) {
    try {
      const parsed = JSON.parse(json) as Record<string, unknown>;
      if (typeof parsed.baseUrl === "string") info.baseUrl = parsed.baseUrl;
      info.signed = parsed.signed === true;
      if (typeof parsed.packageType === "string") {
        info.packageType = parsed.packageType;
      }
    } catch {
      // Un dc-release.json ilegible equivale a no tenerlo.
    }
  }
  const marker = await readText(join(resourcesPath, "package-type"));
  if (marker !== null && marker.trim() !== "") info.packageType = marker.trim();
  return info;
}

/** Reúne las entradas de `updatePolicy` del sistema real. */
export async function readPolicyInputs(opts: {
  platform: NodeJS.Platform;
  resourcesPath: string;
  isPackaged: boolean;
  env: { APPIMAGE?: string | undefined };
}): Promise<{ input: UpdatePolicyInput; release: ReleaseInfo }> {
  const release = await readReleaseInfo(opts.resourcesPath);
  const appImagePath = opts.env.APPIMAGE;
  let appImageWritable = false;
  if (opts.platform === "linux" && appImagePath) {
    appImageWritable =
      (await writable(appImagePath)) && (await writable(dirname(appImagePath)));
  }
  return {
    release,
    input: {
      platform: opts.platform,
      packageType: release.packageType,
      signed: release.signed,
      appImagePath,
      appImageWritable,
      isPackaged: opts.isPackaged,
    },
  };
}
