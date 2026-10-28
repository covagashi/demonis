import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { HeroesFlashImport } from "../../src/heroes/CompositionsSection/HeroesFlashImport";

const REPORT = [
  {
    file: "saved-team.json",
    imported: 2,
    skipped: [{ path: "compositions[1] (X)", reason: "sin principal" }],
  },
];

describe("HeroesFlashImport", () => {
  it("shows the report and applies with the chosen mode", async () => {
    const apply = vi.fn().mockResolvedValue({ settingsChanged: true });
    const flow = {
      preview: vi.fn().mockResolvedValue({ report: REPORT, hasExisting: true }),
      apply,
    };
    render(<HeroesFlashImport flow={flow} />);
    fireEvent.click(screen.getByText("Importar desde el Héroes anterior"));
    await screen.findByText("compositions[1] (X): sin principal");
    fireEvent.click(screen.getByText("Reemplazar"));
    fireEvent.click(screen.getByText("Importar"));
    await waitFor(() => expect(apply).toHaveBeenCalledWith("replace"));
    await screen.findByText(/se aplican al reiniciar/);
  });

  it("stays quiet when the user cancels the folder picker", async () => {
    const flow = {
      preview: vi.fn().mockRejectedValue(new Error("cancelled")),
      apply: vi.fn(),
    };
    render(<HeroesFlashImport flow={flow} />);
    fireEvent.click(screen.getByText("Importar desde el Héroes anterior"));
    await waitFor(() => expect(flow.preview).toHaveBeenCalled());
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
