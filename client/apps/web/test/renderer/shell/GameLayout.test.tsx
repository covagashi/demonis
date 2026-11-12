// @vitest-environment jsdom
import type { Actor, SessionState } from "@dc/game-core";
import { Window } from "@dc/ui";
import type { WorldEvent, WorldEventName, WorldView } from "@dc/world";
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ActiveBanner,
  ActiveHudLeft,
} from "../../../src/renderer/hud/ActiveHud";
import { ActiveWorld } from "../../../src/renderer/world/ActiveWorld";
import { fakeServices, fakeSource, renderShell, stateWith } from "./harness";

afterEach(cleanup);

/** Vista de mundo falsa: guarda los manejadores para disparar eventos a mano. */
function fakeView() {
  const handlers = new Map<WorldEventName, (e: WorldEvent) => void>();
  const view = {
    mount: async () => {},
    showSession: () => {},
    apply: () => {},
    sceneReady: async () => {},
    setGridVisible: () => {},
    setDaylight: () => {},
    setTacticMode: () => {},
    setFpsCap: () => {},
    setRenderScale: () => {},
    setDecorAnimations: () => {},
    setSpellEffects: () => {},
    setFightAnimations: () => {},
    showOverheads: () => {},
    setPaused: () => {},
    renderInfo: () => null,
    onActorAnimEvent: () => () => {},
    setActorOptions: () => {},
    flashCells: () => {},
    destroy: () => {},
    on(name: WorldEventName, cb: (e: WorldEvent) => void) {
      handlers.set(name, cb);
      return () => handlers.delete(name);
    },
  } as unknown as WorldView;
  return {
    view,
    emit(name: WorldEventName, e: Partial<WorldEvent>) {
      handlers.get(name)?.({
        cellId: 10,
        button: 0,
        shift: false,
        ctrl: false,
        screen: { x: 40, y: 50 },
        world: { x: 0, y: 0 },
        ...e,
      });
    },
  };
}

function playerActor(id: number, name: string): Actor {
  const wire = {
    id,
    cell: 120,
    dir: 1,
    raw: `raw${id}`,
    type: "player",
    name,
    classId: 1,
    titleId: null,
    titleParam: null,
    gfx: {
      main: { gfxId: 10, scaleX: 100, scaleY: 100 },
      followers: [],
      shape: "none",
      noFlip: false,
      allowGhost: true,
    },
    sex: 0,
    alignment: {
      index: 0,
      value: 0,
      grade: 0,
      levelPlusId: null,
      fallen: false,
    },
    colors: [null, null, null],
    accessories: [null, null, null, null, null],
    aura: 0,
    emote: "",
    emoteTimer: "",
    guild: null,
    speed: 0,
    mount: null,
    dead: false,
  };
  return {
    id,
    cell: 120,
    dir: 1,
    kind: "player",
    wire,
    addedSeq: 1,
    movement: null,
    anim: null,
  } as unknown as Actor;
}

function worldState(): SessionState {
  return stateWith(
    "world",
    {},
    {
      actors: new Map([[7, playerActor(7, "Dcdos")]]),
      character: { id: 1, name: "Dcuno" } as SessionState["character"],
    },
  );
}

async function mountGame(onWindowClose?: () => void) {
  const source = fakeSource(worldState());
  const fake = fakeView();
  const services = fakeServices();
  const result = await renderShell(
    source,
    services,
    <ActiveWorld
      assetsBaseUrl="dca://assets/"
      lang={services.lang}
      showPerf={false}
      host={{
        createView: () => fake.view,
        createLibrary: () =>
          ({ ready: async () => {}, setCacheBudget: () => {} }) as never,
        createSprites: null,
      }}
    />,
    {
      hudLeft: (
        <>
          <ActiveHudLeft lang={services.lang} />
          {onWindowClose === undefined ? null : (
            <Window
              id="test"
              title="Ventana"
              width={300}
              onClose={onWindowClose}
            >
              contenido
            </Window>
          )}
        </>
      ),
      hudBottom: <ActiveBanner lang={services.lang} />,
    },
  );
  // `WorldHost` crea la vista en un `setTimeout(0)`.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
  });
  // El chat sale plegado (sprint 54): se abre con el botón de la columna, como haría un jugador.
  // (El ajuste vive en el almacén global: si un test anterior lo dejó abierto, ya está abierto.)
  if (result.container.querySelector('[data-hud="chat"]') === null) {
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Chat" }));
    });
  }
  return { source, fake, ...result };
}

