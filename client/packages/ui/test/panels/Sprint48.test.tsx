import {
  type CrafterBookView,
  createInitialState,
  type ExchangeState,
  type Intent,
  type IntentResult,
  type ItemInstance,
  type LangData,
  type SecureCraftState,
  type SessionState,
} from "@dc/game-core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ContextMenuProvider } from "../../src/components/ContextMenu";
import { memoryStore, WindowManager } from "../../src/components/Window";
import { CrafterBook } from "../../src/panels/crafters";
import { SecureCraftPanel } from "../../src/panels/secure-craft";

const LANG: LangData = {
  items: {
    I: {
      u: {
        "285": { n: "Harina de Trigo", t: 48, l: 1, g: 1, w: 1 },
        "289": { n: "Trigo", t: 48, l: 1, g: 2, w: 1 },
        "468": { n: "Pan de Amakna", t: 33, l: 1, g: 3, w: 1 },
      },
      t: { "48": { n: "Cereal", t: 9 }, "33": { n: "Pan", t: 6 } },
    },
  },
} as unknown as LangData;

const wrap = (node: React.ReactNode) =>
  render(
    <WindowManager store={memoryStore()}>
      <ContextMenuProvider>{node}</ContextMenuProvider>
    </WindowManager>,
  );

describe("CrafterBook (H39)", () => {
  const view: CrafterBookView = {
    jobs: [
      { id: 25, name: "Panadero" },
      { id: 27, name: "Sastre" },
    ],
    jobId: 25,
    rows: [
      {
        playerId: 38,
        name: "Dcuno",
        jobId: 25,
        jobName: "Panadero",
        level: 3,
        mapId: 900,
        inWorkshop: true,
        breed: 8,
        sex: 0,
        colors: [-1, -1, -1],
        accessories: "",
        notFree: true,
        freeIfFailed: false,
        resourcesNeeded: false,
        minSlots: 2,
        zone: "Amakna (Pueblo)",
        coords: { x: 3, y: 0 },
      },
    ],
  };

  it("lists crafters and opens the card with whisper and locate", () => {
    const onWhisper = vi.fn();
    const onLocate = vi.fn();
    const onPickJob = vi.fn();
    wrap(
      <CrafterBook
        view={view}
        onPickJob={onPickJob}
        onWhisper={onWhisper}
        onLocate={onLocate}
        onClose={() => undefined}
      />,
    );
    const rows = screen.getAllByTestId("crafter-row");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.textContent).toContain("Amakna (Pueblo)");
    fireEvent.click(rows[0] as HTMLElement);
    const card = screen.getByTestId("crafter-card");
    fireEvent.click(within(card).getByText("Mensaje privado"));
    expect(onWhisper).toHaveBeenCalledWith("Dcuno");
    fireEvent.click(within(card).getByText("Localizar"));
    expect(onLocate).toHaveBeenCalledWith({ x: 3, y: 0 });
    expect(onPickJob).not.toHaveBeenCalled();
  });

  it("asks for the first job when opened", () => {
    const onPickJob = vi.fn();
    wrap(
      <CrafterBook
        view={{ ...view, jobId: null, rows: [] }}
        onPickJob={onPickJob}
        onWhisper={() => undefined}
        onLocate={() => undefined}
        onClose={() => undefined}
      />,
    );
    expect(onPickJob).toHaveBeenCalledWith(25);
    expect(screen.getByRole("status").textContent).toContain(
      "no hay ningún artesano",
    );
  });
});

function item(guid: number, templateId: number, quantity = 1): ItemInstance {
  return {
    guid,
    templateId,
    quantity,
    position: -1,
    effects: [],
    rarity: { raw: 100, tier: 0 },
    raw: "",
  };
}

function secure(over: Partial<SecureCraftState> = {}): SecureCraftState {
  return {
    role: "client",
    slots: 2,
    skillId: 27,
    pay: { items: new Map(), kamas: 0 },
    payIfSuccess: { items: new Map(), kamas: 0 },
    coop: null,
    result: null,
    results: 0,
    ...over,
  };
}

function makeState(ex: ExchangeState | null): SessionState {
  const base = createInitialState("s1");
  const items = [item(729930, 285, 5), item(729932, 289, 5)];
  return {
    ...base,
    phase: "world",
    character: {
      id: 39,
      name: "Dcdos",
      level: 30,
      classId: 8,
      sex: 0,
      gfx: 80,
      colors: [-1, -1, -1],
      itemsWire: [],
      restrictions: 0,
    },
    inventory: {
      ...base.inventory,
      items: new Map(items.map((i) => [i.guid, i])),
      kamas: 993,
    },
    exchange: ex,
  };
}

