import {
  createInitialState,
  GUILD_RIGHTS,
  type GuildMember,
  type GuildState,
  type Intent,
  type IntentResult,
  type SessionState,
} from "@dc/game-core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ContextMenuProvider } from "../../src/components/ContextMenu";
import { memoryStore, WindowManager } from "../../src/components/Window";
import { GuildInviteDialog, GuildPanel } from "../../src/panels/guild";

function member(id: number, name: string, over: Partial<GuildMember> = {}) {
  const m: GuildMember = {
    id,
    name,
    level: 50,
    gfx: 71,
    rank: 2,
    xpGave: 0,
    xpPercent: 5,
    rights: 0,
    online: true,
    alignment: 0,
    hoursSinceLastLogin: 0,
    ...over,
  };
  return [id, m] as const;
}

const ME = 38;

function makeState(
  over: Partial<GuildState> = {},
  members: readonly (readonly [number, GuildMember])[] = [
    member(1, "Kerubim", { rank: 1, xpGave: 1820400, rights: 1 }),
    member(ME, "Aldebrand", { xpGave: 412800, xpPercent: 5 }),
    member(3, "Erasmia", { rank: 3, xpGave: 388120, xpPercent: 8 }),
    member(4, "Barbanegra", {
      rank: 4,
      xpGave: 254300,
      xpPercent: 3,
      online: false,
      hoursSinceLastLogin: 48,
    }),
  ],
): SessionState {
  const base = createInitialState("s1");
  return {
    ...base,
    phase: "world",
    character: {
      ...(base.character ?? ({} as NonNullable<SessionState["character"]>)),
      id: ME,
      name: "Aldebrand",
    },
    social: {
      ...base.social,
      guild: {
        name: "Los Jalatós",
        emblem: { bg: 1, bgColor: 0x2f6db0, symbol: 5, symbolColor: 0xffffff },
        myRights: GUILD_RIGHTS.INVITE,
        level: 12,
        xp: { min: 0, cur: 41250, max: 60000 },
        haveTenMembers: true,
        note: null,
        announce: { date: 0, author: "", text: "Traed pan" },
        members: new Map(members),
        boosts: null,
        farms: null,
        houses: null,
        collectors: null,
        collectorFights: new Map(),
        ...over,
      },
    },
  } as SessionState;
}

function mount(
  state: SessionState,
  onIntent: (i: Intent) => IntentResult = () => ({ ok: true }),
): void {
  render(
    <WindowManager store={memoryStore()}>
      <ContextMenuProvider>
        <GuildPanel
          state={state}
          onIntent={onIntent}
          classNameOf={(id) => `Clase ${id}`}
          ranks={[
            { id: 1, name: "Líder", order: 1 },
            { id: 2, name: "Mano derecha", order: 2 },
            { id: 3, name: "Tesorero", order: 3 },
            { id: 4, name: "Protector", order: 4 },
          ]}
          onClose={() => {}}
        />
      </ContextMenuProvider>
    </WindowManager>,
  );
}

function names(): string[] {
  return screen.getAllByTestId("guild-row").map(
    (row) =>
      within(row)
        .getAllByText(/./)
        .find((el) => el.tagName === "B")?.textContent ?? "",
  );
}

describe("GuildPanel", () => {
  it("GuildPanel sorts members by column", () => {
    mount(makeState());
    // Orden por defecto: conectados primero y por rango.
    expect(names()).toEqual([
      "Kerubim",
      "Aldebrand (tú)",
      "Erasmia",
      "Barbanegra",
    ]);
    const xp = screen.getByRole("button", { name: "XP dada" });
    fireEvent.click(xp);
    expect(xp.getAttribute("data-sort")).toBe("descending");
    expect(names()).toEqual([
      "Kerubim",
      "Aldebrand (tú)",
      "Erasmia",
      "Barbanegra",
    ]);
    fireEvent.click(xp);
    expect(xp.getAttribute("data-sort")).toBe("ascending");
    expect(names()).toEqual([
      "Barbanegra",
      "Erasmia",
      "Aldebrand (tú)",
      "Kerubim",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Personaje" }));
    expect(names()).toEqual([
      "Aldebrand (tú)",
      "Barbanegra",
      "Erasmia",
      "Kerubim",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "% XP" }));
    expect(names()).toEqual([
      "Erasmia",
      "Kerubim",
      "Aldebrand (tú)",
      "Barbanegra",
    ]);
  });

  it("GuildPanel hides kick without right", async () => {
    mount(makeState());
    fireEvent.click(
      screen.getByRole("button", { name: "Acciones sobre Erasmia" }),
    );
    expect(
      await screen.findByRole("menuitem", { name: "Ver rango y derechos" }),
    ).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: "Expulsar" })).toBeNull();
  });

  it("GuildPanel shows kick with right and sends it after confirming", async () => {
    const onIntent = vi.fn((_i: Intent) => ({ ok: true }) as IntentResult);
    mount(makeState({ myRights: GUILD_RIGHTS.BAN }), onIntent);
    fireEvent.click(
      screen.getByRole("button", { name: "Acciones sobre Erasmia" }),
    );
    fireEvent.click(await screen.findByRole("menuitem", { name: "Expulsar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Expulsar" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "kickFromGuild",
      name: "Erasmia",
    });
    // Tras expulsar se vuelve a pedir la lista de miembros.
    expect(
      onIntent.mock.calls.filter(
        ([i]) =>
          (i as Intent).type === "requestGuildInfo" &&
          (i as { section: string }).section === "M",
      ).length,
    ).toBe(2);
  });

  it("GuildPanel asks for its sections once on open", () => {
    const onIntent = vi.fn((_i: Intent) => ({ ok: true }) as IntentResult);
    mount(makeState(), onIntent);
    expect(
      onIntent.mock.calls.map(([i]) => (i as { section: string }).section),
    ).toEqual(["G", "M", "I"]);
  });

  it("GuildPanel shows header chips and highlights my row", () => {
    mount(makeState());
    expect(screen.getByText("4 miembros · 3 conectados")).toBeTruthy();
    expect(screen.getByText("Tu rango: Mano derecha")).toBeTruthy();
    expect(screen.getByText("Das el 5 % de tu XP")).toBeTruthy();
    expect(screen.getByText("41.250 / 60.000 XP")).toBeTruthy();
    const mine = screen
      .getAllByTestId("guild-row")
      .filter((r) => r.hasAttribute("data-me"));
    expect(mine).toHaveLength(1);
  });

  it("GuildPanel shows the empty state without a guild", () => {
    const base = createInitialState("s1");
    mount({ ...base, phase: "world" } as SessionState);
    expect(screen.getByText("No perteneces a ningún gremio")).toBeTruthy();
  });

  it("GuildPanel shows loading until members arrive", () => {
    mount(makeState({ members: null }));
    expect(screen.getAllByRole("status").length).toBeGreaterThan(0);
    expect(screen.queryByTestId("guild-members")).toBeNull();
  });

  it("GuildPanel greys the message edit without right", () => {
    mount(makeState());
    const edit = screen.getByRole("button", {
      name: "Editar el mensaje del gremio",
    });
    expect(edit.getAttribute("aria-disabled")).toBe("true");
  });

  it("GuildPanel edits the announce with right", () => {
    const onIntent = vi.fn((_i: Intent) => ({ ok: true }) as IntentResult);
    mount(makeState({ myRights: GUILD_RIGHTS.EDIT_INFOS }), onIntent);
    fireEvent.click(
      screen.getByRole("button", { name: "Editar el mensaje del gremio" }),
    );
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Hola" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "editGuildAnnounce",
      text: "Hola",
    });
  });

  it("GuildPanel locks the rights of the leader", () => {
    mount(makeState({ myRights: 1 }));
    fireEvent.click(screen.getByRole("tab", { name: "Rangos y derechos" }));
    fireEvent.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: /Líder/,
      }),
    );
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes.length).toBe(16);
    expect(boxes.every((b) => b.getAttribute("aria-checked") === "true")).toBe(
      true,
    );
    expect(
      screen.getByText("El líder tiene siempre todos los derechos."),
    ).toBeTruthy();
  });
});

