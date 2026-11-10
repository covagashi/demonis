import type { JobCard, JobDetail, JobsOverview } from "@dc/game-core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { JobsPanel } from "../../src/panels/jobs";

function card(jobId: number, level: number, name = `Oficio ${jobId}`): JobCard {
  return { jobId, name, gfx: null, level, progress: 40 };
}

function detail(over: Partial<JobDetail> & { jobId: number }): JobDetail {
  return {
    name: `Oficio ${over.jobId}`,
    gfx: null,
    level: 58,
    progress: 70,
    xp: { current: 94_686, next: 95_937 },
    slots: 5,
    specOf: null,
    xpRate: 3,
    harvest: [],
    recipeSkills: [],
    recipeCount: 0,
    skills: [],
    options: { cheap: false, freeOnFail: false, noResource: false },
    publicSlots: 0,
    ...over,
  };
}

const SWORDSMITH = detail({
  jobId: 11,
  name: "Forjador de Espadas",
  recipeCount: 2,
  skills: [
    {
      skillId: 20,
      name: "Forjar una espada",
      workshop: "Yunque",
      kind: "craft",
    },
  ],
  recipeSkills: [
    {
      skillId: 20,
      name: "Forjar una espada",
      workshop: "Yunque",
      chance: 74,
      recipes: [
        {
          itemId: 1,
          name: "Espadita de Maderucha",
          level: 2,
          cases: 2,
          fits: true,
          needLevel: 1,
          xp: 30,
          craftable: true,
          ingredients: [
            { itemId: 303, name: "Madera de fresno", need: 2, have: 8 },
            { itemId: 473, name: "Madera de castaño", need: 2, have: 8 },
          ],
        },
        {
          itemId: 2,
          name: "Espada ancha",
          level: 90,
          cases: 7,
          fits: false,
          needLevel: 80,
          xp: 0,
          craftable: false,
          ingredients: [{ itemId: 312, name: "Hierro", need: 9, have: 0 }],
        },
      ],
    },
  ],
});

function mount(
  overview: JobsOverview | null,
  details: JobDetail[] = [],
  extra: {
    inFight?: boolean;
    publicMode?: { enabled: boolean; onToggle: (on: boolean) => void };
  } = {},
) {
  const onSaveOptions = vi.fn();
  render(
    <WindowManager store={memoryStore()}>
      <JobsPanel
        overview={overview}
        detailOf={(id) => details.find((d) => d.jobId === id) ?? null}
        onSaveOptions={onSaveOptions}
        onClose={() => {}}
        {...extra}
      />
    </WindowManager>,
  );
  return { onSaveOptions };
}

describe("JobsPanel", () => {
  it("JobsPanel paginates eight per page", () => {
    // 20 oficios base: 8 + 8 + 4. Los huecos libres solo salen con menos de 3.
    const crafts = Array.from({ length: 20 }, (_, i) => card(100 + i, 20 - i));
    mount({ crafts, specs: [card(200, 5, "Forjamago")] }, [
      detail({ jobId: 100 }),
    ]);
    const group = screen.getByText("Oficios", { selector: "h5" })
      .parentElement as HTMLElement;
    expect(
      within(group).getAllByRole("button", { pressed: false }),
    ).toHaveLength(7);
    expect(group.querySelectorAll("[data-job]")).toHaveLength(8);
    expect(within(group).getByText("1/3")).toBeTruthy();
    fireEvent.click(
      within(group).getByRole("button", { name: "Página siguiente" }),
    );
    expect(within(group).getByText("2/3")).toBeTruthy();
    expect(group.querySelectorAll("[data-job]")).toHaveLength(8);
    expect(group.querySelector("[data-job='108']")).not.toBeNull();
    fireEvent.click(
      within(group).getByRole("button", { name: "Página siguiente" }),
    );
    expect(group.querySelectorAll("[data-job]")).toHaveLength(4);
    expect(
      within(group)
        .getByRole("button", { name: "Página siguiente" })
        .hasAttribute("disabled"),
    ).toBe(true);
    // Las especializaciones, con una sola, no paginan y rellenan hasta tres huecos.
    const specs = screen.getByText("Especializaciones", { selector: "h5" })
      .parentElement as HTMLElement;
    expect(specs.querySelectorAll("[data-job]")).toHaveLength(1);
    expect(specs.querySelectorAll("[data-empty]")).toHaveLength(2);
  });

  it("JobsPanel saves options through setJobOptions", () => {
    const { onSaveOptions } = mount(
      { crafts: [card(11, 58, "Forjador de Espadas")], specs: [] },
      [
        {
          ...SWORDSMITH,
          publicSlots: 2,
          options: { cheap: false, freeOnFail: true, noResource: false },
        },
      ],
    );
    expect(screen.getByText("5 casillas en el taller")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Habilidades/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Precio barato" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Sin recursos" }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(onSaveOptions).toHaveBeenCalledWith({
      jobId: 11,
      cheap: true,
      freeOnFail: true,
      noResource: true,
      publicSlots: 2,
    });
  });

  it("JobsPanel toggles the public mode (sprint 48, H39)", () => {
    const onToggle = vi.fn();
    mount(
      { crafts: [card(11, 58, "Forjador de Espadas")], specs: [] },
      [SWORDSMITH],
      { publicMode: { enabled: false, onToggle } },
    );
    fireEvent.click(screen.getByRole("tab", { name: /Habilidades/ }));
    expect(screen.getByText("Modo público (inactivo)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Activar" }));
    expect(onToggle).toHaveBeenCalledWith(true);
  });

  it("JobsPanel filters recipes and keeps the workshop disabled", () => {
    mount({ crafts: [card(11, 58, "Forjador de Espadas")], specs: [] }, [
      SWORDSMITH,
    ]);
    // «Solo hasta 5 casillas» oculta la receta de 7.
    expect(screen.getByText("Espadita de Maderucha")).toBeTruthy();
    expect(screen.queryByText("Espada ancha")).toBeNull();
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Solo hasta 5 casillas" }),
    );
    expect(screen.getByText("Pide nivel 80")).toBeTruthy();
    // El buscador entiende ingredientes y no distingue tildes.
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "castano" },
    });
    expect(screen.queryByText("Espada ancha")).toBeNull();
    expect(screen.getByText("Espadita de Maderucha")).toBeTruthy();
    // Como en el Flash, la lista de recetas del oficio es informativa: no hay botón muerto.
    expect(screen.queryByRole("button", { name: "Al taller" })).toBeNull();
  });

  it("JobsPanel shows the empty state", () => {
    mount({ crafts: [], specs: [] });
    expect(screen.getByText("Aún no tienes oficios")).toBeTruthy();
  });

  it("JobsPanel disables saving while fighting", () => {
    const { onSaveOptions } = mount(
      { crafts: [card(11, 58, "Forjador de Espadas")], specs: [] },
      [SWORDSMITH],
      { inFight: true },
    );
    fireEvent.click(screen.getByRole("tab", { name: /Habilidades/ }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    expect(onSaveOptions).not.toHaveBeenCalled();
    expect(screen.getByText("No se pueden guardar en combate")).toBeTruthy();
  });
});
