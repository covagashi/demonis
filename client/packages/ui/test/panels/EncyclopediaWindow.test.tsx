import type { LangData } from "@dc/game-core";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import {
  createEncyclopediaData,
  EncyclopediaWindow,
} from "../../src/panels/encyclopedia";

const LANG = {
  items: {
    I: {
      u: {
        "29290": { n: "Queue de Glourséleste", t: 9, l: 100, g: 1 },
        "29122": { n: "Amulette de Glourséleste", t: 1, l: 200, g: 2 },
      },
      t: { "9": { n: "Ressource", t: 9 }, "1": { n: "Amulette", t: 1 } },
    },
  },
  itemstats: { ISTA: { "29122": "76#14#0#0#0d0+0" } },
  effects: { E: { "118": { d: "+#1{~1~2 a }#2 a la fuerza" } } },
} as unknown as LangData;

type Entry = {
  id: number;
  name: string;
  min: number;
  max: number;
  type: "boss" | "archi" | "other";
};
const MONSTERS: Entry[] = [
  { id: 4159, name: "Glourséleste", min: 212, max: 252, type: "boss" },
  { id: 1, name: "Dark Vlad", min: 120, max: 140, type: "boss" },
  { id: 2, name: "Abeja", min: 1, max: 5, type: "other" },
  { id: 3, name: "Archi Abeja", min: 8, max: 12, type: "archi" },
  { id: 4, name: "Zorro", min: 30, max: 40, type: "other" },
];
const INDEX = {
  schema: 1,
  generated: "x",
  count: MONSTERS.length,
  monsters: MONSTERS.map((m) => ({
    ...m,
    family: "Familia",
    areas: "Zona",
    zones: "",
    fold: m.name.toLowerCase(),
  })),
};

const GLOURSELESTE = {
  id: 4159,
  name: "Glourséleste",
  gfx: 2630,
  type: "boss",
  family: "Non classé",
  portrait: null,
  locations: [
    { kind: "region", name: "Ile de Frigost" },
    { kind: "zone", name: "Le Bastion" },
  ],
  context: { enabled: true, multiplier: 2, prospecting: true, pity: 10 },
  grades: [1, 2].map((g) => ({
    index: g,
    level: g === 1 ? 212 : null,
    stats: [
      { icon: "pv", value: g * 56000 },
      { icon: "pa", value: null },
    ],
    resistances: [{ icon: "rnp", value: 25 }],
    drops: [
      {
        id: 29290,
        name: "Queue de Glourséleste",
        source: "classic",
        rate: 10,
        pp: 0,
        quantity: "Non exposée",
      },
      {
        id: 29122,
        name: "Amulette de Glourséleste",
        source: "smartloot",
        rate: 0.0617,
        pp: 100,
        quantity: "1–1",
      },
    ],
  })),
};

function files(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    "bestiary/index.json": INDEX,
    "bestiary/monsters/4159.json": GLOURSELESTE,
    "encyclopedia/items.json": {
      schema: 1,
      items: [
        { id: 29290, tab: "resource" },
        { id: 29122, tab: "equipment" },
      ],
    },
    "encyclopedia/sources.json": {
      "29122": [[4159, "smartloot", 0.0617]],
      "29290": [[4159, "classic", 10]],
    },
    ...over,
  };
}

function show(over: Record<string, unknown> = {}) {
  const table = files(over);
  const loadJson = vi.fn(async (path: string) => {
    if (!(path in table)) throw new Error(`404 ${path}`);
    return table[path];
  });
  const view = render(
    <WindowManager store={memoryStore()}>
      <EncyclopediaWindow
        data={createEncyclopediaData(loadJson)}
        lang={LANG}
        assetsBaseUrl="dca://assets/"
        iconFor={() => null}
        onClose={() => {}}
      />
    </WindowManager>,
  );
  return { ...view, loadJson };
}

async function openGlourseleste(): Promise<void> {
  fireEvent.click(await screen.findByRole("button", { name: /Glourséleste/u }));
  await screen.findByTestId("monster-sheet");
  await screen.findByRole("heading", { name: "Glourséleste", level: 3 });
}

