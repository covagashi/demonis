import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import { CharacteristicsPanel } from "../../src/panels";
import { makeSheet } from "./fixtures";

function mount(
  props: Partial<Parameters<typeof CharacteristicsPanel>[0]> = {},
): { onBoost: ReturnType<typeof vi.fn> } {
  const onBoost = vi.fn();
  render(
    <WindowManager store={memoryStore()}>
      <CharacteristicsPanel
        sheet={makeSheet()}
        onBoost={onBoost}
        onClose={() => {}}
        {...props}
      />
    </WindowManager>,
  );
  return { onBoost };
}

describe("CharacteristicsPanel", () => {
  it("CharacteristicsPanel resets characteristics after confirming (H47)", () => {
    const onResetStats = vi.fn();
    mount({ onResetStats });
    fireEvent.click(
      screen.getByRole("button", { name: "Reiniciar también pergaminos" }),
    );
    expect(onResetStats).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Reiniciar" }));
    expect(onResetStats).toHaveBeenCalledWith(false);
  });

  it("CharacteristicsPanel shows boost preview on shift click", () => {
    const { onBoost } = mount();
    // Fuerza base 200: el tramo de 200 cuesta 3 de capital por punto.
    const plus = screen.getByRole("button", {
      name: "Subir Fuerza (cuesta 3)",
    });
    fireEvent.click(plus, { shiftKey: true });
    expect(onBoost).not.toHaveBeenCalled();
    expect(screen.getByText("Gastarás 3 de capital para +1")).toBeTruthy();
    // Dos puntos: 3 + 3.
    fireEvent.click(screen.getByRole("button", { name: "Sumar" }));
    expect(screen.getByText("Gastarás 6 de capital para +2")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Repartir" }));
    expect(onBoost).toHaveBeenCalledWith(10, 2);
    expect(screen.queryByText(/Gastarás/)).toBeNull();
  });

  it("CharacteristicsPanel: plain click boosts one point", () => {
    const { onBoost } = mount();
    fireEvent.click(
      screen.getByRole("button", { name: "Subir Vitalidad (cuesta 1)" }),
    );
    expect(onBoost).toHaveBeenCalledWith(11, 1);
  });

  it("CharacteristicsPanel: plus is disabled without capital or in fight", () => {
    const { onBoost } = mount({ sheet: makeSheet({ capital: 0 }) });
    const plus = screen.getByRole("button", {
      name: "Subir Fuerza (cuesta 3)",
    });
    expect(plus.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(plus);
    fireEvent.click(plus, { shiftKey: true });
    expect(onBoost).not.toHaveBeenCalled();
    expect(screen.queryByText(/Gastarás/)).toBeNull();
  });

  it("CharacteristicsPanel: capital caps the preview", () => {
    mount({ sheet: makeSheet({ capital: 4 }) });
    fireEvent.click(
      screen.getByRole("button", { name: "Subir Fuerza (cuesta 3)" }),
      {
        shiftKey: true,
      },
    );
    for (let i = 0; i < 4; i++) {
      fireEvent.click(screen.getByRole("button", { name: "Sumar" }));
    }
    // Con 4 de capital solo alcanza para un punto de fuerza a 3.
    expect(screen.getByText("Gastarás 3 de capital para +1")).toBeTruthy();
  });

  it("CharacteristicsPanel: shows the loading state without sheet", () => {
    mount({ sheet: null });
    expect(screen.getByText("Cargando la ficha…")).toBeTruthy();
  });
});

describe("CharacteristicsPanel prestige crown", () => {
  const rank0 = { rank: 0, xp: 22, needed: 3_703_616_000 };
  const props = {
    prestige: rank0,
    onBoost: () => {},
    onClose: () => {},
  };

  it("CharacteristicsPanel: crown only at level 200 or rank above 0", () => {
    const open = vi.fn();
    const { unmount } = render(
      <WindowManager store={memoryStore()}>
        <CharacteristicsPanel
          sheet={makeSheet()}
          onOpenPrestige={open}
          {...props}
        />
      </WindowManager>,
    );
    expect(screen.queryByRole("button", { name: "Prestigio" })).toBeNull();
    unmount();

    render(
      <WindowManager store={memoryStore()}>
        <CharacteristicsPanel
          sheet={makeSheet({
            level: 200,
            xp: {
              min: 0,
              current: 1,
              max: 2,
              progress: 0.5,
              mode: "prestige",
              rank: 0,
            },
          })}
          onOpenPrestige={open}
          {...props}
        />
      </WindowManager>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Prestigio" }));
    expect(open).toHaveBeenCalledTimes(1);
    const bar = screen.getByRole("img", { name: /^Prestigio 0: / });
    expect(bar.getAttribute("data-mode")).toBe("prestige");
  });
});
