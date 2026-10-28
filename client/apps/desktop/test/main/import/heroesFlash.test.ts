import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { nodeFs } from "../../../src/main/fsLike";
import {
  createHeroesFlashImporter,
  ImportError,
  MAX_IMPORT_FILE_BYTES,
} from "../../../src/main/import/heroesFlash";
import { createStore } from "../../../src/main/store";

const dirs: string[] = [];
async function temp(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "dc-import-"));
  dirs.push(dir);
  return dir;
}
afterEach(async () => {
  for (const d of dirs.splice(0)) await rm(d, { recursive: true, force: true });
});

const member = (profileKey: string, character: string) => ({
  profileKey,
  character,
  label: "H",
});
const team = (names: string[]) => ({
  version: 1,
  schemaRevision: 2,
  slots: [{ profileKey: "primary-1", label: "P" }],
  compositions: names.map((name) => ({
    name,
    members: [member("primary-1", "10"), member("secondary-2", "20")],
  })),
});

async function setup(pick: "dir" | null = "dir") {
  const source = await temp();
  const userData = await temp();
  const store = createStore({ dir: userData, fs: nodeFs });
  const importer = createHeroesFlashImporter({
    store,
    fs: {
      size: async (p) => {
        const t = await nodeFs.readText(p);
        return t === null ? null : Buffer.byteLength(t);
      },
      readText: (p) => nodeFs.readText(p),
    },
    pickFolder: async () => (pick === null ? null : source),
  });
  return { source, store, importer };
}

describe("main heroes flash importer", () => {
  it("does not write until apply", async () => {
    const { source, store, importer } = await setup();
    await writeFile(
      join(source, "saved-team.json"),
      JSON.stringify(team(["A"])),
    );
    const preview = await importer.preview();
    expect(preview.hasExisting).toBe(false);
    expect(preview.report[0]?.imported).toBe(1);
    expect(await store.get("heroes.roster")).toBeUndefined();
    const applied = await importer.apply("replace");
    expect(applied.settingsChanged).toBe(false);
    expect(
      (await store.get("heroes.roster")) as { compositions: unknown[] },
    ).toMatchObject({ compositions: [{ name: "A" }] });
    await expect(importer.apply("replace")).rejects.toMatchObject({
      code: "noPending",
    });
  });

  it("merge keeps existing and replace overwrites", async () => {
    const { source, store, importer } = await setup();
    await store.set("heroes.roster", team(["A", "B"]));
    await writeFile(
      join(source, "saved-team.json"),
      JSON.stringify(team(["B", "C"])),
    );
    expect((await importer.preview()).hasExisting).toBe(true);
    await importer.apply("merge");
    const merged = (await store.get("heroes.roster")) as {
      compositions: Array<{ name: string }>;
    };
    expect(merged.compositions.map((c) => c.name)).toEqual(["A", "B", "C"]);
    await importer.preview();
    await importer.apply("replace");
    const replaced = (await store.get("heroes.roster")) as {
      compositions: Array<{ name: string }>;
    };
    expect(replaced.compositions.map((c) => c.name)).toEqual(["B", "C"]);
  });

  it("merges settings without losing other keys", async () => {
    const { source, store, importer } = await setup();
    await store.set("settings", {
      version: 1,
      heroes: { enabled: true },
      rememberedAccount: "x",
      combat: { hideFightResult: false },
    });
    await writeFile(
      join(source, "shared-preferences.json"),
      JSON.stringify({
        version: 1,
        options: { DemonisHideFightResult: true, FightAnimations: false },
        shortcuts: {},
      }),
    );
    await importer.preview();
    const applied = await importer.apply("merge");
    expect(applied.settingsChanged).toBe(true);
    expect(await store.get("settings")).toEqual({
      version: 1,
      heroes: { enabled: true },
      rememberedAccount: "x",
      combat: { hideFightResult: false, fightAnimations: false },
    });
  });

  it("rejects cancelled, empty and oversized sources", async () => {
    const cancelled = await setup(null);
    await expect(cancelled.importer.preview()).rejects.toMatchObject({
      code: "cancelled",
    });
    const empty = await setup();
    await expect(empty.importer.preview()).rejects.toBeInstanceOf(ImportError);
    const big = await setup();
    await writeFile(
      join(big.source, "saved-team.json"),
      JSON.stringify({ pad: "x".repeat(MAX_IMPORT_FILE_BYTES) }),
    );
    await writeFile(join(big.source, "heroes-controls.json"), "{no json");
    const preview = await big.importer.preview();
    expect(preview.report.map((r) => r.skipped[0]?.reason)).toEqual(
      expect.arrayContaining([
        "el fichero supera 1 MB",
        "no es un JSON legible",
      ]),
    );
  });
});
