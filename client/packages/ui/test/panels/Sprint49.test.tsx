import {
  createInitialState,
  GUILD_RIGHTS,
  type GuildMember,
  type GuildState,
  type Intent,
  type IntentResult,
  type MountView,
  type SessionState,
  type SpellDetail,
} from "@dc/game-core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

import { ContextMenuProvider } from "../../src/components/ContextMenu";
import { memoryStore, WindowManager } from "../../src/components/Window";
import { GuildPanel } from "../../src/panels/guild";
import { HouseGuildRights } from "../../src/panels/house/HouseGuildRights";
import { MountAncestorsWindow } from "../../src/panels/mount/MountAncestorsWindow";
import { ParkWindow } from "../../src/panels/park";

const ME = 38;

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

function guildState(over: Partial<GuildState> = {}): SessionState {
  const base = createInitialState("s1");
  return {
    ...base,
    phase: "world",
    character: {
      ...(base.character ?? ({} as NonNullable<SessionState["character"]>)),
      id: ME,
      name: "Dcuno",
    },
    social: {
      ...base.social,
      guild: {
        name: "Jajajaja",
        emblem: { bg: 7, bgColor: 0x2f6db0, symbol: 11, symbolColor: 0 },
        myRights: 1,
        level: 10,
        xp: { min: 0, cur: 0, max: 100 },
        haveTenMembers: false,
        note: null,
        announce: null,
        members: new Map([
          member(ME, "Dcuno", { rank: 1, rights: 1 }),
          member(39, "Dcdos", { rank: 2, xpPercent: 5 }),
        ]),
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

function wrap(node: ReactElement): void {
  render(
    <WindowManager store={memoryStore()}>
      <ContextMenuProvider>{node}</ContextMenuProvider>
    </WindowManager>,
  );
}

const ok = (): IntentResult => ({ ok: true });

const COLLECTOR = {
  id: -10000,
  nameId1: 24,
  nameId2: 5,
  placedBy: "Dcuno",
  placedAt: 0,
  lastHarvester: "",
  lastHarvestAt: -1,
  nextHarvestAt: 0,
  mapId: 10298,
  x: -1,
  y: 2,
  state: 1,
  timer: 45000,
  timerInit: 45000,
  seats: 7,
};

describe("sprint 49: pestañas del gremio", () => {
  it("defends a waiting collector and shows the countdown and the sides", () => {
    const onIntent = vi.fn<(i: Intent) => IntentResult>(ok);
    wrap(
      <GuildPanel
        state={guildState({
          collectors: {
            current: 1,
            max: 1,
            cost: 1100,
            list: [COLLECTOR],
            receivedAt: 1000,
          },
          collectorFights: new Map([
            [
              -10000,
              {
                attackers: [{ id: 39, name: "Dcdos", level: 12 }],
                defenders: [],
              },
            ],
          ]),
        })}
        onIntent={onIntent}
        collectorName={() => "Ruti Malo"}
        tabRequest={{ tab: "collectors", seq: 1 }}
        now={() => 11_000}
        onClose={() => {}}
      />,
    );
    const card = screen.getByTestId("guild-collector");
    expect(within(card).getByText("Ruti Malo")).toBeTruthy();
    expect(screen.getByTestId("guild-collector-timer").textContent).toBe(
      "La pelea empieza en 0:35",
    );
    expect(
      within(screen.getByTestId("guild-collector-attackers")).getByText(
        "Dcdos, nivel 12",
      ),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Defender" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "defendCollector",
      collectorId: -10000,
      join: true,
    });
    expect(onIntent).toHaveBeenCalledWith({
      type: "requestGuildInfo",
      section: "T",
    });
  });

  it("asks before removing an idle collector", () => {
    const onIntent = vi.fn<(i: Intent) => IntentResult>(ok);
    wrap(
      <GuildPanel
        state={guildState({
          collectors: {
            current: 1,
            max: 1,
            cost: 1100,
            list: [{ ...COLLECTOR, state: 0 }],
            receivedAt: 0,
          },
        })}
        onIntent={onIntent}
        tabRequest={{ tab: "collectors", seq: 1 }}
        onClose={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Retirar" }));
    const dialog = screen.getByRole("dialog", {
      name: "Retirar el recaudador",
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Retirar" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "removeCollector",
      collectorId: -10000,
    });
  });

  it("sprint 53 (H84): hires a collector after the cost confirmation", () => {
    const onIntent = vi.fn<(i: Intent) => IntentResult>(ok);
    const base = guildState({
      collectors: { current: 0, max: 2, cost: 1100, list: [], receivedAt: 0 },
    });
    const withKamas = (kamas: number): SessionState => ({
      ...base,
      inventory: { ...base.inventory, kamas },
    });
    const { unmount } = render(
      <WindowManager store={memoryStore()}>
        <ContextMenuProvider>
          <GuildPanel
            state={withKamas(500)}
            onIntent={onIntent}
            tabRequest={{ tab: "collectors", seq: 1 }}
            onClose={() => {}}
          />
        </ContextMenuProvider>
      </WindowManager>,
    );
    // Sin kamas: aviso de error y nada que mandar (`TaxCollectorsViewer.as:51-78`).
    fireEvent.click(
      screen.getByRole("button", { name: "Poner un recaudador" }),
    );
    expect(
      screen.getByText("No tienes suficientes kamas para poner un recaudador."),
    ).toBeTruthy();
    expect(onIntent).not.toHaveBeenCalledWith({ type: "placeCollector" });
    unmount();
    wrap(
      <GuildPanel
        state={withKamas(5000)}
        onIntent={onIntent}
        tabRequest={{ tab: "collectors", seq: 1 }}
        onClose={() => {}}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Poner un recaudador" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Poner un recaudador" });
    expect(dialog.textContent).toContain("1.100 kamas");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Poner un recaudador" }),
    );
    expect(onIntent).toHaveBeenCalledWith({ type: "placeCollector" });
  });

  it("sprint 53 (H84): the hire button is off without the right or without room", () => {
    const base = guildState({
      collectors: { current: 2, max: 2, cost: 1100, list: [], receivedAt: 0 },
    });
    wrap(
      <GuildPanel
        state={base}
        onIntent={vi.fn<(i: Intent) => IntentResult>(ok)}
        tabRequest={{ tab: "collectors", seq: 1 }}
        onClose={() => {}}
      />,
    );
    const button = screen.getByRole("button", { name: "Poner un recaudador" });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(button);
    expect(
      screen.queryByRole("dialog", { name: "Poner un recaudador" }),
    ).toBeNull();
  });

  it("lists farms and houses and teleports with Ir", () => {
    const onIntent = vi.fn<(i: Intent) => IntentResult>(ok);
    const state = guildState({
      farms: {
        max: 1,
        farms: [
          {
            mapId: 4216,
            size: 3,
            maxObjects: 3,
            mounts: "10,Pony,Dcuno",
            herd: [{ model: 10, name: "Pony", owner: "Dcuno" }],
          },
        ],
      },
      houses: [
        { id: 641, owner: "Dctest1", x: 6, y: -18, rights: 426 },
        { id: 642, owner: "Otro", x: 1, y: 1, rights: 2 },
      ],
    });
    const { rerender } = render(
      <WindowManager store={memoryStore()}>
        <ContextMenuProvider>
          <GuildPanel
            state={state}
            onIntent={onIntent}
            mapInfo={() => ({ zone: "Amakna (Cercado)", x: -33, y: -60 })}
            mountModelName={() => "Dragopavo almendrado"}
            houseName={() => "Casa pequeña de Astrub"}
            tabRequest={{ tab: "farms", seq: 1 }}
            onClose={() => {}}
          />
        </ContextMenuProvider>
      </WindowManager>,
    );
    const farm = screen.getByTestId("guild-farm");
    expect(within(farm).getByText("Amakna (Cercado)")).toBeTruthy();
    expect(within(farm).getByText("Dragopavo almendrado")).toBeTruthy();
    fireEvent.click(within(farm).getByRole("button", { name: "Ir" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "teleportGuildFarm",
      mapId: 4216,
    });
    rerender(
      <WindowManager store={memoryStore()}>
        <ContextMenuProvider>
          <GuildPanel
            state={state}
            onIntent={onIntent}
            houseName={() => "Casa pequeña de Astrub"}
            tabRequest={{ tab: "houses", seq: 2 }}
            onClose={() => {}}
          />
        </ContextMenuProvider>
      </WindowManager>,
    );
    const [own, other] = screen.getAllByTestId("guild-house");
    expect(within(own as HTMLElement).getByText(/Teletransporte/)).toBeTruthy();
    fireEvent.click(
      within(own as HTMLElement).getByRole("button", { name: "Ir" }),
    );
    expect(onIntent).toHaveBeenCalledWith({
      type: "teleportGuildHouse",
      houseId: 641,
    });
    // Sin el derecho de teletransporte no hay botón (`GuildHousesViewer.as:59`).
    expect(within(other as HTMLElement).queryByRole("button")).toBeNull();
  });

  it("saves rank, XP and rights of a member in one gP", () => {
    const onIntent = vi.fn<(i: Intent) => IntentResult>(ok);
    wrap(
      <GuildPanel
        state={guildState()}
        onIntent={onIntent}
        ranks={[
          { id: 1, name: "Líder", order: 1 },
          { id: 2, name: "Mano derecha", order: 2 },
          { id: 3, name: "Tesorero", order: 3 },
        ]}
        tabRequest={{ tab: "rights", seq: 1 }}
        onClose={() => {}}
      />,
    );
    fireEvent.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: /Mano derecha/,
      }),
    );
    const sheet = screen.getByTestId("guild-member-sheet");
    fireEvent.change(within(sheet).getByLabelText("Rango"), {
      target: { value: "3" },
    });
    fireEvent.change(within(sheet).getByLabelText("XP otorgada al gremio"), {
      target: { value: "120" },
    });
    fireEvent.click(within(sheet).getByRole("checkbox", { name: /Invitar/ }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "setMemberProfile",
      id: 39,
      rank: 3,
      xpPercent: 90,
      rights: GUILD_RIGHTS.INVITE,
    });
  });

  it("asks before giving the leader rank", () => {
    const onIntent = vi.fn<(i: Intent) => IntentResult>(ok);
    wrap(
      <GuildPanel
        state={guildState()}
        onIntent={onIntent}
        ranks={[
          { id: 1, name: "Líder", order: 1 },
          { id: 2, name: "Mano derecha", order: 2 },
        ]}
        tabRequest={{ tab: "rights", seq: 1 }}
        onClose={() => {}}
      />,
    );
    fireEvent.click(
      within(screen.getByRole("listbox")).getByRole("option", {
        name: /Mano derecha/,
      }),
    );
    const sheet = screen.getByTestId("guild-member-sheet");
    fireEvent.change(within(sheet).getByLabelText("Rango"), {
      target: { value: "1" },
    });
    fireEvent.click(within(sheet).getByRole("button", { name: "Guardar" }));
    expect(onIntent).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: "setMemberProfile" }),
    );
    const dialog = screen.getByRole("dialog", {
      name: "Dar el rango de líder",
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Dar el liderazgo" }),
    );
    expect(onIntent).toHaveBeenCalledWith(
      expect.objectContaining({ type: "setMemberProfile", id: 39, rank: 1 }),
    );
  });

  it("opens the sheet of a collector spell (T4)", () => {
    const detail: SpellDetail = {
      id: 452,
      level: 1,
      description: "Cura a un aliado.",
      ap: 4,
      poMin: 1,
      poMax: 6,
      poModifiable: false,
      critical: 0,
      fail: 0,
      perTurn: 1,
      lineOnly: false,
      needLos: true,
      minLevel: 1,
      effects: ["Cura 10 PDV"],
      criticalEffects: [],
    };
    wrap(
      <GuildPanel
        state={guildState({
          boosts: {
            base: 1000,
            level: 10,
            pods: 1000,
            prospecting: 100,
            wisdom: 100,
            collectorsMax: 1,
            capital: 0,
            spells: [{ id: 452, level: 1 }],
          },
        })}
        onIntent={ok}
        spellName={() => "Ayuda"}
        spellDetail={(id, level) => (id === 452 && level === 1 ? detail : null)}
        tabRequest={{ tab: "boosts", seq: 1 }}
        onClose={() => {}}
      />,
    );
    fireEvent.click(screen.getByTestId("guild-boost-spell-sheet"));
    const sheet = screen.getByTestId("spell-sheet");
    expect(within(sheet).getByText("Cura a un aliado.")).toBeTruthy();
    expect(within(sheet).getByText("Cura 10 PDV")).toBeTruthy();
    // Sin puntos el «+» se queda gris (decisión 49-1).
    const plus = screen.getByRole("button", { name: "Mejorar Ayuda" });
    expect(plus.getAttribute("aria-disabled")).toBe("true");
  });
});

