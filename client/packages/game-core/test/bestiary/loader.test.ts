import { describe, expect, it } from "vitest";

import {
  achievementIconFiles,
  createBestiaryLoader,
} from "../../src/bestiary/loader";

describe("createBestiaryLoader", () => {
  it("createBestiaryLoader: loads the index once and evicts least recently used monsters", async () => {
    const calls: string[] = [];
    const loadJson = async (path: string) => {
      calls.push(path);
      if (path === "bestiary/index.json") {
        return { schema: 1, generated: "x", count: 0, monsters: [] };
      }
      return { id: Number(/(\d+)\.json$/.exec(path)?.[1]) };
    };
    const loader = createBestiaryLoader(loadJson, 64);
    await loader.loadBestiaryIndex();
    await loader.loadBestiaryIndex();
    expect(calls).toEqual(["bestiary/index.json"]);

    for (let id = 1; id <= 64; id++) await loader.loadMonster(id);
    await loader.loadMonster(1); // 1 pasa a ser la más reciente
    await loader.loadMonster(65); // expulsa la 2
    const before = calls.length;
    await loader.loadMonster(1);
    expect(calls.length).toBe(before); // sigue en caché
    await loader.loadMonster(2);
    expect(calls.length).toBe(before + 1); // se volvió a pedir
    expect(calls.at(-1)).toBe("bestiary/monsters/2.json");
  });

  it("createBestiaryLoader: a failed request is not cached", async () => {
    let fail = true;
    const loader = createBestiaryLoader(async () => {
      if (fail) throw new Error("red");
      return { id: 7 };
    });
    await expect(loader.loadMonster(7)).rejects.toThrow("red");
    fail = false;
    await expect(loader.loadMonster(7)).resolves.toEqual({ id: 7 });
  });
});

describe("achievementIconFiles", () => {
  it("achievementIconFiles: keeps achievements paths relative to demonis", () => {
    const files = achievementIconFiles({
      files: {
        "demonis/achievements/12.webp": "a",
        "demonis/bestiary/index.json": "b",
        "items/1.webp": "c",
      },
    });
    expect([...files]).toEqual(["achievements/12.webp"]);
  });
});