describe("EncyclopediaWindow", () => {
  it("EncyclopediaWindow filters by type and level", async () => {
    show();
    const count = await screen.findByTestId("monster-count");
    expect(count.textContent).toBe("5 / 5 monstruos");

    fireEvent.click(screen.getByRole("button", { name: "Jefe" }));
    expect(count.textContent).toBe("2 / 5 monstruos");

    fireEvent.change(screen.getByLabelText("Nv. mín."), {
      target: { value: "150" },
    });
    expect(count.textContent).toBe("1 / 5 monstruos");
    expect(screen.getByRole("button", { name: /Glourséleste/u })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Todos" }));
    fireEvent.change(screen.getByLabelText("Nv. mín."), {
      target: { value: "" },
    });
    fireEvent.change(screen.getByLabelText("Nv. máx."), {
      target: { value: "10" },
    });
    // Abeja (1-5) y Archi Abeja (8-12) cortan [.., 10].
    expect(count.textContent).toBe("2 / 5 monstruos");
  });

  it("EncyclopediaWindow shows the empty state", async () => {
    show();
    fireEvent.change(await screen.findByLabelText("Buscar un monstruo"), {
      target: { value: "zzzz" },
    });
    expect(screen.getByText("Ningún monstruo coincide")).toBeTruthy();
  });

  it("EncyclopediaWindow shows an error when the index is missing", async () => {
    const table = files();
    delete table["bestiary/index.json"];
    const loadJson = vi.fn(async (path: string) => {
      if (!(path in table)) throw new Error("404");
      return table[path];
    });
    render(
      <WindowManager store={memoryStore()}>
        <EncyclopediaWindow
          data={createEncyclopediaData(loadJson)}
          lang={LANG}
          assetsBaseUrl="dca://assets/"
          onClose={() => {}}
        />
      </WindowManager>,
    );
    expect(
      await screen.findByText("No se pudo cargar el bestiario"),
    ).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
  });

  it("EncyclopediaWindow shows a skeleton while loading and the initial without portrait", async () => {
    show();
    expect(screen.getByRole("status", { name: "Cargando" })).toBeTruthy();
    await openGlourseleste();
    expect(screen.getByTestId("portrait-fallback").textContent).toBe("G");
    // Solo se cargan el índice y la ficha abierta.
  });

  it("EncyclopediaWindow grade arrows change stats", async () => {
    show();
    await openGlourseleste();
    const text = screen.getByTestId("grade-text");
    expect(text.textContent).toBe("Grado 1 / 2 · Nivel 212");
    const grid = screen.getByTestId("stat-grid");
    expect(within(grid).getByText("56 000")).toBeTruthy();
    // Vacío del XML: «?», nunca 0.
    expect(within(grid).getByText("?")).toBeTruthy();

    const prev = screen.getByRole("button", { name: "Grado anterior" });
    expect(prev.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Grado siguiente" }));
    expect(text.textContent).toBe("Grado 2 / 2 · Nivel ?");
    expect(
      within(screen.getByTestId("stat-grid")).getByText("112 000"),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Grado siguiente" })
        .getAttribute("aria-disabled"),
    ).toBe("true");

    fireEvent.click(screen.getByRole("tab", { name: "Resistencias" }));
    expect(
      within(screen.getByTestId("stat-grid")).getByText("25 %"),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Localización" }));
    expect(screen.getByText("Ile de Frigost")).toBeTruthy();
  });

  it("EncyclopediaWindow splits classic and smartloot drops", async () => {
    show();
    await openGlourseleste();
    fireEvent.click(screen.getByRole("tab", { name: "Drops" }));
    const classic = screen.getByRole("region", { name: "Botín clásico" });
    const smart = screen.getByRole("region", { name: "SmartLoot" });
    expect(within(classic).getByText("Queue de Glourséleste")).toBeTruthy();
    expect(within(classic).getByText("10 %")).toBeTruthy();
    expect(within(classic).queryByText("Amulette de Glourséleste")).toBeNull();
    expect(within(smart).getByText("Amulette de Glourséleste")).toBeTruthy();
    expect(within(smart).getByText("0,0617 %")).toBeTruthy();
    expect(within(smart).getByText("PP 100")).toBeTruthy();
    const ctx = within(smart).getByTestId("smartloot-context");
    expect(ctx.textContent).toContain("Multiplicador x2");
    expect(ctx.textContent).toContain("Prospección: sí");
    expect(ctx.textContent).toContain("Pity: 10");
  });

  it("EncyclopediaWindow item source opens monster", async () => {
    show();
    await openGlourseleste();
    fireEvent.click(screen.getByRole("tab", { name: "Drops" }));
    fireEvent.click(
      screen.getByRole("button", { name: /Amulette de Glourséleste/u }),
    );
    // La pestaña Equipos queda abierta con el objeto elegido.
    const tab = await screen.findByRole("tab", { name: "Equipos" });
    expect(tab.getAttribute("aria-selected")).toBe("true");
    const sheet = await screen.findByTestId("item-sheet");
    expect(
      within(sheet).getByRole("heading", { name: "Amulette de Glourséleste" }),
    ).toBeTruthy();
    expect(within(sheet).getByText("Amulette · Nivel 200")).toBeTruthy();
    expect(within(sheet).getByText("+20 a la fuerza")).toBeTruthy();
    const source = await within(sheet).findByRole("button", {
      name: /Glourséleste.*SmartLoot/u,
    });
    fireEvent.click(source);
    await waitFor(() =>
      expect(
        screen
          .getByRole("tab", { name: "Bestiario" })
          .getAttribute("aria-selected"),
      ).toBe("true"),
    );
    expect(
      await screen.findByRole("heading", { name: "Glourséleste", level: 3 }),
    ).toBeTruthy();
  });

  it("EncyclopediaWindow filters items by name", async () => {
    show();
    fireEvent.click(await screen.findByRole("tab", { name: "Recursos" }));
    expect((await screen.findByTestId("item-count")).textContent).toBe(
      "1 / 1 objetos",
    );
    fireEvent.change(screen.getByLabelText("Buscar un objeto"), {
      target: { value: "zzz" },
    });
    expect(screen.getByText("Ningún objeto coincide")).toBeTruthy();
  });
});