describe("sprint 49: casa de gremio, árbol y certificados", () => {
  it("asks the state on open, shares and sends the rights sum", () => {
    const onIntent = vi.fn<(i: Intent) => IntentResult>(ok);
    const guild = guildState().social.guild as GuildState;
    const onClose = vi.fn();
    const { rerender } = render(
      <WindowManager store={memoryStore()}>
        <HouseGuildRights
          house={{ houseId: 641, name: "Casa pequeña", own: true, share: null }}
          guild={guild}
          onIntent={onIntent}
          onClose={onClose}
        />
      </WindowManager>,
    );
    expect(onIntent).toHaveBeenCalledWith({ type: "houseGuild", op: "state" });
    rerender(
      <WindowManager store={memoryStore()}>
        <HouseGuildRights
          house={{
            houseId: 641,
            name: "Casa pequeña",
            own: true,
            share: { houseId: 641, guild: null },
          }}
          guild={guild}
          onIntent={onIntent}
          onClose={onClose}
        />
      </WindowManager>,
    );
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "Compartir esta casa con mi gremio",
      }),
    );
    expect(onIntent).toHaveBeenCalledWith({ type: "houseGuild", op: "share" });
    rerender(
      <WindowManager store={memoryStore()}>
        <HouseGuildRights
          house={{
            houseId: 641,
            name: "Casa pequeña",
            own: true,
            share: {
              houseId: 641,
              guild: { name: "Jajajaja", emblem: null, rights: 2 },
            },
          }}
          guild={guild}
          onIntent={onIntent}
          onClose={onClose}
        />
      </WindowManager>,
    );
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "Autorizar la teleportación de los miembros del gremio a la casa",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "houseGuild",
      op: "rights",
      rights: 2 | 128,
    });
    expect(onClose).toHaveBeenCalled();
  });

  it("draws the 14 ancestors and the mount", () => {
    const unknown = { model: null, raceName: null, raceColors: null };
    const mount = {
      name: "Pony",
      raceName: "Dragopavo almendrado",
      raceColors: [1, 2, 3],
      ancestors: [
        { model: 10, raceName: "Dragopavo almendrado", raceColors: [1, 2, 3] },
        ...Array.from({ length: 13 }, () => unknown),
      ],
    } as unknown as MountView;
    render(
      <WindowManager store={memoryStore()}>
        <MountAncestorsWindow mount={mount} onClose={() => {}} />
      </WindowManager>,
    );
    const slots = screen.getAllByTestId("mount-ancestor");
    expect(slots).toHaveLength(15);
    expect(slots.filter((s) => s.dataset.known !== undefined)).toHaveLength(2);
    expect(screen.getAllByText("Desconocido")).toHaveLength(13);
  });

  it("shows level and sex of a described certificate and asks for it on pick", () => {
    const onPick = vi.fn();
    render(
      <WindowManager store={memoryStore()}>
        <ParkWindow
          view={
            {
              open: true,
              mapId: 4216,
              owner: 0,
              ownership: "guild",
              guild: { name: "Jajajaja", emblem: null },
              equipped: null,
              stable: [],
              paddock: [],
              occupancy: { used: 0, capacity: 3 },
              saleDialog: null,
            } as unknown as Parameters<typeof ParkWindow>[0]["view"]
          }
          certificates={[
            {
              guid: 9,
              name: "Certificado de dragopavo",
              mount: {
                level: 4,
                sex: "female",
                raceName: "Dragopavo almendrado",
                raceColors: [1, 2, 3],
              },
            },
          ]}
          onMoveStable={() => {}}
          onMovePark={() => {}}
          onPickCertificate={onPick}
          onClose={() => {}}
        />
      </WindowManager>,
    );
    expect(screen.getByTestId("park-certificate-mount").textContent).toBe(
      "♀ · nivel 4",
    );
    fireEvent.click(screen.getByText("Certificado de dragopavo"));
    expect(onPick).toHaveBeenCalledWith(9);
  });
});
