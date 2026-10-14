import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { backupPath, flashConfig } from "../src/flashconfig";

// Copia del config.json real de ../Demonis/03-retro (sprint 01, Contexto minimo).
const CONFIG =
  '{ "server.name": "Demonis", "login.host": "127.0.0.1", "login.port": 1135,\n' +
  '  "server.host": "127.0.0.1", "server.ports": [15555],\n' +
  '  "lang.url": "http://localhost:4545/dofus/", "lang.code": "es", "lang.isLocal": true }\n';

function setup(): { dir: string; file: string } {
  const dir = mkdtempSync(join(tmpdir(), "flash-config-"));
  const file = join(dir, "config.json");
  writeFileSync(file, CONFIG, "utf8");
  return { dir, file };
}

describe("flash-config", () => {
  it("flash-config edits only login.port and server.ports", () => {
    const { file } = setup();
    const res = flashConfig({
      file,
      mode: "enable",
      loginListenPort: 11135,
      gameListenPort: 25555,
      apply: true,
    });
    expect(res.ok).toBe(true);
    const edited = readFileSync(file, "utf8");
    expect(edited).toBe(
      CONFIG.replace('"login.port": 1135', '"login.port": 11135').replace(
        '"server.ports": [15555]',
        '"server.ports": [25555]',
      ),
    );
    const json = JSON.parse(edited) as Record<string, unknown>;
    const original = JSON.parse(CONFIG) as Record<string, unknown>;
    for (const k of Object.keys(original)) {
      if (k !== "login.port" && k !== "server.ports") {
        expect(json[k]).toEqual(original[k]);
      }
    }
    expect(existsSync(backupPath(file))).toBe(true);
    expect(readFileSync(backupPath(file), "utf8")).toBe(CONFIG);
  });

  it("flash-config simulation does not write", () => {
    const { file } = setup();
    const res = flashConfig({ file, mode: "enable", apply: false });
    expect(res.ok).toBe(true);
    expect(readFileSync(file, "utf8")).toBe(CONFIG);
    expect(existsSync(backupPath(file))).toBe(false);
  });

  it("flash-config --disable restores the backup byte-exact", () => {
    const { file } = setup();
    flashConfig({ file, mode: "enable", apply: true });
    expect(readFileSync(file, "utf8")).not.toBe(CONFIG);
    const res = flashConfig({ file, mode: "disable", apply: true });
    expect(res.ok).toBe(true);
    expect(readFileSync(file, "utf8")).toBe(CONFIG);
    expect(existsSync(backupPath(file))).toBe(false);
  });

  it("flash-config --disable without backup reports nothing to do", () => {
    const { file } = setup();
    const res = flashConfig({ file, mode: "disable", apply: true });
    expect(res.ok).toBe(false);
    expect(readFileSync(file, "utf8")).toBe(CONFIG);
  });
});
