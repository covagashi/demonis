import {
  createInitialState,
  type FriendEntry,
  type Intent,
  type IntentResult,
  type SessionState,
  type SocialState,
} from "@dc/game-core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { FriendsPanel } from "../../src/panels/friends";

function friend(
  account: string,
  over: Partial<FriendEntry> = {},
): [string, FriendEntry] {
  return [account, { account, online: false, ...over }];
}

function makeState(over: Partial<SocialState> = {}): SessionState {
  const base = createInitialState("s1");
  return {
    ...base,
    phase: "world",
    social: {
      ...base.social,
      loaded: { friends: true, enemies: true },
      ...over,
    },
  };
}

const ONLINE = { online: true, level: 92, classId: 7, sex: 1, gfx: 71 };

function mount(
  state: SessionState,
  onIntent: (i: Intent) => IntentResult = () => ({ ok: true }),
  extra: { onWhisper?: (name: string) => void } = {},
): void {
  render(
    <WindowManager store={memoryStore()}>
      <FriendsPanel
        state={state}
        onIntent={onIntent}
        classNameOf={(id) => `Clase ${id}`}
        onClose={() => {}}
        {...extra}
      />
    </WindowManager>,
  );
}

describe("FriendsPanel", () => {
  it("FriendsPanel splits online and offline", () => {
    mount(
      makeState({
        friends: new Map([
          friend("Ledelune"),
          friend("Erasmia", { ...ONLINE, name: "Erasmia" }),
          friend("Kerubim", { ...ONLINE, name: "Kerubim", level: null }),
        ]),
      }),
    );
    const rows = screen.getAllByTestId("friends-row");
    expect(rows.map((r) => r.hasAttribute("data-online"))).toEqual([
      true,
      true,
      false,
    ]);
    expect(within(rows[0] as HTMLElement).getByText("Erasmia")).toBeTruthy();
    expect(
      within(rows[0] as HTMLElement).getByText("Clase 7 · nivel 92"),
    ).toBeTruthy();
    expect(within(rows[1] as HTMLElement).getByText(/nivel \?/)).toBeTruthy();
    expect(within(rows[2] as HTMLElement).getByText("Ledelune")).toBeTruthy();
    expect(
      within(rows[2] as HTMLElement).getByText("Desconectado"),
    ).toBeTruthy();
    expect(screen.getByText("2/3")).toBeTruthy();
  });

  it("FriendsPanel asks for both lists on open", () => {
    const onIntent = vi.fn(() => ({ ok: true }) as IntentResult);
    mount(makeState(), onIntent);
    expect(onIntent).toHaveBeenCalledWith({ type: "refreshFriends" });
    expect(onIntent).toHaveBeenCalledWith({ type: "refreshEnemies" });
  });

  it("FriendsPanel adds by name", () => {
    const onIntent = vi.fn(() => ({ ok: true }) as IntentResult);
    mount(makeState(), onIntent);
    const input = screen.getByRole("textbox", { name: "Nombre" });
    fireEvent.change(input, { target: { value: "Erasmia" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "addFriend",
      name: "Erasmia",
    });
    expect((input as HTMLInputElement).value).toBe("");
  });

  it("FriendsPanel adds by account with a star", () => {
    const onIntent = vi.fn(() => ({ ok: true }) as IntentResult);
    mount(makeState(), onIntent);
    fireEvent.change(screen.getByRole("textbox", { name: "Nombre" }), {
      target: { value: "*Vevolan" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Añadir" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "addFriendByAccount",
      account: "Vevolan",
    });
  });

  it("FriendsPanel shows loading, empty and error states", () => {
    mount(makeState({ loaded: { friends: false, enemies: false } }));
    expect(screen.getByText("Cargando la lista…")).toBeTruthy();
  });

  it("FriendsPanel shows the empty list", () => {
    mount(makeState());
    expect(screen.getByText("La lista está vacía.")).toBeTruthy();
  });

  it("FriendsPanel shows a server error banner", () => {
    mount(makeState({ lastError: { op: "add", side: "friend", code: "f" } }));
    expect(screen.getByRole("alert").textContent).toBe(
      "Ese jugador no está conectado o no existe",
    );
  });

  it("FriendsPanel removes, whispers and invites", () => {
    const onIntent = vi.fn(() => ({ ok: true }) as IntentResult);
    const onWhisper = vi.fn();
    mount(
      makeState({
        friends: new Map([friend("acc1", { ...ONLINE, name: "Erasmia" })]),
      }),
      onIntent,
      { onWhisper },
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Mensaje privado a Erasmia" }),
    );
    expect(onWhisper).toHaveBeenCalledWith("Erasmia");
    fireEvent.click(
      screen.getByRole("button", { name: "Invitar a Erasmia al grupo" }),
    );
    expect(onIntent).toHaveBeenCalledWith({
      type: "partyInvite",
      name: "Erasmia",
    });
    fireEvent.click(screen.getByRole("button", { name: "Quitar a Erasmia" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "removeFriend",
      account: "acc1",
    });
  });

  it("FriendsPanel toggles connection notices", () => {
    const onIntent = vi.fn(() => ({ ok: true }) as IntentResult);
    mount(makeState(), onIntent);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(onIntent).toHaveBeenCalledWith({
      type: "setFriendNotify",
      on: true,
    });
  });

  function renderPanel(
    state: SessionState,
    onIntent: (i: Intent) => IntentResult,
  ) {
    const tree = (st: SessionState) => (
      <WindowManager store={memoryStore()}>
        <FriendsPanel state={st} onIntent={onIntent} onClose={() => {}} />
      </WindowManager>
    );
    const view = render(tree(state));
    return (next: SessionState) => view.rerender(tree(next));
  }

  it("FriendsPanel adds an enemy by account and resyncs once with iL", () => {
    const onIntent = vi.fn(() => ({ ok: true }) as IntentResult);
    const update = renderPanel(makeState(), onIntent);
    fireEvent.click(screen.getByRole("tab", { name: /Enemigos/ }));
    fireEvent.change(screen.getByRole("textbox", { name: "Nombre" }), {
      target: { value: "*Cuenta" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Añadir" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "addEnemyByAccount",
      account: "Cuenta",
    });
    onIntent.mockClear();
    // Llega `iAK` con el login de la cuenta: se pide `iL` una sola vez.
    const withEnemy = makeState({
      enemies: new Map([friend("login", { ...ONLINE, name: "Mala" })]),
    });
    update(withEnemy);
    expect(onIntent).toHaveBeenCalledTimes(1);
    expect(onIntent).toHaveBeenCalledWith({ type: "refreshEnemies" });
    // La respuesta de `iL` trae otra lista y no vuelve a pedirla.
    update(
      makeState({
        enemies: new Map([friend("Seudo", { ...ONLINE, name: "Mala" })]),
      }),
    );
    expect(onIntent).toHaveBeenCalledTimes(1);
  });

  it("FriendsPanel shows FDEf of an enemy operation in the Enemies tab", () => {
    const onIntent = vi.fn(() => ({ ok: true }) as IntentResult);
    const update = renderPanel(makeState(), onIntent);
    fireEvent.click(screen.getByRole("tab", { name: /Enemigos/ }));
    fireEvent.change(screen.getByRole("textbox", { name: "Nombre" }), {
      target: { value: "Nadie" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Añadir" }));
    update(
      makeState({ lastError: { op: "remove", side: "friend", code: "f" } }),
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "Ese jugador no está conectado o no existe",
    );
  });
});