function open(over: Partial<ExchangeState> = {}): ExchangeState {
  return {
    type: 13,
    peerId: 38,
    phase: "open",
    local: { items: new Map(), kamas: 0 },
    distant: { items: new Map(), kamas: 0 },
    ready: { local: false, distant: false },
    lastError: null,
    secureCraft: secure(),
    ...over,
  };
}

function mount(
  state: SessionState,
  onIntent: (i: Intent) => IntentResult = () => ({ ok: true }),
) {
  wrap(
    <SecureCraftPanel
      state={state}
      lang={LANG}
      onIntent={onIntent}
      onWhisper={() => undefined}
      skillName={() => "Hacer pan"}
    />,
  );
}

describe("SecureCraftPanel (H23)", () => {
  it("shows the incoming invitation of an artisan", () => {
    const onIntent = vi.fn(() => ({ ok: true }) as IntentResult);
    mount(
      makeState({
        ...open({ type: 13, phase: "requested", requestedBy: 38 }),
      }),
      onIntent,
    );
    expect(screen.getByText(/te invita a pasarte por su taller/)).toBeTruthy();
    fireEvent.click(screen.getByText("Aceptar"));
    expect(onIntent).toHaveBeenCalledWith({ type: "acceptTrade" });
  });

  it("client puts ingredients, pays and combines", () => {
    const onIntent = vi.fn(() => ({ ok: true }) as IntentResult);
    mount(
      makeState(
        open({
          local: {
            items: new Map([[729930, { qty: 1, rarity: 100 }]]),
            kamas: 0,
          },
        }),
      ),
      onIntent,
    );
    expect(
      screen.getByText("Competencia: Hacer pan · Casillas: 1 / 2"),
    ).toBeTruthy();
    fireEvent.click(screen.getByText("Combinar"));
    expect(onIntent).toHaveBeenCalledWith({ type: "toggleReady" });
    // Vista de pago: kamas del pago y un objeto de la bolsa a la barra elegida.
    fireEvent.click(screen.getByRole("button", { name: "Pago" }));
    const input = screen.getByLabelText("Kamas de «Pago»");
    fireEvent.change(input, { target: { value: "100" } });
    fireEvent.blur(input);
    expect(onIntent).toHaveBeenCalledWith({
      type: "payKamas",
      bar: 1,
      kamas: 100,
    });
    fireEvent.click(screen.getByTestId("secure-pay-2"));
    const bag = screen.getByRole("group", { name: /bolsa/i });
    fireEvent.click(within(bag).getAllByRole("button")[1] as HTMLElement);
    fireEvent.click(screen.getByRole("button", { name: "Ofrecer" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "payItem",
      bar: 2,
      add: true,
      guid: 729932,
      quantity: 1,
    });
  });

  it("artisan sees the pay read-only and the crafted result", () => {
    mount(
      makeState(
        open({
          type: 12,
          secureCraft: secure({
            role: "artisan",
            pay: { items: new Map(), kamas: 100 },
            coop: { guid: 1, templateId: 468, quantity: 1, effects: [] },
            result: { ok: true, templateId: 468, peer: "Dcdos", reason: null },
          }),
        }),
      ),
    );
    expect(screen.getByTestId("secure-result").textContent).toContain(
      "¡Has creado el objeto Pan de Amakna para Dcdos!",
    );
    fireEvent.click(screen.getByRole("button", { name: "Pago" }));
    expect(screen.getByTestId("secure-pay-1-kamas").textContent).toBe("100");
    expect(screen.queryByLabelText("Kamas de «Pago»")).toBeNull();
  });
});

describe("BankCraftWindow (H58)", () => {
  const view = {
    available: true,
    pending: false,
    blocked: false,
    notice: null,
    level: 3,
    slots: 2,
    recipes: [
      { template: 468, name: "Pan de Amakna", supported: true, cases: 2 },
      { template: 743, name: "Pan raro", supported: false, cases: 5 },
    ],
    bankStock: [{ template: 289, name: "Trigo", quantity: 7 }],
    result: null,
  };
  const ingredientsOf = (_t: number, count: number) => [
    {
      template: 285,
      name: "Harina de Trigo",
      need: count,
      bag: 23,
      bank: 0,
      enough: count <= 23,
    },
    {
      template: 311,
      name: "Agua",
      need: count,
      bag: 12,
      bank: 0,
      enough: count <= 12,
    },
  ];

  it("picks a recipe, sets the quantity and makes it", async () => {
    const { BankCraftWindow } = await import("../../src/panels/craft");
    const onMake = vi.fn();
    const onClassic = vi.fn();
    wrap(
      <BankCraftWindow
        view={view}
        title="Horno"
        ingredientsOf={ingredientsOf}
        onMake={onMake}
        onClassic={onClassic}
        onClose={() => undefined}
      />,
    );
    fireEvent.click(screen.getAllByTestId("bank-recipe")[0] as HTMLElement);
    expect(screen.getAllByTestId("bank-ingredient")).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("Cantidad"), {
      target: { value: "2" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Fabricar" }));
    expect(onMake).toHaveBeenCalledWith({
      template: 468,
      count: 2,
      signed: false,
    });
    // «Firmar» solo a nivel 100; receta no soportada: sin «Fabricar».
    expect(
      screen
        .getByRole("button", { name: "Firmar (niv. 100)" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
    fireEvent.click(screen.getAllByTestId("bank-recipe")[1] as HTMLElement);
    expect(screen.getByRole("status").textContent).toContain(
      "usa el taller clásico",
    );
    fireEvent.click(screen.getByRole("button", { name: "Taller clásico" }));
    expect(onClassic).toHaveBeenCalled();
  });
});

describe("ItemSheetWindow (H48)", () => {
  const SHEET_LANG = {
    lang: { NO_CONDITIONS: "Ninguna" },
    items: {
      I: {
        u: {
          "285": { n: "Harina de Trigo", t: 48, l: 1, w: 1, d: "Harina." },
          "311": { n: "Agua", t: 48, l: 1, w: 1 },
          "468": { n: "Pan de Amakna", t: 33, l: 1, w: 1, c: "" },
        },
        t: { "48": { n: "Cereal", t: 9 }, "33": { n: "Pan", t: 6 } },
      },
    },
    crafts: {
      CR: {
        "468": [
          [285, 1],
          [311, 1],
        ],
      },
    },
  } as unknown as LangData;

  it("shows the recipe and the recipes that use the item and links them", async () => {
    const { ItemSheetWindow } = await import("../../src/panels/item-sheet");
    const onOpen = vi.fn();
    wrap(
      <ItemSheetWindow
        target={{ templateId: 285 }}
        lang={SHEET_LANG}
        onOpen={onOpen}
        onClose={() => undefined}
      />,
    );
    expect(screen.getByTestId("item-sheet").textContent).toContain("Harina.");
    fireEvent.click(screen.getByRole("tab", { name: "Recetas asociadas" }));
    expect(screen.getByText("No es posible crear este objeto.")).toBeTruthy();
    const used = screen.getByTestId("item-sheet-used");
    fireEvent.click(within(used).getByText("Pan de Amakna"));
    expect(onOpen).toHaveBeenCalledWith(468);
  });

  it("opens from showItemSheet", async () => {
    const { showItemSheet, useItemSheet, closeItemSheet } = await import(
      "../../src/panels/item-sheet"
    );
    function Probe() {
      const open = useItemSheet();
      return <p data-testid="probe">{open?.target.templateId ?? "-"}</p>;
    }
    render(<Probe />);
    expect(screen.getByTestId("probe").textContent).toBe("-");
    const { act } = await import("@testing-library/react");
    act(() => showItemSheet({ templateId: 468 }));
    expect(screen.getByTestId("probe").textContent).toBe("468");
    act(() => closeItemSheet());
    expect(screen.getByTestId("probe").textContent).toBe("-");
  });
});

describe("DecraftWindow (H48)", () => {
  it("stages equipment and crushes it with one intent", async () => {
    const { DecraftWindow } = await import("../../src/panels/craft");
    const onIntent = vi.fn(() => ({ ok: true }) as IntentResult);
    const amulet = { ...item(730034, 39, 2) };
    const bread = item(1, 468, 3);
    wrap(
      <DecraftWindow
        view={
          {
            skillId: 181,
            slots: 8,
            result: null,
          } as unknown as import("@dc/game-core").CraftView
        }
        inventory={
          new Map([
            [730034, amulet],
            [1, bread],
          ])
        }
        lang={LANG}
        superTypeOf={(id) => (id === 39 ? 1 : 6)}
        onIntent={onIntent}
        onClose={() => undefined}
      />,
    );
    const bag = screen.getByTestId("decraft-bag");
    // Solo el equipamiento (el pan no sale).
    expect(within(bag).getAllByRole("button")).toHaveLength(1);
    fireEvent.click(within(bag).getAllByRole("button")[0] as HTMLElement);
    expect(screen.getByRole("status").textContent).toBe(
      "Objetos a destruir: 1 / 8",
    );
    fireEvent.click(screen.getByRole("button", { name: "Aceptar" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "decraft",
      items: [{ guid: 730034, quantity: 1 }],
    });
  });
});
