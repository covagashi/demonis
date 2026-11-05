import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  DEFAULT_HEROES_CONTROLS,
  DEFAULT_HEROES_PREFERENCES,
  deleteComposition,
  EMPTY_HEROES_ROSTER,
  HERO_SESSION_IDS,
  type HeroesRoster,
  type HeroesSnapshot,
  type HeroesStoreBackend,
  type HeroesStoreKey,
  heroesStore,
  parseControls,
  parsePreferences,
  parseRoster,
  putComposition,
  rosterWithSessions,
} from "../../src/heroes";

const member = (profileKey: string, character = "1", label = "Heroe") => ({
  profileKey,
  character,
  label,
});
const PRIMARY = member("primary-1", "10", "Principal");
const SECOND = member("secondary-2", "20", "Segundo");

const composition = (name: string, extra: Record<string, unknown> = {}) => ({
  name,
  members: [PRIMARY, SECOND],
  ...extra,
});

function ok<T>(r: { ok: boolean; value?: T; error?: string }): T {
  if (!r.ok) throw new Error(`esperaba ok: ${r.error}`);
  return r.value as T;
}

describe("putComposition", () => {
  it("putComposition: requires primary member", () => {
    const r = putComposition(EMPTY_HEROES_ROSTER, {
      name: "Sin principal",
      members: [SECOND],
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("principal");
  });

  it("putComposition: refuses 21st", () => {
    let roster: HeroesRoster = EMPTY_HEROES_ROSTER;
    for (let i = 0; i < 20; i++) {
      roster = ok(putComposition(roster, composition(`c${i}`)));
    }
    expect(roster.compositions).toHaveLength(20);
    const r = putComposition(roster, composition("c20"));
    expect(r.ok).toBe(false);
    // sustituir una existente sigue permitido con 20
    expect(putComposition(roster, composition("c3")).ok).toBe(true);
  });

  it("putComposition: replaces same name", () => {
    let roster = ok(putComposition(EMPTY_HEROES_ROSTER, composition("Equipo")));
    roster = ok(
      putComposition(roster, { ...composition("  Equipo  "), loot: false }),
    );
    expect(roster.compositions).toHaveLength(1);
    expect(roster.compositions[0]?.loot).toBe(false);
    expect(roster.compositions[0]?.name).toBe("Equipo");
    expect(deleteComposition(roster, " Equipo ").compositions).toHaveLength(0);
  });

  it("putComposition: master must be member", () => {
    const r = putComposition(
      EMPTY_HEROES_ROSTER,
      composition("M", { master: member("secondary-3", "30") }),
    );
    expect(r.ok).toBe(false);
    const good = ok(
      putComposition(EMPTY_HEROES_ROSTER, composition("M", { master: SECOND })),
    );
    expect(good.compositions[0]?.master?.profileKey).toBe("secondary-2");
  });

  it("putComposition: filters non-member groups", () => {
    const roster = ok(
      putComposition(
        EMPTY_HEROES_ROSTER,
        composition("G", {
          groups: [
            { name: "Uno", members: [SECOND, member("secondary-9", "90")] },
          ],
        }),
      ),
    );
    const g = roster.compositions[0]?.groups[0];
    expect(g?.members.map((m) => m.profileKey)).toEqual(["secondary-2"]);
  });

  it("putComposition: limits and defaults", () => {
    const base = ok(putComposition(EMPTY_HEROES_ROSTER, composition("D")));
    expect(base.compositions[0]).toMatchObject({
      loot: true,
      autoSwitch: true,
      master: null,
      quickSets: [],
      groups: [],
    });
    expect(
      ok(putComposition(EMPTY_HEROES_ROSTER, composition("x".repeat(61))))
        .compositions[0]?.name,
    ).toHaveLength(60);
    expect(putComposition(EMPTY_HEROES_ROSTER, composition("   ")).ok).toBe(
      false,
    );
    expect(
      putComposition(EMPTY_HEROES_ROSTER, {
        name: "dup",
        members: [PRIMARY, member("primary-1", "11")],
      }).ok,
    ).toBe(false);
    expect(
      putComposition(EMPTY_HEROES_ROSTER, {
        name: "bad",
        members: [PRIMARY, member("secondary-2", "abc")],
      }).ok,
    ).toBe(false);
    const nine = Array.from({ length: 9 }, (_, i) =>
      member(i === 0 ? "primary-1" : `secondary-${i + 1}`, String(i + 1)),
    );
    expect(
      putComposition(EMPTY_HEROES_ROSTER, { name: "n", members: nine }).ok,
    ).toBe(false);
    const qs = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ label: `q${i}`, sets: [] }));
    expect(
      putComposition(
        EMPTY_HEROES_ROSTER,
        composition("q", { quickSets: qs(17) }),
      ).ok,
    ).toBe(false);
    expect(
      putComposition(
        EMPTY_HEROES_ROSTER,
        composition("q", {
          quickSets: [
            {
              label: "a",
              sets: [{ ...member("secondary-5", "5"), name: "n" }],
            },
          ],
        }),
      ).ok,
    ).toBe(false);
    expect(
      putComposition(
        EMPTY_HEROES_ROSTER,
        composition("q", { quickSets: qs(16) }),
      ).ok,
    ).toBe(true);
  });
});

