// @vitest-environment jsdom
import {
  createFakeClock,
  createFightState,
  type FightResult,
  type FightState,
  type SessionState,
} from "@dc/game-core";
import {
  createSettingsStore,
  getSettings,
  installSettingsStore,
  setSetting,
} from "@dc/ui";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import { ActiveFightHud } from "../../../src/renderer/fight/ActiveFightHud";
import { FightOptionsButton } from "../../../src/renderer/fight/FightOptionsButton";
import { FightPanels } from "../../../src/renderer/fight/FightPanels";
import {
  openFightResult,
  resetFightResultPanels,
} from "../../../src/renderer/fight/resultStore";
import {
  isTacticMode,
  resetAllTacticModes,
} from "../../../src/renderer/fight/tacticStore";
import { ActiveHudLeft } from "../../../src/renderer/hud/ActiveHud";
import { AppShell } from "../../../src/renderer/shell/AppShell";
import { fakeServices, fakeSource, stateWith } from "../shell/harness";

beforeEach(() => {
  installSettingsStore(createSettingsStore(undefined, createFakeClock()));
});

afterEach(() => {
  cleanup();
  resetFightResultPanels();
  resetAllTacticModes();
  installSettingsStore(undefined);
});

// El resolutor real lee atlas por red; aquí devuelve un icono fijo para el objeto 7.
vi.mock("../../../src/renderer/panels/itemIcons", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../../../src/renderer/panels/itemIcons")
  >()),
  useItemIconResolver: () => (templateId: number) =>
    templateId === 7 ? "data:image/png;base64,ICONO7" : null,
}));

const me = { id: 1, name: "Dcuno", classId: 1, level: 1 } as never;

const result: FightResult = {
  durationMs: 65_000,
  stars: null,
  initiatorId: 1,
  type: 0,
  lines: [
    {
      kind: "xp",
      result: 2,
      id: 1,
      name: "Dcuno",
      level: 5,
      bonus: 0,
      dead: false,
      xpMin: 0,
      xp: 150,
      xpMax: 300,
      xpWon: 50,
      xpGuild: 0,
      xpMount: 0,
      drops: [{ templateId: 7, quantity: 2, rarity: null }],
      kamas: 12,
    },
  ],
};

const placementFight = {
  phase: "placement",
  fighters: new Map(),
  options: { lock: false, partyOnly: false, help: false, spectators: true },
};

function world(extra: Partial<SessionState> = {}): SessionState {
  return stateWith("world", {}, { character: me, ...extra });
}

async function mount(initial: SessionState) {
  const source = fakeSource(initial);
  render(
    <AppShell
      source={source}
      services={fakeServices()}
      world={<div />}
      hudFight={<FightOptionsButton />}
      hudWindows={<FightPanels lang={{}} assetsBaseUrl="dca://assets/" />}
      fixedScale
    />,
  );
  await act(async () => {});
  return source;
}

