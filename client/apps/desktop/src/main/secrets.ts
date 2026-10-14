/**
 * `secrets` de C2: una entrada por perfil en `userData/secrets.json` (`{ perfil: base64 }`,
 * permisos 0o600, escritura atómica), cifradas con `safeStorage` de Electron. Nunca se
 * registra un secreto ni su longitud.
 */

import {
  isProfileKey,
  MAX_SECRET_LENGTH,
  type SecretsErrorCode,
} from "../shared/ipc";
import type { FsLike } from "./fsLike";
import { createJsonFile, type JsonObject } from "./jsonFile";

/** Superficie de `electron.safeStorage` que usamos. */
export interface SafeStorageLike {
  isEncryptionAvailable(): boolean;
  encryptString(plain: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

/** Rechazo de `secrets`; `message === code`. */
export class SecretsError extends Error {
  readonly code: SecretsErrorCode;
  constructor(code: SecretsErrorCode) {
    super(code);
    this.name = "SecretsError";
    this.code = code;
  }
}

export interface Secrets {
  get(profileKey: unknown): Promise<string | undefined>;
  set(profileKey: unknown, secret: unknown): Promise<void>;
  /** Idempotente. */
  delete(profileKey: unknown): Promise<void>;
}

export const SECRETS_FILE = "secrets.json";
const FILE_MODE = 0o600;

export function createSecrets(opts: {
  dir: string;
  fs: FsLike;
  safeStorage: SafeStorageLike;
}): Secrets {
  const { safeStorage } = opts;
  const file = createJsonFile({
    dir: opts.dir,
    name: SECRETS_FILE,
    fs: opts.fs,
    mode: FILE_MODE,
  });
  let current: JsonObject | null = null;
  let tail: Promise<unknown> = Promise.resolve();

  async function snapshot(): Promise<{ data: JsonObject; corrupt: boolean }> {
    const loaded = await file.load();
    current ??= loaded.data;
    return { data: current, corrupt: loaded.corrupt };
  }

  /** Aplica `change` al contenido y lo escribe; serializado con las demás escrituras. */
  function mutate(
    change: (data: JsonObject) => JsonObject | null,
  ): Promise<void> {
    const run = tail
      .catch(() => {})
      .then(async () => {
        const { data, corrupt } = await snapshot();
        if (corrupt) throw new SecretsError("unavailable");
        const next = change(data);
        if (next === null) return; // nada que escribir
        try {
          await file.write(next);
        } catch (err) {
          console.error(
            "secrets: write failed",
            err instanceof Error ? err.name : typeof err,
          );
          throw new SecretsError("unavailable");
        }
        current = next;
      });
    tail = run;
    return run;
  }

  return {
    async get(profileKey) {
      if (!isProfileKey(profileKey)) throw new SecretsError("invalidKey");
      await tail.catch(() => {});
      const { data, corrupt } = await snapshot();
      if (corrupt) return undefined;
      const stored = data[profileKey];
      if (typeof stored !== "string") return undefined;
      try {
        return safeStorage.decryptString(Buffer.from(stored, "base64"));
      } catch (err) {
        console.error(
          "secrets: decrypt failed",
          err instanceof Error ? err.name : typeof err,
        );
        return undefined;
      }
    },
    set(profileKey, secret) {
      if (!isProfileKey(profileKey)) {
        return Promise.reject(new SecretsError("invalidKey"));
      }
      if (typeof secret !== "string") {
        return Promise.reject(new SecretsError("invalid"));
      }
      if (secret.length > MAX_SECRET_LENGTH) {
        return Promise.reject(new SecretsError("tooLong"));
      }
      if (!safeStorage.isEncryptionAvailable()) {
        return Promise.reject(new SecretsError("unavailable"));
      }
      let encoded: string;
      try {
        encoded = safeStorage.encryptString(secret).toString("base64");
      } catch {
        return Promise.reject(new SecretsError("unavailable"));
      }
      return mutate((data) => ({ ...data, [profileKey]: encoded }));
    },
    delete(profileKey) {
      if (!isProfileKey(profileKey)) {
        return Promise.reject(new SecretsError("invalidKey"));
      }
      return mutate((data) => {
        if (!(profileKey in data)) return null;
        const { [profileKey]: _removed, ...rest } = data;
        return rest;
      });
    },
  };
}
