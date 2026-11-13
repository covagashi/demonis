import type {
  CraftView,
  HarvestState,
  Intent,
  ItemInstance,
  LangData,
} from "@dc/game-core";
import { createFakeClock } from "@dc/game-core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPick, setPick } from "../../src/components/ItemSlot";
import { memoryStore, WindowManager } from "../../src/components/Window";
import { publishDevice } from "../../src/device";
import { createSettingsStore, installSettingsStore } from "../../src/index";
import { CraftWindow, HarvestBar } from "../../src/panels/craft";

const LANG: LangData = {
  items: {
    I: {
      u: {
        "468": { n: "Pan de Amakna", t: 35, l: 1, g: 1 },
        "285": { n: "Harina de trigo", t: 38, l: 1, g: 2 },
        "311": { n: "Cubo de agua", t: 38, l: 1, g: 3 },
      },
      t: {},
      ss: {},
    },
  },
  skills: { SK: { "27": { d: "Cocer pan", cl: [468], io: 22, j: 25 } } },
  crafts: {
    CR: {
      "468": [
        [285, 1],
        [311, 1],
      ],
    },
  },
} as unknown as LangData;

function item(
  guid: number,
  templateId: number,
  quantity: number,
): ItemInstance {
  return {
    guid,
    templateId,
    quantity,
    position: -1,
    effects: [],
    rarity: { raw: 100, tier: 0 },
    raw: "",
  } as ItemInstance;
}

const INVENTORY = new Map<number, ItemInstance>([
  [1, item(1, 285, 14)],
  [2, item(2, 311, 25)],
]);

const RECIPE = {
  resultId: 468,
  ingredients: [
    { templateId: 285, quantity: 1 },
    { templateId: 311, quantity: 1 },
  ],
  craftable: 14,
  matches: false,
};

function view(over: Partial<CraftView> = {}): CraftView {
  return {
    skillId: 27,
    skillName: "Cocer pan",
    jobId: 25,
    jobName: "Panadero",
    jobLevel: 1,
    slots: 2,
    ingredients: [],
    detected: null,
    xpPerItem: null,
    recipes: [RECIPE],
    result: null,
    repeat: null,
    crafted: 0,
    canReplay: false,
    ...over,
  };
}

function mount(
  v: CraftView,
  onIntent = vi.fn(() => ({ ok: true }) as const),
  inventory: ReadonlyMap<number, ItemInstance> = INVENTORY,
) {
  const onClose = vi.fn();
  render(
    <WindowManager store={memoryStore()}>
      <CraftWindow
        view={v}
        inventory={inventory}
        lang={LANG}
        objectName="Horno"
        onIntent={onIntent}
        onClose={onClose}
      />
    </WindowManager>,
  );
  return { onIntent, onClose };
}

