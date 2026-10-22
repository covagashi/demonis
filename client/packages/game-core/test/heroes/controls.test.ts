import { describe, expect, it } from "vitest";

import {
  cleanControls,
  cycle,
  DEFAULT_HEROES_CONTROLS,
  DEFAULT_HEROES_PREFERENCES,
  HERO_SESSION_IDS,
  type HeroesControls,
  type HeroesPreferences,
  type HeroesSnapshot,
  type HeroStatus,
  matchShortcut,
  type ShortcutKey,
  selectLast,
  selectLeader,
  selectSlot,
} from "../../src/heroes";

const key = (
  code: string,
  mods: { ctrl?: boolean; alt?: boolean; shift?: boolean } = {},
): ShortcutKey => ({
  code,
  ctrlKey: !!mods.ctrl,
  altKey: !!mods.alt,
  shiftKey: !!mods.shift,
});

const withControls = (patch: Record<string, unknown>) => ({
  ...DEFAULT_HEROES_CONTROLS,
  ...patch,
});

describe("cleanControls", () => {
  it("accepts the defaults", () => {
    const r = cleanControls(DEFAULT_HEROES_CONTROLS);
    expect(r).toEqual({ ok: true, value: DEFAULT_HEROES_CONTROLS });
  });

  it("cleanControls: rejects Alt+H", () => {
    const r = cleanControls(withControls({ next: "Alt+H" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("Alt+H");
    expect(cleanControls(withControls({ next: "Ctrl+Alt+H" })).ok).toBe(true);
  });

  it("cleanControls: rejects duplicate canonical shortcut", () => {
    const slots = [...DEFAULT_HEROES_CONTROLS.slots];
    slots[0] = "Ctrl+Alt+A";
    slots[1] = "Alt+Ctrl+A";
    const r = cleanControls(withControls({ slots }));
    expect(r.ok).toBe(false);
  });

  it("cleanControls: empties last when default taken", () => {
    const { last: _l, ...rest } = DEFAULT_HEROES_CONTROLS;
    const r = cleanControls({ ...rest, next: "Alt+Up" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.last).toBe("");
      expect(r.value.leader).toBe("Alt+Down");
    }
    const { leader: _d, ...rest2 } = DEFAULT_HEROES_CONTROLS;
    const r2 = cleanControls({ ...rest2, previous: "Alt+Down" });
    expect(r2.ok && r2.value.leader).toBe("");
    const { last: _a, leader: _b, ...rest3 } = DEFAULT_HEROES_CONTROLS;
    const r3 = cleanControls(rest3);
    expect(r3.ok && [r3.value.last, r3.value.leader]).toEqual([
      "Alt+Up",
      "Alt+Down",
    ]);
  });

  it("validates format, repeats, slots and portraitModifier", () => {
    for (const bad of [
      "Alt",
      "A",
      "alt+A",
      "Alt+Alt+A",
      "Alt+a",
      "Alt+F13",
      "Alt+Space",
      "Ctrl+Alt+",
    ]) {
      expect(cleanControls(withControls({ next: bad })).ok, bad).toBe(false);
    }
    for (const good of [
      "",
      "Shift+F12",
      "Ctrl+PageDown",
      "Alt+Home",
      "Ctrl+Shift+Alt+0",
    ]) {
      expect(cleanControls(withControls({ next: good })).ok, good).toBe(true);
    }
    expect(
      cleanControls(
        withControls({ slots: DEFAULT_HEROES_CONTROLS.slots.slice(0, 7) }),
      ).ok,
    ).toBe(false);
    expect(cleanControls(withControls({ portraitModifier: "Meta" })).ok).toBe(
      false,
    );
    expect(
      cleanControls(withControls({ portraitModifier: "disabled" })).ok,
    ).toBe(true);
    expect(cleanControls(null).ok).toBe(false);
    expect(cleanControls(withControls({ next: 5 })).ok).toBe(false);
    // varios vacíos no cuentan como duplicado
    expect(cleanControls(withControls({ next: "", previous: "" })).ok).toBe(
      true,
    );
  });
});

describe("matchShortcut", () => {
  it("matchShortcut: requires exact modifiers", () => {
    const c = DEFAULT_HEROES_CONTROLS;
    expect(matchShortcut(c, key("ArrowRight", { alt: true }))).toBe("next");
    expect(
      matchShortcut(c, key("ArrowRight", { alt: true, shift: true })),
    ).toBeNull();
    expect(matchShortcut(c, key("ArrowRight"))).toBeNull();
    expect(
      matchShortcut(c, key("ArrowRight", { alt: true, ctrl: true })),
    ).toBeNull();
    expect(matchShortcut(c, key("ArrowLeft", { alt: true }))).toBe("previous");
    expect(matchShortcut(c, key("ArrowUp", { alt: true }))).toBe("last");
    expect(matchShortcut(c, key("ArrowDown", { alt: true }))).toBe("leader");
    expect(matchShortcut(c, key("Digit3", { alt: true }))).toBe(3);
    expect(matchShortcut(c, key("Digit8", { alt: true }))).toBe(8);
    expect(matchShortcut(c, key("Digit9", { alt: true }))).toBeNull();
    expect(matchShortcut(c, key("KeyH", { alt: true }))).toBeNull();
  });

  it("matches by keyCode when code is missing, skips empty shortcuts, honors order", () => {
    const c: HeroesControls = {
      ...DEFAULT_HEROES_CONTROLS,
      next: "Ctrl+PageUp",
      previous: "",
      last: "Shift+F5",
      slots: ["Ctrl+A", "", "", "", "", "", "", ""],
    };
    expect(
      matchShortcut(c, {
        code: "",
        keyCode: 33,
        ctrlKey: true,
        altKey: false,
        shiftKey: false,
      }),
    ).toBe("next");
    expect(matchShortcut(c, key("F5", { shift: true }))).toBe("last");
    expect(matchShortcut(c, key("KeyA", { ctrl: true }))).toBe(1);
    expect(matchShortcut(c, key("", {}))).toBeNull();
    // `last` gana a un hueco con el mismo atajo (orden de prueba), aunque cleanControls lo impide
    const dup: HeroesControls = { ...c, last: "Ctrl+A" };
    expect(matchShortcut(dup, key("KeyA", { ctrl: true }))).toBe("last");
  });
});

function snapshot(
  rows: Array<{
    slot: number;
    status: HeroStatus;
    attached?: boolean;
    character?: string;
  }>,
  extra: Partial<HeroesSnapshot> = {},
): HeroesSnapshot {
  return {
    enabled: true,
    autoSwitch: false,
    locked: false,
    activeId: "h1",
    lastConsultedId: null,
    servingId: null,
    limit: 8,
    queue: [],
    notices: [],
    sessions: rows.map((r) => ({
      id: HERO_SESSION_IDS[r.slot - 1] as string,
      profileKey: r.slot === 1 ? "primary-1" : `secondary-${r.slot}`,
      label: `H${r.slot}`,
      primary: r.slot === 1,
      attached: r.attached ?? true,
      epoch: 1,
      sequence: 0,
      status: r.status,
      character: r.character
        ? {
            id: r.character,
            name: "N",
            classId: 1,
            level: 1,
            prestige: null,
            portraitId: null,
            map: "",
          }
        : null,
      fight: false,
      turn: null,
      lastError: null,
      state: "world" as const,
    })),
    ...extra,
  };
}

describe("selection", () => {
  it("cycle: skips disconnected sessions", () => {
    const s = snapshot([
      { slot: 1, status: "connected" },
      { slot: 2, status: "disconnected" },
      { slot: 3, status: "connected" },
      { slot: 4, status: "connected", attached: false },
      { slot: 5, status: "connecting" },
    ]);
    expect(cycle(s, 1)).toBe("h3");
    expect(cycle({ ...s, activeId: "h3" }, 1)).toBe("h5");
    expect(cycle({ ...s, activeId: "h5" }, 1)).toBe("h1");
    expect(cycle(s, -1)).toBe("h5");
    expect(cycle({ ...s, activeId: "h3" }, -1)).toBe("h1");
    expect(cycle({ ...s, activeId: null }, 1)).toBe("h1");
    expect(cycle({ ...s, activeId: null }, -1)).toBe("h5");
    expect(
      cycle(snapshot([{ slot: 1, status: "disconnected" }]), 1),
    ).toBeNull();
  });

  it("selectSlot and selectLast need an attached connected session", () => {
    const s = snapshot(
      [
        { slot: 1, status: "connected" },
        { slot: 2, status: "disconnected" },
        { slot: 3, status: "connected" },
      ],
      { lastConsultedId: "h3" },
    );
    expect(selectSlot(s, 1)).toBe("h1");
    expect(selectSlot(s, 2)).toBeNull();
    expect(selectSlot(s, 3)).toBe("h3");
    expect(selectSlot(s, 4)).toBeNull();
    expect(selectSlot(s, 0)).toBeNull();
    expect(selectSlot(s, 9)).toBeNull();
    expect(selectLast(s)).toBe("h3");
    expect(selectLast({ ...s, lastConsultedId: "h2" })).toBeNull();
    expect(selectLast({ ...s, lastConsultedId: null })).toBeNull();
  });

  it("selectLeader: falls back to planned then primary", () => {
    const s = snapshot([
      { slot: 1, status: "connected", character: "10" },
      { slot: 2, status: "connected", character: "20" },
      { slot: 3, status: "disconnected", character: "30" },
    ]);
    const prefs = (master: HeroesPreferences["master"]): HeroesPreferences => ({
      ...DEFAULT_HEROES_PREFERENCES,
      master,
    });
    const planned2 = prefs({ profile: "secondary-2", character: "20" });
    // el confirmado manda sobre el previsto
    expect(selectLeader(s, planned2, "h1")).toBe("h1");
    expect(selectLeader(s, prefs(null), "h2")).toBe("h2");
    // confirmado no disponible: cae al previsto
    expect(selectLeader(s, planned2, "h3")).toBe("h2");
    // previsto
    expect(selectLeader(s, planned2)).toBe("h2");
    expect(
      selectLeader(s, prefs({ profile: "secondary-2", character: "99" })),
    ).toBe("h1");
    // previsto desconectado cae a la principal
    expect(
      selectLeader(s, prefs({ profile: "secondary-3", character: "30" })),
    ).toBe("h1");
    // sin nada, la principal
    expect(selectLeader(s, prefs(null))).toBe("h1");
    expect(selectLeader(s, prefs(null), null)).toBe("h1");
    // principal desconectada: nada
    const down = snapshot([{ slot: 1, status: "disconnected" }]);
    expect(selectLeader(down, prefs(null))).toBeNull();
  });
});