describe("GuildPanel boosts (H61)", () => {
  const boosts = {
    base: 1200,
    level: 12,
    pods: 1000,
    prospecting: 500,
    wisdom: 40,
    collectorsMax: 2,
    capital: 6,
    spells: [
      { id: 452, level: 0 },
      { id: 451, level: 5 },
    ],
  };

  it("GuildPanel asks gIB on the boosts tab and spends points with the right", async () => {
    const user = userEvent.setup();
    const onIntent = vi.fn((_i: Intent) => ({ ok: true }) as IntentResult);
    mount(makeState({ myRights: GUILD_RIGHTS.BOOST, boosts }), onIntent);
    await user.click(screen.getByRole("tab", { name: "Mejoras" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "requestGuildInfo",
      section: "B",
    });
    expect(screen.getByTestId("guild-boost-points").textContent).toBe(
      "Puntos de mejora: 6",
    );
    await user.click(screen.getByRole("button", { name: "Mejorar Pods" }));
    expect(onIntent).toHaveBeenLastCalledWith({ type: "guildBoost", key: "o" });
    // Prospección está al máximo (500) y un recaudador cuesta 10: no mandan nada.
    onIntent.mockClear();
    await user.click(
      screen.getByRole("button", { name: "Mejorar Prospección" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Mejorar Recaudadores" }),
    );
    expect(onIntent).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole("button", { name: "Mejorar Hechizo 452" }),
    );
    expect(onIntent).toHaveBeenLastCalledWith({
      type: "guildBoostSpell",
      spellId: 452,
    });
    const spells = screen.getAllByTestId("guild-boost-spell");
    expect(spells.map((row) => row.getAttribute("data-level"))).toEqual([
      "5",
      "0",
    ]);
  });

  it("GuildPanel shows boosts read-only without the right", async () => {
    const user = userEvent.setup();
    mount(makeState({ myRights: GUILD_RIGHTS.INVITE, boosts }));
    await user.click(screen.getByRole("tab", { name: "Mejoras" }));
    expect(screen.getAllByTestId("guild-boost")).toHaveLength(4);
    expect(screen.queryByRole("button", { name: /^Mejorar/ })).toBeNull();
    expect(
      screen.getByText(
        "Para gastar puntos hace falta el derecho «Gestionar las mejoras»",
      ),
    ).toBeTruthy();
  });
});

describe("GuildInviteDialog", () => {
  it("GuildInviteDialog accepts and refuses", () => {
    const onIntent = vi.fn((_i: Intent) => ({ ok: true }) as IntentResult);
    const base = makeState();
    const state = {
      ...base,
      social: {
        ...base.social,
        guildInvite: {
          fromId: 9,
          fromName: "<b>Kerubim</b>",
          guildName: "Los Jalatós",
        },
      },
    } as SessionState;
    render(<GuildInviteDialog state={state} onIntent={onIntent} />);
    expect(screen.getByText(/<b>Kerubim<\/b> te invita/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));
    expect(onIntent).toHaveBeenCalledWith({ type: "acceptGuildInvite" });
    fireEvent.click(screen.getByRole("button", { name: "Rechazar" }));
    expect(onIntent).toHaveBeenCalledWith({ type: "refuseGuildInvite" });
  });
});