describe("CraftWindow", () => {
  it("replays the last recipe only when the server allows it", () => {
    const { onIntent } = mount(view({ canReplay: true }));
    fireEvent.click(screen.getByRole("button", { name: "Volver a poner" }));
    expect(onIntent).toHaveBeenCalledWith({ type: "replayLastCraft" });
  });

  it("places recipe ingredients", () => {
    const { onIntent } = mount(view());
    expect(screen.getByRole("dialog", { name: "Taller · Horno" })).toBeTruthy();
    expect(screen.getByText("Pon los ingredientes")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Recetas/u }));
    fireEvent.click(screen.getByTestId("craft-recipe"));
    const calls = (onIntent.mock.calls as unknown as [Intent][]).map(
      ([intent]) => intent,
    );
    expect(calls).toEqual([
      { type: "addIngredient", guid: 1, quantity: 1 },
      { type: "addIngredient", guid: 2, quantity: 1 },
    ]);
  });

  it("places a recipe from split stacks", () => {
    const split = new Map<number, ItemInstance>([
      [1, item(1, 285, 3)],
      [3, item(3, 285, 2)],
      [2, item(2, 311, 25)],
    ]);
    const recipe = {
      ...RECIPE,
      ingredients: [
        { templateId: 285, quantity: 5 },
        { templateId: 311, quantity: 1 },
      ],
      craftable: 1,
    };
    const { onIntent } = mount(
      view({ slots: 3, recipes: [recipe] }),
      undefined,
      split,
    );
    fireEvent.click(screen.getByRole("tab", { name: /Recetas/u }));
    fireEvent.click(screen.getByTestId("craft-recipe"));
    const calls = (onIntent.mock.calls as unknown as [Intent][]).map(
      ([intent]) => intent,
    );
    expect(calls).toEqual([
      { type: "addIngredient", guid: 1, quantity: 3 },
      { type: "addIngredient", guid: 3, quantity: 2 },
      { type: "addIngredient", guid: 2, quantity: 1 },
    ]);
  });

  it("warns and sends nothing when split stacks do not fit the slots", () => {
    const split = new Map<number, ItemInstance>([
      [1, item(1, 285, 3)],
      [3, item(3, 285, 2)],
      [2, item(2, 311, 25)],
    ]);
    const recipe = {
      ...RECIPE,
      ingredients: [
        { templateId: 285, quantity: 5 },
        { templateId: 311, quantity: 1 },
      ],
      craftable: 1,
    };
    const { onIntent } = mount(
      view({ slots: 2, recipes: [recipe] }),
      undefined,
      split,
    );
    fireEvent.click(screen.getByRole("tab", { name: /Recetas/u }));
    fireEvent.click(screen.getByTestId("craft-recipe"));
    expect(onIntent).not.toHaveBeenCalled();
    expect(screen.getByTestId("craft-notice")).toBeTruthy();
  });

  it("puts one or ten from the bag and removes on right click", () => {
    const table = view({
      ingredients: [{ guid: 1, templateId: 285, quantity: 3 }],
    });
    const { onIntent } = mount(table);
    fireEvent.click(screen.getByRole("button", { name: /Cubo de agua/u }));
    fireEvent.click(screen.getByRole("button", { name: /Cubo de agua/u }), {
      shiftKey: true,
    });
    fireEvent.contextMenu(
      screen.getByRole("button", { name: "Harina de trigo, 3 en la mesa" }),
    );
    const calls = (onIntent.mock.calls as unknown as [Intent][]).map(
      ([intent]) => intent,
    );
    expect(calls).toEqual([
      { type: "addIngredient", guid: 2, quantity: 1 },
      { type: "addIngredient", guid: 2, quantity: 10 },
      { type: "removeIngredient", guid: 1, quantity: 3 },
    ]);
  });

  it("shows the recognised recipe and crafts a series", () => {
    const table = view({
      ingredients: [
        { guid: 1, templateId: 285, quantity: 1 },
        { guid: 2, templateId: 311, quantity: 1 },
      ],
      detected: 468,
      xpPerItem: 30,
      recipes: [{ ...RECIPE, matches: true }],
    });
    const { onIntent } = mount(table);
    expect(screen.getByText("Pan de Amakna")).toBeTruthy();
    expect(screen.getByText("Éxito 100 % · 30 XP por objeto")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Fabricar" }));
    expect(onIntent).toHaveBeenLastCalledWith({ type: "craft" });
    fireEvent.click(screen.getByRole("button", { name: "Máx. 14" }));
  });

  it("shows repeat progress", () => {
    const { onIntent } = mount(
      view({
        ingredients: [{ guid: 1, templateId: 285, quantity: 1 }],
        detected: 468,
        repeat: { total: 5, done: 2 },
      }),
    );
    const bar = screen.getByRole("progressbar", {
      name: "Serie de fabricación",
    });
    expect(bar.getAttribute("aria-valuenow")).toBe("2");
    expect(bar.getAttribute("aria-valuemax")).toBe("5");
    expect(screen.getByText("2/5")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Fabricar" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Detener" }));
    expect(onIntent).toHaveBeenCalledWith({ type: "stopRepeat" });
  });

  it("shows invalid and failed results in red", () => {
    mount(
      view({
        ingredients: [{ guid: 1, templateId: 285, quantity: 1 }],
        result: { failed: true, reason: "invalid" },
      }),
    );
    expect(screen.getByText("Esta combinación no es una receta")).toBeTruthy();
  });
});

describe("HarvestBar", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const harvest = (over: Partial<HarvestState> = {}): HarvestState => ({
    cell: 336,
    startedAt: 1000,
    durationMs: 4000,
    endedAt: null,
    lastGain: null,
    ...over,
  });

  it("lasts duration", () => {
    let clock = 1000;
    const now = (): number => clock;
    render(<HarvestBar harvest={harvest()} now={now} />);
    const bar = screen.getByRole("progressbar", { name: "Recolectando" });
    expect(bar.getAttribute("aria-valuenow")).toBe("0");
    clock = 3000;
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(bar.getAttribute("aria-valuenow")).toBe("50");
    clock = 4900;
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe(
      "98",
    );
    clock = 5000;
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("floats the gain after the quantity arrives", () => {
    let clock = 5000;
    const now = (): number => clock;
    render(
      <HarvestBar
        harvest={harvest({ endedAt: 5000, lastGain: 2 })}
        now={now}
        resourceName="Trigo"
      />,
    );
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByText("+2 Trigo")).toBeTruthy();
    clock = 7000;
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.queryByText("+2 Trigo")).toBeNull();
  });
});

