import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { migrateLegacyUserData } from "../../src/main/userDataMigration";

let root: string;
let from: string;
let to: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "dc-migrate-"));
  from = join(root, "@dc", "desktop");
  to = join(root, "Demonis");
  await mkdir(from, { recursive: true });
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const STORE = JSON.stringify({
  settings: { lang: "fr" },
  "heroes.roster": [{ id: "h1" }],
  "ui.layout": { chat: { x: 1 } },
});
const SECRETS = JSON.stringify({ dctest1: "c2VjcmV0" });

describe("userData migration", () => {
  it("copies store and secrets from @dc/desktop once and keeps the source", async () => {
    await writeFile(join(from, "store.json"), STORE);
    await writeFile(join(from, "secrets.json"), SECRETS, { mode: 0o644 });
    expect(migrateLegacyUserData({ from, to })).toEqual({
      result: "copied",
      files: ["store.json", "secrets.json"],
    });
    expect(await readFile(join(to, "store.json"), "utf8")).toBe(STORE);
    expect(await readFile(join(to, "secrets.json"), "utf8")).toBe(SECRETS);
    if (process.platform !== "win32") {
      expect((await stat(join(to, "secrets.json"))).mode & 0o777).toBe(0o600);
    }
    // El origen sigue intacto.
    expect(await readFile(join(from, "store.json"), "utf8")).toBe(STORE);
    expect(await readFile(join(from, "secrets.json"), "utf8")).toBe(SECRETS);
    // Una segunda vez no hace nada.
    await writeFile(join(from, "store.json"), "{}");
    expect(migrateLegacyUserData({ from, to }).result).toBe("skipped");
    expect(await readFile(join(to, "store.json"), "utf8")).toBe(STORE);
  });

  it("never overwrites an existing destination", async () => {
    await writeFile(join(from, "store.json"), STORE);
    await writeFile(join(from, "secrets.json"), SECRETS);
    await mkdir(to, { recursive: true });
    await writeFile(join(to, "secrets.json"), "{}");
    expect(migrateLegacyUserData({ from, to }).result).toBe("skipped");
    await expect(stat(join(to, "store.json"))).rejects.toThrow();
    expect(await readFile(join(to, "secrets.json"), "utf8")).toBe("{}");
  });

  it("skips without legacy data", () => {
    expect(migrateLegacyUserData({ from: join(root, "nada"), to })).toEqual({
      result: "skipped",
      files: [],
    });
    expect(migrateLegacyUserData({ from: to, to }).result).toBe("skipped");
  });

  it("reports failure without throwing", () => {
    const result = migrateLegacyUserData({
      from,
      to,
      fs: {
        exists: (p) => p.startsWith(from),
        ensureDir: () => undefined,
        copyExclusive: () => {
          throw Object.assign(new Error("EACCES"), { code: "EACCES" });
        },
        chmod: () => undefined,
      },
    });
    expect(result).toEqual({ result: "failed", files: [] });
  });
});
