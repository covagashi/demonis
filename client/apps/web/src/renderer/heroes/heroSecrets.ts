/**
 * Credenciales de los héroes en el renderer (sprint 19, integración del panel; «Credenciales» del
 * sprint). Une `window.dc.secrets` (C2, `safeStorage`) con un mapa en memoria:
 *
 * - Con «Recordar la contraseña» marcado, el secreto se cifra con `secrets.set`. Si responde
 *   `unavailable` (sin `safeStorage`), se usa solo en memoria y el diálogo lo dice desde entonces.
 * - Sin «Recordar», la contraseña escrita se guarda solo en memoria y **para una conexión**: el
 *   lanzador la consume al leerla (`source.get`). Nunca va a `window.dc.store` ni a registros.
 * - Las entradas fijas (`setFixed`) son las del gancho de pruebas `window.__dcHeroes`.
 *
 * El gestor nunca ve esto (I1): el lanzador lee el secreto con `source.get(profileKey)`.
 */

import type { HeroSecret, HeroSecretsSource } from "@dc/game-core";

/** Lo que se usa de `window.dc.secrets`. */
export interface SecretsBridge {
  get(profileKey: string): Promise<string | undefined>;
  set(profileKey: string, secret: string): Promise<void>;
  delete(profileKey: string): Promise<void>;
}

export interface SaveSecretInput {
  readonly profileKey: string;
  readonly account: string;
  /** `null`: sin contraseña nueva (al editar, se conserva la guardada). */
  readonly password: string | null;
  readonly remember: boolean;
}

export interface SaveSecretResult {
  /** Quedó cifrada en disco. */
  readonly remembered: boolean;
  /** `secrets.set` respondió `unavailable`: este equipo no permite recordar contraseñas. */
  readonly unavailable: boolean;
}

export interface HeroSecrets {
  /** Para el lanzador: memoria (las de una conexión se consumen) y después `window.dc.secrets`. */
  readonly source: HeroSecretsSource;
  /** Cuenta guardada del perfil (sin la contraseña) y si está cifrada en disco. */
  stored(
    profileKey: string,
  ): Promise<{ account: string | null; remembered: boolean }>;
  save(input: SaveSecretInput): Promise<SaveSecretResult>;
  /** Olvida el perfil (memoria y disco); `remove` de una fila. */
  forget(profileKey: string): Promise<void>;
  /** Secreto fijo en memoria (gancho de pruebas); no se consume. */
  setFixed(profileKey: string, secret: string): void;
}

function parse(raw: string | undefined): HeroSecret | null {
  if (raw === undefined) return null;
  try {
    const value = JSON.parse(raw) as Partial<HeroSecret>;
    if (
      value.v === 1 &&
      typeof value.account === "string" &&
      typeof value.password === "string"
    ) {
      return { v: 1, account: value.account, password: value.password };
    }
  } catch {
    // Secreto ilegible: como si no hubiera.
  }
  return null;
}

const encode = (account: string, password: string): string =>
  JSON.stringify({ v: 1, account, password } satisfies HeroSecret);

export function createHeroSecrets(
  bridge: SecretsBridge | undefined,
): HeroSecrets {
  const fixed = new Map<string, string>();
  const once = new Map<string, string>();

  const readDisk = async (profileKey: string): Promise<string | undefined> => {
    try {
      return await bridge?.get(profileKey);
    } catch {
      return undefined;
    }
  };
  const dropDisk = async (profileKey: string): Promise<void> => {
    try {
      await bridge?.delete(profileKey);
    } catch {
      // Nada guardado o almacén no disponible.
    }
  };

  return {
    source: {
      async get(profileKey) {
        const pinned = fixed.get(profileKey);
        if (pinned !== undefined) return pinned;
        const single = once.get(profileKey);
        if (single !== undefined) {
          once.delete(profileKey);
          return single;
        }
        return readDisk(profileKey);
      },
    },
    async stored(profileKey) {
      const disk = parse(await readDisk(profileKey));
      if (disk !== null) return { account: disk.account, remembered: true };
      const mem = parse(once.get(profileKey) ?? fixed.get(profileKey));
      return { account: mem?.account ?? null, remembered: false };
    },
    async save({ profileKey, account, password, remember }) {
      if (password === null) {
        // Sin contraseña nueva: se conserva la guardada (con la cuenta al día) salvo que se pida
        // no recordarla.
        if (!remember) {
          await dropDisk(profileKey);
          const mem = parse(once.get(profileKey));
          if (mem !== null) once.set(profileKey, encode(account, mem.password));
          return { remembered: false, unavailable: false };
        }
        const disk = parse(await readDisk(profileKey));
        if (disk === null || disk.account === account) {
          return { remembered: disk !== null, unavailable: false };
        }
        password = disk.password;
      }
      const secret = encode(account, password);
      if (!remember) {
        once.set(profileKey, secret);
        await dropDisk(profileKey);
        return { remembered: false, unavailable: false };
      }
      try {
        if (bridge === undefined) throw new Error("unavailable");
        await bridge.set(profileKey, secret);
        once.delete(profileKey);
        return { remembered: true, unavailable: false };
      } catch (err) {
        // Sin cifrado (u otro fallo): solo para la próxima conexión, en memoria.
        once.set(profileKey, secret);
        const code = err instanceof Error ? err.message : "";
        return { remembered: false, unavailable: code === "unavailable" };
      }
    },
    async forget(profileKey) {
      once.delete(profileKey);
      fixed.delete(profileKey);
      await dropDisk(profileKey);
    },
    setFixed(profileKey, secret) {
      fixed.set(profileKey, secret);
    },
  };
}
