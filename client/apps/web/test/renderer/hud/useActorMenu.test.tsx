// @vitest-environment jsdom
import type { Actor, Intent, SessionState } from "@dc/game-core";
import { ContextMenuProvider } from "@dc/ui";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { type ReactElement, useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useActorMenu } from "../../../src/renderer/hud/useActorMenu";
import { stateWith } from "../shell/harness";

afterEach(cleanup);

const actor = {
  id: 7,
  cell: 120,
  dir: 1,
  kind: "player",
  wire: { id: 7, type: "player", name: "Dcdos", cell: 120 },
} as unknown as Actor;

function world(sessionId: string): SessionState {
  return {
    ...stateWith("world", {}, { actors: new Map([[7, actor]]) }),
    sessionId,
    character: { id: 1, name: "Dcuno" } as SessionState["character"],
  };
}

function Probe({
  getState,
  run,
  scope,
}: {
  getState: () => SessionState;
  run: (intent: Intent) => { ok: true };
  scope: string;
}): ReactElement {
  const open = useActorMenu({ getState, getLang: () => ({}), run }, scope);
  // biome-ignore lint/correctness/useExhaustiveDependencies: se abre una sola vez
  useEffect(() => {
    open(7, 10, 10);
  }, []);
  return <div />;
}

describe("useActorMenu", () => {
  it("useActorMenu: closes when the scope (map or session) changes", async () => {
    const run = vi.fn(() => ({ ok: true as const }));
    const state = world("a");
    const view = (scope: string) => (
      <ContextMenuProvider>
        <Probe getState={() => state} run={run} scope={scope} />
      </ContextMenuProvider>
    );
    const { rerender } = render(view("a:1"));
    await screen.findByRole("menu");
    rerender(view("a:2"));
    await vi.waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  });

  it("useActorMenu: drops an entry chosen after the active session changed", async () => {
    const run = vi.fn(() => ({ ok: true as const }));
    let active = world("a");
    render(
      <ContextMenuProvider>
        <Probe getState={() => active} run={run} scope="a:1" />
      </ContextMenuProvider>,
    );
    await screen.findByRole("menu");
    // La sesión activa cambia entre la apertura y el clic (antes de que el efecto cierre el menú).
    active = world("b");
    await act(async () => {
      fireEvent.click(screen.getByText("Invitar al grupo"));
    });
    expect(run).not.toHaveBeenCalled();
  });

  const withGuild = (myRights: number): SessionState => {
    const base = world("a");
    return {
      ...base,
      social: {
        ...base.social,
        guild: { name: "G", myRights, members: null } as NonNullable<
          SessionState["social"]["guild"]
        >,
      },
    };
  };
  const openMenu = async (
    state: SessionState,
    run: (intent: Intent) => { ok: true },
  ) => {
    render(
      <ContextMenuProvider>
        <Probe getState={() => state} run={run} scope="a:1" />
      </ContextMenuProvider>,
    );
    await screen.findByRole("menu");
  };

  it("useActorMenu: shows the guild invite only with the invite right", async () => {
    await openMenu(
      withGuild(8),
      vi.fn(() => ({ ok: true as const })),
    );
    expect(screen.getByText("Invitar al gremio")).toBeTruthy();
    cleanup();
    await openMenu(
      withGuild(2),
      vi.fn(() => ({ ok: true as const })),
    );
    expect(screen.queryByText("Invitar al gremio")).toBeNull();
    expect(screen.getAllByText("Intercambiar")).toHaveLength(1);
  });

  it("useActorMenu: add friend dispatches addFriend", async () => {
    const run = vi.fn(() => ({ ok: true as const }));
    await openMenu(world("a"), run);
    await act(async () => {
      fireEvent.click(screen.getByText("Añadir a amigos"));
    });
    expect(run).toHaveBeenCalledWith({ type: "addFriend", name: "Dcdos" });
  });
});
