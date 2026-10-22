import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";
import type { FsLike } from "../../src/main/fsLike";
import { nodeFs } from "../../src/main/fsLike";
import {
  createSecrets,
  type SafeStorageLike,
  SecretsError,
} from "../../src/main/secrets";
import { MAX_SECRET_LENGTH } from "../../src/shared/ipc";

const dirs: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "dc-secrets-"));
  dirs.push(dir);
  return dir;
}

afterEach(async () => {
  for (const dir of dirs.splice(0)) {
    await rm(dir, { recursive: true, force: true });
  }
});

/** `safeStorage` falso: XOR con 0x5a, reversible y sin texto claro en el resultado. */
function fakeSafeStorage(available = true): SafeStorageLike & {
  broken: boolean;
} {
  const xor = (b: Buffer): Buffer => Buffer.from(b.map((x) => x ^ 0x5a));
  return {
    broken: false,
    isEncryptionAvailable: () => available,
    encryptString: (plain) => xor(Buffer.from(plain, "utf8")),
    decryptString(encrypted) {
      if (this.broken) throw new Error("decrypt failed");
      return xor(encrypted).toString("utf8");
    },
  };
}

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (err) {
    expect(err).toBeInstanceOf(SecretsError);
    return (err as SecretsError).code;
  }
  throw new Error("expected rejection");
}

describe("secrets", () => {
  it("secrets round-trip through a fake safeStorage", async () => {
    const dir = await tempDir();
    const safeStorage = fakeSafeStorage();
    const secrets = createSecrets({ dir, fs: nodeFs, safeStorage });
    expect(await secrets.get("dctest1")).toBeUndefined();
    await secrets.set("dctest1", "p@ss ñandú");
    await secrets.set("perfil-2", "otra");
    expect(await secrets.get("dctest1")).toBe("p@ss ñandú");
    // Otra instancia (reinicio) lo lee igual.
    const reloaded = createSecrets({ dir, fs: nodeFs, safeStorage });
    expect(await reloaded.get("dctest1")).toBe("p@ss ñandú");
    expect(await reloaded.get("perfil-2")).toBe("otra");
    // delete es idempotente.
    await reloaded.delete("dctest1");
    await reloaded.delete("dctest1");
    await reloaded.delete("nunca-existio");
    expect(await reloaded.get("dctest1")).toBeUndefined();
    expect(await reloaded.get("perfil-2")).toBe("otra");
  });

  it("secrets: refuses when encryption unavailable", async () => {
    const dir = await tempDir();
    const secrets = createSecrets({
      dir,
      fs: nodeFs,
      safeStorage: fakeSafeStorage(false),
    });
    expect(await code(secrets.set("dctest1", "x"))).toBe("unavailable");
    expect(await secrets.get("dctest1")).toBeUndefined();
  });

  it("secrets reject bad keys, long secrets and non-strings", async () => {
    const dir = await tempDir();
    const secrets = createSecrets({
      dir,
      fs: nodeFs,
      safeStorage: fakeSafeStorage(),
    });
    for (const bad of ["", "UPPER", "-lead", "a b", "x".repeat(65), 5]) {
      expect(await code(secrets.set(bad, "x"))).toBe("invalidKey");
      expect(await code(secrets.get(bad))).toBe("invalidKey");
      expect(await code(secrets.delete(bad))).toBe("invalidKey");
    }
    expect(
      await code(secrets.set("ok", "x".repeat(MAX_SECRET_LENGTH + 1))),
    ).toBe("tooLong");
    await secrets.set("ok", "x".repeat(MAX_SECRET_LENGTH));
    expect(await code(secrets.set("ok", 5))).toBe("invalid");
  });

  it("secrets file never contains the plain secret", async () => {
    const dir = await tempDir();
    const secrets = createSecrets({
      dir,
      fs: nodeFs,
      safeStorage: fakeSafeStorage(),
    });
    await secrets.set("dctest1", "contraseña-muy-secreta");
    const text = await readFile(join(dir, "secrets.json"), "utf8");
    expect(text).not.toContain("contraseña-muy-secreta");
    expect(text).not.toContain(
      Buffer.from("contraseña-muy-secreta").toString("base64"),
    );
    expect(JSON.parse(text)).toHaveProperty("dctest1");
    if (process.platform !== "win32") {
      expect((await stat(join(dir, "secrets.json"))).mode & 0o777).toBe(0o600);
    }
  });

  it("secrets get returns undefined when decryption fails", async () => {
    const dir = await tempDir();
    const safeStorage = fakeSafeStorage();
    const secrets = createSecrets({ dir, fs: nodeFs, safeStorage });
    await secrets.set("dctest1", "abc");
    safeStorage.broken = true;
    expect(await secrets.get("dctest1")).toBeUndefined();
  });

  it("secrets: atomic write keeps old file on failure", async () => {
    const dir = await tempDir();
    const safeStorage = fakeSafeStorage();
    const first = createSecrets({ dir, fs: nodeFs, safeStorage });
    await first.set("dctest1", "vieja");
    const before = await readFile(join(dir, "secrets.json"), "utf8");
    // El rename final falla: el fichero antiguo queda intacto y no se pierde el secreto.
    const failingFs: FsLike = {
      ...nodeFs,
      rename: () => Promise.reject(new Error("disk full")),
    };
    const second = createSecrets({ dir, fs: failingFs, safeStorage });
    expect(await code(second.set("dctest1", "nueva"))).toBe("unavailable");
    expect(await readFile(join(dir, "secrets.json"), "utf8")).toBe(before);
    expect(
      await createSecrets({ dir, fs: nodeFs, safeStorage }).get("dctest1"),
    ).toBe("vieja");
  });
});
