// @vitest-environment jsdom
/**
 * Sprint 30, T6b: cada acción del registro de atajos tiene su manejador en el consumidor. Los
 * tests llaman al manejador vigente (`getShortcutHandler`), como hace el despachador de la app.
 */

import {
  type ChatLine,
  EMPTY_LANG,
  type FightState,
  type SessionState,
} from "@dc/game-core";
import { getShortcutHandler } from "@dc/ui";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  patchFightUi,
  registerFightCommands,
  resetFightUi,
} from "../../src/renderer/fight/fightUi";
import { ActiveBanner, ActiveHudLeft } from "../../src/renderer/hud/ActiveHud";
import { lastWhisperFrom } from "../../src/renderer/hud/lastWhisper";
import { CharacterPanels } from "../../src/renderer/panels/CharacterPanels";
import { InventoryPanels } from "../../src/renderer/panels/InventoryPanels";
import { MountHost } from "../../src/renderer/panels/MountHost";
import {
  isPanelOpen,
  setPanelOpen,
} from "../../src/renderer/panels/panelStore";
import { QuestsHost } from "../../src/renderer/panels/QuestsHost";
import { WorldMapHost } from "../../src/renderer/panels/WorldMapHost";
import {
  fakeServices,
  fakeSource,
  renderShell,
  stateWith,
} from "./shell/harness";

type PanelId = Parameters<typeof setPanelOpen>[0];

afterEach(() => {
  cleanup();
  resetFightUi();
  for (const id of [
    "inventory",
    "character",
    "spells",
    "jobs",
    "quests",
    "worldMap",
    "friends",
    "guild",
  ] as PanelId[]) {
    setPanelOpen(id, false);
  }
});

const press = (id: string, init: KeyboardEventInit = {}) =>
  act(() => {
    getShortcutHandler(id)?.handler(new KeyboardEvent("keydown", init));
  });

function world(extra: Partial<SessionState> = {}): SessionState {
  return stateWith(
    "world",
    {},
    {
      character: { id: 1, name: "Dcuno", classId: 1, level: 1 } as never,
      ...extra,
    },
  );
}

describe("panel shortcuts", () => {
  beforeEach(() => {
    vi.useRealTimers();
  });

  it("openInventory key opens inventory", async () => {
    const source = fakeSource(world());
    await renderShell(source, fakeServices(), <div />, {
      hudWindows: <InventoryPanels lang={EMPTY_LANG} assetsBaseUrl="" />,
    });
    expect(isPanelOpen("inventory")).toBe(false);
    press("openInventory");
    expect(isPanelOpen("inventory")).toBe(true);
    press("openInventory");
    expect(isPanelOpen("inventory")).toBe(false);
  });

  it("openCharacteristics, openSpells, openJobs, openFriends and openGuild keys toggle their panels", async () => {
    const source = fakeSource(world());
    await renderShell(source, fakeServices(), <div />, {
      hudWindows: <CharacterPanels lang={EMPTY_LANG} assetsBaseUrl="" />,
    });
    const table: Array<[string, PanelId]> = [
      ["openCharacteristics", "character"],
      ["openSpells", "spells"],
      ["openJobs", "jobs"],
      ["openFriends", "friends"],
      ["openGuild", "guild"],
    ];
    for (const [action, panel] of table) {
      press(action);
      expect(isPanelOpen(panel)).toBe(true);
      setPanelOpen(panel, false);
    }
  });

  it("openQuests key toggles the quest journal", async () => {
    const source = fakeSource(world());
    await renderShell(source, fakeServices(), <div />, {
      hudWindows: <QuestsHost lang={EMPTY_LANG} assetsBaseUrl="" />,
    });
    press("openQuests");
    expect(isPanelOpen("quests")).toBe(true);
  });

  it("openWorldMap key toggles the world map", async () => {
    const source = fakeSource(world());
    await renderShell(source, fakeServices(), <div />, {
      hudWindows: <WorldMapHost lang={EMPTY_LANG} assetsBaseUrl="/assets/" />,
    });
    press("openWorldMap");
    expect(isPanelOpen("worldMap")).toBe(true);
  });
});

describe("mount shortcuts", () => {
  it("mounting key sends toggleRide", async () => {
    const source = fakeSource(world());
    await renderShell(source, fakeServices(), <div />, {
      hudWindows: <MountHost lang={EMPTY_LANG} />,
    });
    press("mounting");
    expect(source.intents).toContainEqual({ type: "toggleRide" });
  });

  it("openMount key opens and closes the mount window", async () => {
    const source = fakeSource(world());
    await renderShell(source, fakeServices(), <div />, {
      hudWindows: <MountHost lang={EMPTY_LANG} />,
    });
    expect(screen.queryByText("Montura")).toBeNull();
    press("openMount");
    expect(screen.queryByText("Montura")).not.toBeNull();
    press("openMount");
    expect(screen.queryByText("Montura")).toBeNull();
  });
});

const FIGHT_ACTIVE = {
  phase: "active",
  fighters: new Map(),
  turnOrder: [],
  challenges: [],
  effects: [],
  controlledId: null,
  controlledInfo: null,
  turn: null,
  spellCasts: new Map(),
  summons: { count: 0, max: 0, controllable: [] },
} as unknown as FightState;