describe("CraftWindow in the fm native phase", () => {
  function mountFm(
    v: CraftView,
    modern: { enabled: boolean } | null,
    onModern = vi.fn(),
  ) {
    render(
      <WindowManager store={memoryStore()}>
        <CraftWindow
          view={v}
          inventory={INVENTORY}
          lang={LANG}
          objectName="Horno"
          onIntent={vi.fn(() => ({ ok: true }) as const)}
          onClose={vi.fn()}
          modern={modern}
          onModern={onModern}
        />
      </WindowManager>,
    );
    return { onModern };
  }

  it("CraftWindow shows modern button in fm native phase", () => {
    const { onModern } = mountFm(view(), { enabled: true });
    const button = screen.getByRole("button", { name: "Taller moderno" });
    expect(button.getAttribute("aria-disabled")).not.toBe("true");
    // A la izquierda de «Fabricar» en el pie.
    const make = screen.getByRole("button", { name: "Fabricar" });
    expect(
      button.compareDocumentPosition(make) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    fireEvent.click(button);
    expect(onModern).toHaveBeenCalledTimes(1);
  });

  it("CraftWindow has no modern button outside the fm workshop", () => {
    mountFm(view(), null);
    expect(screen.queryByRole("button", { name: "Taller moderno" })).toBeNull();
  });

  it("CraftWindow modern button disabled with ingredients", () => {
    const { onModern } = mountFm(
      view({ ingredients: [{ guid: 1, templateId: 285, quantity: 2 }] }),
      { enabled: false },
    );
    const button = screen.getByRole("button", { name: "Taller moderno" });
    expect(
      button.hasAttribute("disabled") ||
        button.getAttribute("aria-disabled") === "true",
    ).toBe(true);
    fireEvent.click(button);
    expect(onModern).not.toHaveBeenCalled();
  });

  it("confirmUnknownRecipe asks before crafting an unknown combination", () => {
    const store = createSettingsStore(undefined, createFakeClock());
    installSettingsStore(store);
    const table = view({
      ingredients: [{ guid: 1, templateId: 285, quantity: 1 }],
      detected: null,
    });
    const { onIntent } = mount(table);
    fireEvent.click(screen.getByRole("button", { name: "Fabricar" }));
    expect(onIntent).not.toHaveBeenCalled();
    expect(screen.getByText("Receta desconocida")).toBeTruthy();
    const buttons = screen.getAllByRole("button", { name: "Fabricar" });
    fireEvent.click(buttons[buttons.length - 1] as HTMLElement);
    expect(onIntent).toHaveBeenLastCalledWith({ type: "craft" });
    installSettingsStore(undefined);
  });

  it("confirmUnknownRecipe off crafts an unknown combination at once", () => {
    const store = createSettingsStore(undefined, createFakeClock());
    installSettingsStore(store);
    store.set("general.confirmUnknownRecipe", false);
    const table = view({
      ingredients: [{ guid: 1, templateId: 285, quantity: 1 }],
      detected: null,
    });
    const { onIntent } = mount(table);
    fireEvent.click(screen.getByRole("button", { name: "Fabricar" }));
    expect(screen.queryByText("Receta desconocida")).toBeNull();
    expect(onIntent).toHaveBeenLastCalledWith({ type: "craft" });
    installSettingsStore(undefined);
  });
});

describe("CraftWindow en táctil (sprint 55, C2)", () => {
  afterEach(() => {
    act(() => {
      setPick(null);
      publishDevice({ mode: "desktop", portrait: false });
    });
  });

  it("elige un ingrediente de la bolsa y lo pone al tocar una casilla del taller", () => {
    publishDevice({ mode: "phone", portrait: false });
    const { onIntent } = mount(view());
    const water = screen.getByRole("button", { name: /Cubo de agua/u });
    fireEvent.click(water);
    expect(onIntent).not.toHaveBeenCalled();
    expect(water.dataset.picked).toBe("true");
    const slot = screen.getByRole("button", { name: "Casilla 1 vacía" });
    expect(slot.dataset.target).toBe("true");
    fireEvent.click(slot);
    expect(onIntent).toHaveBeenCalledWith({
      type: "addIngredient",
      guid: 2,
      quantity: 1,
    });
    expect(getPick()).toBeNull();
  });
});
