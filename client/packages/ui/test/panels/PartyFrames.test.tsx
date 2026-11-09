import type { PartyMember, PartyState } from "@dc/game-core";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ContextMenuProvider } from "../../src/components/ContextMenu";
import { hpTone, PartyFrames, truncateName } from "../../src/panels/party";

const member = (
  id: number,
  name: string,
  cur = 100,
  max = 100,
): PartyMember => ({
  id,
  name,
  gfx: 10,
  colors: [-1, -1, -1],
  accessories: ",,,,",
  hp: { cur, max },
  level: 12,
  initiative: 100,
  prospection: 100,
});

function party(over: Partial<PartyState> = {}): PartyState {
  return {
    leaderId: 1,
    leaderName: "Aeren",
    members: new Map([
      [1, member(1, "Aeren")],
      [2, member(2, "Vevolan", 40, 100)],
      [3, member(3, "NombreMuyLargoDeVerdad", 20, 100)],
    ]),
    invite: null,
    following: null,
    locations: [],
    ...over,
  };
}

const flush = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

function mount(
  state: PartyState | null,
  selfId = 1,
  extra: { inFight?: boolean; mapId?: number } = {},
) {
  const onIntent = vi.fn();
  const onWhisper = vi.fn();
  render(
    <ContextMenuProvider>
      <PartyFrames
        party={state}
        selfId={selfId}
        selfName={selfId === 1 ? "Aeren" : "Vevolan"}
        mapId={extra.mapId ?? 100}
        {...(extra.inFight === undefined ? {} : { inFight: extra.inFight })}
        onIntent={onIntent}
        onWhisper={onWhisper}
      />
    </ContextMenuProvider>,
  );
  return { onIntent, onWhisper };
}

async function openMenu(id: number): Promise<HTMLElement> {
  fireEvent.contextMenu(screen.getByTestId(`party-member-${id}`));
  await flush();
  return screen.getByRole("menu");
}

describe("PartyFrames", () => {
  it("PartyFrames shows leader crown", () => {
    mount(party());
    const leader = screen.getByTestId("party-member-1");
    expect(
      within(leader).getByRole("img", { name: "Jefe del grupo" }),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId("party-member-2")).queryByRole("img", {
        name: "Jefe del grupo",
      }),
    ).toBeNull();
  });

  it("PartyFrames renders invite card", () => {
    const base = party({
      leaderId: null,
      leaderName: null,
      members: new Map(),
      invite: { from: "Vevolan", to: "Aeren" },
    });
    const { onIntent } = mount(base);
    const card = screen.getByTestId("party-invite");
    expect(card.textContent).toContain(
      "Vevolan te invita a unirte a su grupo.",
    );
    fireEvent.click(within(card).getByRole("button", { name: "Aceptar" }));
    fireEvent.click(within(card).getByRole("button", { name: "Rechazar" }));
    expect(onIntent.mock.calls.map((c) => c[0])).toEqual([
      { type: "acceptParty" },
      { type: "refuseParty" },
    ]);
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("PartyFrames renders nothing without a group", () => {
    mount(null);
    expect(screen.queryByTestId("party-invite")).toBeNull();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("PartyFrames ignores an invite sent by me", () => {
    mount(
      party({
        leaderId: null,
        members: new Map(),
        invite: { from: "Aeren", to: "Vevolan" },
      }),
    );
    expect(screen.queryByTestId("party-invite")).toBeNull();
  });

  it("PartyFrames truncates names and colors the life bar", () => {
    mount(party());
    expect(truncateName("NombreMuyLargoDeVerdad")).toBe("NombreMuyLargo…");
    expect(screen.getByText("NombreMuyLargo…")).toBeTruthy();
    expect(hpTone(51, 100)).toBe("ok");
    expect(hpTone(50, 100)).toBe("warn");
    expect(hpTone(26, 100)).toBe("warn");
    expect(hpTone(25, 100)).toBe("low");
    const bars = screen.getAllByRole("progressbar");
    expect(
      bars.map((b) => b.firstElementChild?.getAttribute("data-tone")),
    ).toEqual(["ok", "warn", "low"]);
  });

  it("PartyFrames marks the followed member and dims members on another map", () => {
    mount(
      party({
        following: 2,
        locations: [
          { id: 2, name: "Vevolan", mapId: 100, x: 1, y: 2 },
          { id: 3, name: "Otro", mapId: 200, x: 4, y: -19 },
        ],
      }),
    );
    expect(
      within(screen.getByTestId("party-member-2")).getByRole("img", {
        name: "Lo sigues",
      }),
    ).toBeTruthy();
    expect(screen.getByTestId("party-member-3").hasAttribute("data-away")).toBe(
      true,
    );
    expect(screen.getByTestId("party-member-2").hasAttribute("data-away")).toBe(
      false,
    );
  });

  it("PartyFrames menu offers kick only to the leader", async () => {
    const leader = mount(party());
    const menu = await openMenu(2);
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((m) => m.textContent),
    ).toEqual([
      "Seguir",
      "Expulsar del grupo",
      "Que el grupo le siga",
      "Susurrar",
      "Localizar",
    ]);
    fireEvent.click(within(menu).getByText("Expulsar del grupo"));
    expect(leader.onIntent).toHaveBeenCalledWith({
      type: "kickFromParty",
      id: 2,
    });
  });

  it("PartyFrames menu follows, unfollows and whispers as a plain member", async () => {
    const { onIntent, onWhisper } = mount(party({ leaderId: 2, following: 3 }));
    let menu = await openMenu(3);
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((m) => m.textContent),
    ).toEqual(["Dejar de seguir", "Susurrar", "Localizar"]);
    fireEvent.click(within(menu).getByText("Dejar de seguir"));
    expect(onIntent).toHaveBeenCalledWith({
      type: "followMember",
      id: 3,
      on: false,
    });
    await flush();
    menu = await openMenu(2);
    fireEvent.click(within(menu).getByText("Seguir"));
    expect(onIntent).toHaveBeenCalledWith({
      type: "followMember",
      id: 2,
      on: true,
    });
    await flush();
    menu = await openMenu(2);
    fireEvent.click(within(menu).getByText("Susurrar"));
    expect(onWhisper).toHaveBeenCalledWith("Vevolan");
  });

  it("PartyFrames menu is reduced to whisper in a fight", async () => {
    mount(party(), 1, { inFight: true });
    const menu = await openMenu(2);
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map((m) => m.textContent),
    ).toEqual(["Susurrar"]);
  });
});
