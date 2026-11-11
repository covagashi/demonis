import {
  createInitialState,
  type ExchangeState,
  type Intent,
  type IntentResult,
  type ItemInstance,
  type LangData,
  type SessionState,
} from "@dc/game-core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ContextMenuProvider } from "../../src/components/ContextMenu";
import { memoryStore, WindowManager } from "../../src/components/Window";
import { InventoryPanel } from "../../src/panels";
import { ItemSheetWindow, useItemSheet } from "../../src/panels/item-sheet";
import { MerchantWindow } from "../../src/panels/merchant";
import { SecureCraftPanel } from "../../src/panels/secure-craft";
import { StorageWindow } from "../../src/panels/storage";

function item(
  guid: number,
  templateId: number,
  effects: ItemInstance["effects"] = [],
  position = -1,
): ItemInstance {
  return {
    guid,
    templateId,
    quantity: 1,
    position,
    effects,
    rarity: { raw: 100, tier: 0 },
    raw: "",
  };
}

const wrap = (node: React.ReactNode) =>
  render(
    <WindowManager store={memoryStore()}>
      <ContextMenuProvider>{node}</ContextMenuProvider>
    </WindowManager>,
  );

describe("objetos vivos (H81, E10, E11)", () => {
  const LANG = {
    effects: {
      E: {
        "111": { d: "+#1 PA" },
        "970": { d: "null" },
        "971": { d: "null" },
        "972": { d: "null" },
        "973": { d: "null" },
        "974": { d: "null" },
        "975": { d: "null" },
      },
    },
    items: {
      I: {
        u: {
          "100": { n: "Amuleto vivo", t: 12, l: 1, g: 1, w: 1 },
          "101": { n: "Amuleto de paja", t: 12, l: 1, g: 2, w: 1 },
          "102": { n: "Anillo de paja", t: 13, l: 1, g: 3, w: 1 },
        },
        t: { "12": { n: "Amuleto", t: 6 }, "13": { n: "Anillo", t: 6 } },
        ss: { "6": [] },
      },
    },
  } as unknown as LangData;

  // Estado 1 (colmado), apariencia 3, XP 15 (nivel 2 de 20, 10 a 21).
  const LIVING = item(11, 100, [
    { id: 970, p3: 101 },
    { id: 971, p3: 1 },
    { id: 972, p3: 3 },
    { id: 973, p3: 12 },
    { id: 974, p3: 15 },
    { id: 975, p3: 20 },
  ]);
  const state = (): SessionState => {
    const base = createInitialState("s1");
    return {
      ...base,
      phase: "world",
      character: {
        id: 1,
        name: "Dcuno",
        level: 10,
        classId: 9,
        sex: 0,
        gfx: 90,
        colors: [-1, -1, -1],
        itemsWire: [],
        restrictions: 0,
      },
      inventory: {
        ...base.inventory,
        items: new Map(
          [LIVING, item(12, 101), item(13, 102)].map((i) => [i.guid, i]),
        ),
        kamas: 10,
        pods: { used: 1, max: 1000 },
      },
    };
  };
  const mount = (
    onIntent: (i: Intent) => IntentResult = () => ({ ok: true }),
  ) =>
    wrap(
      <InventoryPanel
        state={state()}
        lang={LANG}
        onIntent={onIntent}
        onClose={() => {}}
      />,
    );

  it("H81: la ficha enseña estado, nivel y XP, sin líneas null", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Amuleto vivo" }));
    const box = screen.getByTestId("living-info");
    expect(box.textContent).toContain("Colmado");
    expect(box.textContent).toContain("2 / 20");
    expect(within(box).getByRole("meter").getAttribute("aria-valuetext")).toBe(
      "15 / 21",
    );
    expect(screen.queryByText("null")).toBeNull();
  });

  it("E11: alimentar ofrece solo objetos del mismo tipo", () => {
    mount();
    fireEvent.contextMenu(screen.getByRole("button", { name: "Amuleto vivo" }));
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Alimentar el objeto vivo" }),
    );
    const list = screen.getByTestId("obvi-feed-list");
    expect(within(list).getByText("Amuleto de paja")).toBeTruthy();
    expect(within(list).queryByText("Anillo de paja")).toBeNull();
  });

  it("E11: la apariencia llega como mucho al nivel del objeto", () => {
    const onIntent = vi.fn((_: Intent): IntentResult => ({ ok: true }));
    mount(onIntent);
    fireEvent.contextMenu(screen.getByRole("button", { name: "Amuleto vivo" }));
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Cambiar su apariencia" }),
    );
    fireEvent.change(screen.getByLabelText("Apariencia"), {
      target: { value: "15" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(onIntent).toHaveBeenCalledWith({
      type: "obvi",
      action: "skin",
      guid: 11,
      skin: 2,
    });
  });
});