function fightWorld(): SessionState {
  const base = world();
  return {
    ...base,
    fight: FIGHT_ACTIVE,
    spells: {
      ...base.spells,
      shortcuts: new Map([
        [3, 333],
        [13, 444],
      ]),
    },
  };
}

describe("quick bar shortcuts", () => {
  it("quickSlot3 key triggers slot 3", async () => {
    const selectSpell = vi.fn();
    const off = registerFightCommands({
      selectSpell,
      toggleWeapon: vi.fn(),
      passTurn: vi.fn(),
      showCell: vi.fn(),
      targetFighter: vi.fn(() => false),
      focusFighter: vi.fn(),
      hoverFighter: vi.fn(),
    });
    const source = fakeSource(fightWorld());
    await renderShell(source, fakeServices(), <div />, {
      hudBottom: <ActiveBanner lang={{}} />,
    });
    press("quickSlot3", { code: "Digit3" });
    expect(selectSpell).toHaveBeenCalledExactlyOnceWith(333, false);
    // Ctrl+3 es el hueco 13.
    press("quickSlot13", { code: "Digit3", ctrlKey: true });
    expect(selectSpell).toHaveBeenLastCalledWith(444, false);
    // Un hueco vacío no hace nada.
    press("quickSlot4");
    expect(selectSpell).toHaveBeenCalledTimes(2);
    off();
  });

  it("quickSlot key equips the quick set of that slot outside fights", async () => {
    const base = world();
    const source = fakeSource({
      ...base,
      inventory: {
        ...base.inventory,
        shortcuts: new Map([[2, { kind: "quickSet", index: 4 }]]),
      },
    } as SessionState);
    await renderShell(source, fakeServices(), <div />, {
      hudBottom: <ActiveBanner lang={{}} />,
    });
    // En la pestaña de hechizos no hay nada que activar fuera de pelea.
    press("quickSlot2");
    expect(source.intents).toEqual([]);
    press("quickBarSwap");
    press("quickSlot2");
    expect(source.intents).toEqual([{ type: "quickSetEquip", index: 3 }]);
  });

  it("quickBarSwap key switches between spells and items", async () => {
    const source = fakeSource(world());
    await renderShell(source, fakeServices(), <div />, {
      hudBottom: <ActiveBanner lang={{}} />,
    });
    // La pestaña se guarda por sesión fuera del banner (sprint 51): se mira el cambio, no el inicio.
    // En HUD B (sprint 65), fuera de combate la barra de hechizos no se pinta: Alt+O abre la isla de objetos.
    expect(document.querySelector('[data-hud="quick-items"]')).toBeNull();
    press("toggleQuickItems");
    expect(document.querySelector('[data-hud="quick-items"]')).not.toBeNull();
    press("toggleQuickItems");
    expect(document.querySelector('[data-hud="quick-items"]')).toBeNull();
  });

  it("quickSlot key ignores placement phase", async () => {
    const selectSpell = vi.fn();
    const off = registerFightCommands({
      selectSpell,
      toggleWeapon: vi.fn(),
      passTurn: vi.fn(),
      showCell: vi.fn(),
      targetFighter: vi.fn(() => false),
      focusFighter: vi.fn(),
      hoverFighter: vi.fn(),
    });
    const placement = fightWorld();
    const source = fakeSource({
      ...placement,
      fight: { ...FIGHT_ACTIVE, phase: "placement" } as FightState,
    });
    patchFightUi({});
    await renderShell(source, fakeServices(), <div />, {
      hudBottom: <ActiveBanner lang={{}} />,
    });
    press("quickSlot3");
    expect(selectSpell).not.toHaveBeenCalled();
    off();
  });
});

function whisper(id: number, at: number, kind: ChatLine["kind"]): ChatLine {
  return { id, at, channel: "F", kind, parts: [] };
}

describe("replyLastWhisper", () => {
  it("lastWhisperFrom picks the most recent incoming whisper", () => {
    const base = world();
    const state = {
      ...base,
      chat: {
        ...base.chat,
        privates: new Map([
          ["Ana", [whisper(1, 10, "whisperFrom"), whisper(2, 50, "whisperTo")]],
          ["Bruno", [whisper(3, 30, "whisperFrom")]],
          ["Cleo", [whisper(4, 20, "whisperTo")]],
        ]),
      },
    } as SessionState;
    expect(lastWhisperFrom(state)).toBe("Bruno");
    expect(lastWhisperFrom(world())).toBeNull();
  });

  it("replyLastWhisper key prefills the chat with /w <name>", async () => {
    const base = world();
    const state = {
      ...base,
      chat: {
        ...base.chat,
        privates: new Map([["Bruno", [whisper(3, 30, "whisperFrom")]]]),
      },
    } as SessionState;
    await renderShell(fakeSource(state), fakeServices(), <div />, {
      hudLeft: <ActiveHudLeft lang={{}} />,
    });
    press("replyLastWhisper");
    const input = screen.getByLabelText("Mensaje") as HTMLInputElement;
    expect(input.value).toBe("/w Bruno ");
    fireEvent.change(input, { target: { value: "" } });
  });
});