describe("GameLayout", () => {
  it("GameLayout: right click on player opens context menu", async () => {
    const { source, fake } = await mountGame();
    await act(async () => {
      fake.emit("actorClick", { actorId: 7, button: 2 });
    });
    const menu = await screen.findByRole("menu");
    expect(menu.textContent).toContain("Dcdos");
    const entries = Array.from(menu.querySelectorAll('[role="menuitem"]')).map(
      (el) => el.textContent ?? "",
    );
    expect(entries[0]).toContain("Mensaje privado");
    expect(entries[1]).toContain("Invitar al grupo");
    expect(entries[2]).toContain("Añadir a amigos");
    expect(entries[3]).toContain("Añadir a enemigos");
    expect(entries[4]).toContain("Intercambiar");
    // Ninguna entrada queda sin conectar: tras «Desafiar», «Informaciones» (sprint 52, `BW`).
    expect(entries).toHaveLength(7);
    expect(entries[6]).toContain("Informaciones");
    expect(entries.join(" ")).not.toContain("Disponible en");
    // Invitar al grupo despacha `partyInvite` por la sesión.
    await act(async () => {
      fireEvent.click(screen.getByText("Invitar al grupo"));
    });
    expect(source.intents).toContainEqual({
      type: "partyInvite",
      name: "Dcdos",
    });
  });

  it("GameLayout: left click on player does not open the menu", async () => {
    const { fake } = await mountGame();
    await act(async () => {
      fake.emit("actorClick", { actorId: 7, button: 0 });
    });
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("GameLayout: chat and banner mount in their slots with the session id", async () => {
    const { container } = await mountGame();
    const left = container.querySelector('[data-slot="hud-left"]');
    const bottom = container.querySelector('[data-slot="hud-bottom"]');
    expect(left?.querySelector("aside")).not.toBeNull();
    expect(bottom?.querySelector("section")?.getAttribute("data-session")).toBe(
      "main",
    );
  });

  it("GameLayout: whisper entry fills the chat input", async () => {
    const { fake } = await mountGame();
    await act(async () => {
      fake.emit("actorClick", { actorId: 7, button: 2 });
    });
    await act(async () => {
      fireEvent.click(await screen.findByText("Mensaje privado"));
    });
    const input = screen.getByRole("textbox", { name: /chat|mensaje/i });
    expect((input as HTMLInputElement).value).toBe("/w Dcdos ");
  });

  it("GameLayout: Esc closes the context menu, then the top window, then blurs the chat", async () => {
    const onClose = vi.fn();
    const { fake } = await mountGame(onClose);
    const input = screen.getByRole("textbox") as HTMLInputElement;
    input.focus();
    expect(document.activeElement).toBe(input);

    // 1. Con el menú abierto, `Esc` solo cierra el menú.
    await act(async () => {
      fake.emit("actorClick", { actorId: 7, button: 2 });
    });
    const menu = await screen.findByRole("menu");
    await act(async () => {
      fireEvent.keyDown(menu, { key: "Escape" });
    });
    await vi.waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(onClose).not.toHaveBeenCalled();

    // 2. Sin menú y con el foco en el chat, `Esc` cierra la ventana y deja el foco.
    input.focus();
    await act(async () => {
      fireEvent.keyDown(input, { key: "Escape" });
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(input);
    // 3. Sin ventana, `Esc` quita el foco del chat: el test siguiente.
  });

  it("GameLayout: Esc without windows blurs the chat input", async () => {
    await mountGame();
    const input = screen.getByRole("textbox") as HTMLInputElement;
    input.focus();
    await act(async () => {
      fireEvent.keyDown(input, { key: "Escape" });
    });
    expect(document.activeElement).not.toBe(input);
  });
});