describe("tienda de mercante (H85, E14)", () => {
  const LANG = {
    effects: { E: { "118": { d: "+#1 a la fuerza" } } },
    itemstats: { ISTA: { "2": "76#5#0#0" } },
    items: {
      I: {
        u: {
          "2": { n: "Pan de Amakna", t: 12, l: 1, g: 2, w: 1 },
          "3": { n: "Casco", t: 12, l: 1, g: 3, w: 1 },
        },
        t: { "12": { n: "Pan", t: 6 } },
        ss: { "6": [] },
      },
    },
  } as unknown as LangData;

  const stateWith = (type: 4 | 6): SessionState => {
    const base = createInitialState("s1");
    return {
      ...base,
      phase: "world",
      inventory: { ...base.inventory, items: new Map(), kamas: 5000 },
      exchange: {
        type,
        phase: "open",
        peerId: 7,
        merchant: [
          // Efecto del ejemplar: fuerza 20 (0x14), la plantilla da 5.
          {
            guid: 1,
            quantity: 1,
            templateId: 2,
            effects: "76#14#0#0",
            price: 100,
          },
          { guid: 2, quantity: 3, templateId: 3, effects: "", price: 50 },
        ],
      } as unknown as ExchangeState,
    };
  };

  function Sheet() {
    const open = useItemSheet();
    return open === null ? null : (
      <ItemSheetWindow
        target={open.target}
        lang={LANG}
        onOpen={() => {}}
        onClose={() => {}}
      />
    );
  }

  const mount = (type: 4 | 6) =>
    wrap(
      <>
        <MerchantWindow
          state={stateWith(type)}
          lang={LANG}
          sellerName="Vendedor"
          iconFor={() => "icon.png"}
          onIntent={() => ({ ok: true })}
          onClose={() => {}}
        />
        <Sheet />
      </>,
    );

  it("E14: «1 disponible» en singular y «3 disponibles» en plural", () => {
    mount(4);
    expect(screen.getByText(/\b1 disponible\b(?!s)/)).toBeTruthy();
    expect(screen.getByText(/3 disponibles/)).toBeTruthy();
  });

  it("H85: cada artículo lleva su icono y abre la ficha con los efectos del ejemplar", () => {
    mount(4);
    const slot = screen.getByRole("button", { name: "Pan de Amakna" });
    expect(slot.querySelector("img")?.getAttribute("src")).toBe("icon.png");
    fireEvent.click(slot);
    const sheet = screen.getByTestId("item-sheet");
    expect(sheet.textContent).toContain("+20 a la fuerza");
    expect(sheet.textContent).not.toContain("+5 a la fuerza");
  });

  it("H85: en la tienda propia también abre la ficha", () => {
    mount(6);
    fireEvent.click(screen.getByRole("button", { name: "Pan de Amakna" }));
    expect(screen.getByTestId("item-sheet").textContent).toContain(
      "+20 a la fuerza",
    );
  });
});