describe("parseRoster", () => {
  it("handles undefined, bad slots and bad version", () => {
    expect(ok(parseRoster(undefined))).toEqual(EMPTY_HEROES_ROSTER);
    expect(parseRoster("x").ok).toBe(false);
    expect(parseRoster({ version: 2, slots: [], compositions: [] }).ok).toBe(
      false,
    );
    const r = ok(
      parseRoster({
        version: 1,
        schemaRevision: 2,
        slots: [
          {
            profileKey: "primary-1",
            label: "A",
            serverId: 1,
            characterId: "5",
          },
          { profileKey: "Bad Key", label: "B" },
          { profileKey: "primary-1", label: "dup" },
        ],
        compositions: [],
      }),
    );
    expect(r.slots).toEqual([
      { profileKey: "primary-1", label: "A", serverId: 1, characterId: "5" },
    ]);
  });
});

describe("parsePreferences", () => {
  it("parsePreferences: rejects unknown formation", () => {
    const r = parsePreferences({
      ...DEFAULT_HEROES_PREFERENCES,
      follow: { ...DEFAULT_HEROES_PREFERENCES.follow, formation: "diamond" },
    });
    expect(r.ok).toBe(false);
    expect(ok(parsePreferences(undefined))).toEqual(DEFAULT_HEROES_PREFERENCES);
    expect(
      parsePreferences({
        ...DEFAULT_HEROES_PREFERENCES,
        follow: { ...DEFAULT_HEROES_PREFERENCES.follow, graphics: "ultra" },
      }).ok,
    ).toBe(false);
    const tooMany = Array.from({ length: 9 }, (_, i) => ({
      profile: `secondary-${i}`,
      character: String(i),
    }));
    expect(
      parsePreferences({ ...DEFAULT_HEROES_PREFERENCES, selected: tooMany }).ok,
    ).toBe(false);
    expect(
      parsePreferences({
        version: 1,
        selected: [],
        master: null,
        groups: [],
        loot: false,
      }).ok,
    ).toBe(true);
  });
});

describe("parseControls", () => {
  it("undefined gives defaults", () => {
    expect(ok(parseControls(undefined))).toEqual(DEFAULT_HEROES_CONTROLS);
    expect(parseControls({ next: "Alt+H" }).ok).toBe(false);
  });
});

describe("rosterWithSessions", () => {
  it("puts one slot per row and keeps saved ids", () => {
    const row = (i: number, name: string | null) => ({
      id: HERO_SESSION_IDS[i] as string,
      profileKey: i === 0 ? "primary-1" : `secondary-${i + 1}`,
      label: `Fila ${i + 1}`,
      character: name
        ? {
            id: "77",
            name,
            classId: 1,
            level: 1,
            prestige: null,
            portraitId: null,
            map: "",
          }
        : null,
    });
    const snapshot = {
      sessions: [row(0, "Ana"), row(1, null)],
    } as unknown as HeroesSnapshot;
    const roster = ok(
      parseRoster({
        version: 1,
        schemaRevision: 2,
        slots: [
          {
            profileKey: "primary-1",
            label: "viejo",
            serverId: 3,
            characterId: "9",
          },
          { profileKey: "secondary-7", label: "otro" },
        ],
        compositions: [],
      }),
    );
    const out = rosterWithSessions(roster, snapshot);
    expect(out.slots).toEqual([
      { profileKey: "primary-1", label: "Ana", serverId: 3, characterId: "9" },
      { profileKey: "secondary-2", label: "Fila 2" },
      { profileKey: "secondary-7", label: "otro" },
    ]);
  });
});