// El botón de opciones va en el hueco `options` de `FightHud` (merge de T5); aquí se monta suelto en
// `hudFight` para probarlo sin el HUD de pelea entero.
describe("FightPanels", () => {
  it("DuelHost: accept and refuse send intents with the other player id", async () => {
    const actors = new Map([
      [
        7,
        { id: 7, kind: "player", wire: { type: "player", name: "Bellatix" } },
      ],
    ]);
    const source = await mount(
      world({ duel: { from: 7, to: 1 }, actors: actors as never }),
    );
    expect(screen.getByText("Bellatix te desafía")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));
    fireEvent.click(screen.getByRole("button", { name: "Rechazar" }));
    expect(source.intents).toEqual([
      { type: "acceptChallenge", playerId: 7 },
      { type: "refuseChallenge", playerId: 7 },
    ]);
  });

  it("DuelHost: the challenger can only cancel", async () => {
    const actors = new Map([
      [
        7,
        { id: 7, kind: "player", wire: { type: "player", name: "Bellatix" } },
      ],
    ]);
    const source = await mount(
      world({ duel: { from: 1, to: 7 }, actors: actors as never }),
    );
    expect(screen.getByText("Has desafiado a Bellatix")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(source.intents).toEqual([{ type: "refuseChallenge", playerId: 7 }]);
  });

  it("FightResultHost: opens on GE by resultMode and reopens from the chat link", async () => {
    setSetting("combat.lightEndFight", true);
    const source = await mount(world());
    expect(screen.queryByText(/Victoria/)).toBeNull();
    await act(async () => {
      source.set(world({ lastFightResult: result }));
    });
    // Compacto: la ventana de 392 x 82 con el título del propio.
    expect(
      screen.getByRole("region", { name: "Victoria · Dcuno" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Resultado completo" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText(/Combate ganado en 01:05/)).toBeTruthy();
    fireEvent.click(
      screen.getAllByRole("button", { name: "Cerrar" }).at(-1) as HTMLElement,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    // El enlace del chat lo reabre con el modo de los ajustes.
    await act(async () => {
      openFightResult("main", "full");
    });
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("FightResultHost: the loot shows the item icon, not the placeholder", async () => {
    setSetting("combat.lightEndFight", false);
    const source = await mount(world());
    await act(async () => {
      source.set(world({ lastFightResult: result }));
    });
    const dialog = screen.getByRole("dialog");
    const srcs = [...dialog.querySelectorAll("img")].map((i) =>
      i.getAttribute("src"),
    );
    expect(srcs).toContain("data:image/png;base64,ICONO7");
  });

  it("hideFightResult setting keeps the result closed on GE", async () => {
    setSetting("combat.hideFightResult", true);
    const source = await mount(world());
    await act(async () => {
      source.set(world({ lastFightResult: result }));
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("region", { name: /Victoria/ })).toBeNull();
  });

  it("FightResultHost: the chat link reopens the result", async () => {
    setSetting("combat.lightEndFight", false);
    const link = {
      id: 1,
      at: 0,
      channel: "*",
      kind: "message",
      parts: [{ t: "fightResult", v: "Combate terminado" }],
    } as never;
    const initial = world({
      lastFightResult: result,
      chat: {
        lines: [link],
        channels: "*",
        lastSendAt: {},
        privates: new Map(),
        unread: new Map(),
      },
    });
    // jsdom no maqueta: el virtualizador del chat lee el tamaño de offsetWidth/offsetHeight.
    const sizes = { offsetHeight: 240, offsetWidth: 380 };
    const saved = Object.entries(sizes).map(
      ([prop]) =>
        [
          prop,
          Object.getOwnPropertyDescriptor(HTMLElement.prototype, prop),
        ] as const,
    );
    for (const [prop, value] of Object.entries(sizes)) {
      Object.defineProperty(HTMLElement.prototype, prop, {
        configurable: true,
        get: () => value,
      });
    }
    onTestFinished(() => {
      for (const [prop, desc] of saved) {
        if (desc === undefined)
          Reflect.deleteProperty(HTMLElement.prototype, prop);
        else Object.defineProperty(HTMLElement.prototype, prop, desc);
      }
    });
    const source = fakeSource(initial);
    render(
      <AppShell
        source={source}
        services={fakeServices()}
        world={<div />}
        hudLeft={<ActiveHudLeft lang={{}} />}
        hudWindows={<FightPanels lang={{}} assetsBaseUrl="dca://assets/" />}
        fixedScale
      />,
    );
    await act(async () => {});
    // El chat sale plegado (sprint 54): el jugador lo abre para ver el enlace del resultado.
    await act(async () => {
      setSetting("display.chatFolded", false);
    });
    // Al montar con un resultado previo no se abre solo.
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByText("Combate terminado"));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText(/Combate ganado en 01:05/)).toBeTruthy();
  });

  it("FightResultHost: compact mode without own data opens the full window", async () => {
    setSetting("combat.lightEndFight", true);
    const source = await mount(world({ character: null }));
    await act(async () => {
      source.set(world({ character: null, lastFightResult: result }));
    });
    expect(screen.queryByRole("region", { name: /Victoria/ })).toBeNull();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("FightResultHost: switching session with an old result does not reopen it", async () => {
    setSetting("combat.lightEndFight", false);
    const source = await mount(world());
    await act(async () => {
      source.set(world({ lastFightResult: result }));
    });
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(
      screen.getAllByRole("button", { name: "Cerrar" }).at(-1) as HTMLElement,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    // Otra sesión que ya trae un resultado: no se abre.
    await act(async () => {
      source.set({
        ...world({ lastFightResult: result }),
        sessionId: "second",
      });
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    // Volver a la primera tampoco reabre el resultado ya visto.
    await act(async () => {
      source.set(world({ lastFightResult: result }));
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("FightOptionsButton: creatures checkbox changes the setting", async () => {
    await mount(world({ fight: placementFight as never }));
    fireEvent.click(
      screen.getByRole("button", { name: "Opciones del combate" }),
    );
    const box = screen.getByRole("checkbox", { name: "Modo criaturas" });
    expect(box.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(box);
    expect(
      screen
        .getByRole("checkbox", { name: "Modo criaturas" })
        .getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("FightOptionsButton: only the initiator can block spectators, after confirming (H74)", async () => {
    const fighter = (id: number, team: number) => ({
      id,
      team,
      kind: "player",
      summonedBy: null,
    });
    const fightOf = (spectators: boolean, ids: number[]) =>
      ({
        phase: "active",
        spectator: false,
        fighters: new Map(ids.map((id) => [id, fighter(id, 0)])),
        options: { lock: false, partyOnly: false, help: false, spectators },
      }) as never;
    const open = (): void => {
      fireEvent.click(
        screen.getByRole("button", { name: "Opciones del combate" }),
      );
    };
    // Un compañero que entró después no ve la casilla.
    const joined = await mount(world({ fight: fightOf(true, [9, 1]) }));
    open();
    expect(
      screen.queryByRole("checkbox", { name: "Bloquear espectadores" }),
    ).toBeNull();
    expect(joined.intents).toEqual([]);
    cleanup();
    // El iniciador la ve, y bloquear pide confirmación antes de mandar `fS`.
    const source = await mount(world({ fight: fightOf(true, [1, 9]) }));
    open();
    const box = screen.getByRole("checkbox", { name: "Bloquear espectadores" });
    expect(box.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(box);
    expect(source.intents).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Bloquear" }));
    expect(source.intents).toEqual([
      { type: "fightOption", option: "spectators" },
    ]);
    // Con los espectadores ya bloqueados, desmarcar no pregunta.
    await act(async () => {
      source.set(world({ fight: fightOf(false, [1, 9]) }));
    });
    const checked = screen.getByRole("checkbox", {
      name: "Bloquear espectadores",
    });
    expect(checked.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(checked);
    expect(source.intents).toHaveLength(2);
    expect(screen.queryByTestId("block-spectators-dialog")).toBeNull();
  });

  it("FightOptionsButton: the tactic entry toggles the mode and the fight end resets it", async () => {
    const fighting = world({ fight: placementFight as never });
    const source = await mount(fighting);
    // Sprint 54 (T7): el modo táctico es un botón cuadrado de la fila de pelea (interruptor).
    const box = (): HTMLElement =>
      screen.getByRole("button", { name: "Modo táctico" });
    expect(box().getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(box());
    expect(box().getAttribute("aria-pressed")).toBe("true");
    expect(isTacticMode(fighting.sessionId)).toBe(true);
    fireEvent.click(box());
    expect(isTacticMode(fighting.sessionId)).toBe(false);
    fireEvent.click(box());
    expect(isTacticMode(fighting.sessionId)).toBe(true);
    // Al acabar la pelea vuelve al mapa normal.
    await act(async () => {
      source.set(world());
    });
    expect(isTacticMode(fighting.sessionId)).toBe(false);
  });

  it("FightOptionsButton: the tactic mode resets at the fight end with the production wiring", async () => {
    // Como en `main.tsx`: el botón va en el hueco `options` de `ActiveFightHud`, que no pinta nada
    // fuera de pelea; el botón se desmonta al acabar la pelea y la pelea siguiente empieza sin el
    // modo táctico (pregunta 2 del sprint 34).
    const fight: FightState = {
      ...createFightState("1"),
      phase: "active",
    };
    const fighting = world({ fight });
    const source = fakeSource(fighting);
    render(
      <AppShell
        source={source}
        services={fakeServices()}
        world={<div />}
        hudFight={
          <ActiveFightHud
            lang={{}}
            assetsBaseUrl="dca://assets/"
            options={<FightOptionsButton />}
          />
        }
        fixedScale
      />,
    );
    await act(async () => {});
    fireEvent.click(screen.getByRole("button", { name: "Modo táctico" }));
    expect(isTacticMode(fighting.sessionId)).toBe(true);
    await act(async () => {
      source.set(world());
    });
    expect(isTacticMode(fighting.sessionId)).toBe(false);
  });

  it("FightOptionsButton: the grid square writes the display setting", async () => {
    const fight: FightState = {
      ...createFightState("1"),
      phase: "active",
    };
    await mount(world({ fight }));
    const grid = screen.getByRole("button", { name: "Rejilla" });
    const before = getSettings().display.showGrid;
    fireEvent.click(grid);
    expect(getSettings().display.showGrid).toBe(!before);
    fireEvent.click(grid);
    expect(getSettings().display.showGrid).toBe(before);
  });
});