describe("banco, recaudador y montura (E6)", () => {
  const LANG = {
    items: {
      I: { u: { "2": { n: "Pan", t: 12, l: 1, g: 2 } }, t: {}, ss: {} },
    },
  } as unknown as LangData;
  const mount = (kind: "bank" | "collector" | "mount") => {
    const base = createInitialState("s1");
    const state = {
      ...base,
      phase: "world",
      inventory: { ...base.inventory, items: new Map(), kamas: 10 },
      exchange: {
        type: 5,
        phase: "open",
        local: { items: new Map(), kamas: 0 },
        distant: { items: new Map(), kamas: 0 },
        ready: { local: false, distant: false },
        lastError: null,
        storage: { items: new Map(), kamas: 1200 },
      } as unknown as ExchangeState,
    } as SessionState;
    wrap(
      <StorageWindow
        state={state}
        lang={LANG}
        kind={kind}
        onIntent={() => ({ ok: true })}
        onClose={() => {}}
        createRunner={() => {
          throw new Error("no se usa");
        }}
      />,
    );
  };

  it("el recaudador usa sus textos y no ofrece «Transferir todo →»", () => {
    mount("collector");
    expect(screen.getByText("Kamas del recaudador")).toBeTruthy();
    expect(screen.queryByText(/Abrir el banco cuesta/)).toBeNull();
    expect(
      screen
        .getByRole("button", { name: "Transferir todo →" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
  });

  it("la montura usa «Kamas de la montura» y el banco conserva la nota del coste", () => {
    mount("mount");
    expect(screen.getByText("Kamas de la montura")).toBeTruthy();
    expect(screen.queryByText(/Abrir el banco cuesta/)).toBeNull();
  });

  it("el banco sigue con su etiqueta y su nota", () => {
    mount("bank");
    expect(screen.getByText("Kamas en el banco")).toBeTruthy();
    expect(screen.getByText(/Abrir el banco cuesta/)).toBeTruthy();
  });
});

describe("taller con cliente: «Recetas» (H83)", () => {
  const LANG = {
    skills: { SK: { "27": { d: "Hacer pan", cl: [468] } } },
    crafts: {
      CR: {
        "468": [
          [285, 1],
          [311, 1],
        ],
      },
    },
    items: {
      I: {
        u: {
          "285": { n: "Harina de Trigo", t: 48, l: 1, w: 1 },
          "311": { n: "Agua", t: 48, l: 1, w: 1 },
          "468": { n: "Pan de Amakna", t: 33, l: 7, w: 1 },
        },
        t: { "48": { n: "Cereal", t: 9 }, "33": { n: "Pan", t: 6 } },
      },
    },
  } as unknown as LangData;

  it("el botón abre el libro con las recetas de la habilidad del ECK13", () => {
    const base = createInitialState("s1");
    const state = {
      ...base,
      phase: "world",
      inventory: { ...base.inventory, items: new Map(), kamas: 0 },
      exchange: {
        type: 13,
        peerId: 38,
        phase: "open",
        local: { items: new Map(), kamas: 0 },
        distant: { items: new Map(), kamas: 0 },
        ready: { local: false, distant: false },
        lastError: null,
        secureCraft: {
          role: "client",
          slots: 2,
          skillId: 27,
          pay: { items: new Map(), kamas: 0 },
          payIfSuccess: { items: new Map(), kamas: 0 },
          coop: null,
          result: null,
          results: 0,
        },
      },
    } as unknown as SessionState;
    wrap(
      <SecureCraftPanel
        state={state}
        lang={LANG}
        onIntent={() => ({ ok: true })}
        onWhisper={() => {}}
        skillName={() => "Hacer pan"}
      />,
    );
    expect(screen.queryByTestId("craft-recipe")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Recetas" }));
    const rows = screen.getAllByTestId("craft-recipe");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.textContent).toContain("Pan de Amakna");
    expect(rows[0]?.getAttribute("title")).toBe(
      "1 × Harina de Trigo, 1 × Agua",
    );
  });
});