describe("heroesStore", () => {
  function backend(initial: Partial<Record<HeroesStoreKey, unknown>>) {
    const data = { ...initial };
    const writes: HeroesStoreKey[] = [];
    const b: HeroesStoreBackend = {
      get: async (k) => data[k],
      set: async (k, v) => {
        writes.push(k);
        data[k] = v;
      },
    };
    return { b, data, writes };
  }

  it("loads defaults and reports invalid files without overwriting", async () => {
    const bad = { version: 9 };
    const { b, data, writes } = backend({ "heroes.roster": bad });
    const load = await heroesStore(b).load();
    expect(load.roster).toEqual(EMPTY_HEROES_ROSTER);
    expect(load.errors["heroes.roster"]).toBe(
      "Ajustes de equipo no válidos; el fichero se conserva",
    );
    expect(load.errors["heroes.controls"]).toBeUndefined();
    expect(writes).toHaveLength(0);
    expect(data["heroes.roster"]).toBe(bad);
  });

  it("heroesStore: keeps an invalid file after load", async () => {
    const bad = { version: 9 };
    const { b, data, writes } = backend({ "heroes.roster": bad });
    const store = heroesStore(b);
    await store.load();
    const saved = await store.saveRoster(EMPTY_HEROES_ROSTER);
    expect(saved).toEqual({
      ok: false,
      error: "Ajustes de equipo no válidos; el fichero se conserva",
    });
    expect(writes).toHaveLength(0);
    expect(data["heroes.roster"]).toBe(bad);
    // Las claves que se leyeron bien se siguen guardando.
    expect((await store.saveControls(DEFAULT_HEROES_CONTROLS)).ok).toBe(true);
    expect(writes).toEqual(["heroes.controls"]);
  });

  it("read failure gives defaults and an error", async () => {
    const b: HeroesStoreBackend = {
      get: async () => {
        throw new Error("io");
      },
      set: async () => {},
    };
    const load = await heroesStore(b).load();
    expect(load.controls).toEqual(DEFAULT_HEROES_CONTROLS);
    expect(Object.keys(load.errors)).toHaveLength(3);
  });

  it("never writes an invalid value", async () => {
    const { b, writes } = backend({});
    const store = heroesStore(b);
    const bad = { ...DEFAULT_HEROES_CONTROLS, next: "Alt+H" };
    expect((await store.saveControls(bad)).ok).toBe(false);
    expect(writes).toHaveLength(0);
    expect((await store.saveControls(DEFAULT_HEROES_CONTROLS)).ok).toBe(true);
    expect(writes).toEqual(["heroes.controls"]);
  });
});

describe("settings", () => {
  it("settings are not keyed by session", async () => {
    // Claves de C2 declaradas por el main (fuente única de la lista blanca).
    const src = readFileSync(
      new URL("../../../../apps/web/src/contract/limits.ts", import.meta.url),
      "utf8",
    );
    const block = /STORE_KEYS[^=]*=\s*Object\.freeze\(\[([\s\S]*?)\]/.exec(src);
    expect(block).not.toBeNull();
    const keys = [...(block?.[1] ?? "").matchAll(/"([^"]+)"/g)].map(
      (m) => m[1] as string,
    );
    expect(keys).toContain("settings");
    const sessionLike =
      /(^|[.:_-])(h[1-8]|session|sessions|primary-1|secondary-\d)([.:_-]|$)/i;
    for (const key of keys) expect(key).not.toMatch(sessionLike);

    // heroesStore solo toca las tres claves de Héroes, sin id de sesión.
    const touched = new Set<string>();
    const spy: HeroesStoreBackend = {
      get: async (k) => {
        touched.add(k);
        return undefined;
      },
      set: async (k) => {
        touched.add(k);
      },
    };
    const store = heroesStore(spy);
    await store.load();
    await store.saveRoster(EMPTY_HEROES_ROSTER);
    await store.savePreferences(DEFAULT_HEROES_PREFERENCES);
    await store.saveControls(DEFAULT_HEROES_CONTROLS);
    expect([...touched].sort()).toEqual([
      "heroes.controls",
      "heroes.preferences",
      "heroes.roster",
    ]);
    for (const key of touched) {
      expect(keys).toContain(key);
      expect(key).not.toMatch(sessionLike);
    }
  });
});
