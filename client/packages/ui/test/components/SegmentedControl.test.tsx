import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { SegmentedControl } from "../../src/components/SegmentedControl";

describe("SegmentedControl", () => {
  const items = [
    { value: "clase", label: "Clase", content: <p>Hechizos de clase</p> },
    { value: "comunes", label: "Comunes", content: <p>Hechizos comunes</p> },
  ];

  it("renders a tablist and switches panels on click", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<SegmentedControl items={items} onValueChange={onValueChange} />);

    expect(screen.getByRole("tablist")).toBeDefined();
    expect(screen.getByText("Hechizos de clase")).toBeDefined();

    await user.click(screen.getByRole("tab", { name: "Comunes" }));
    expect(onValueChange).toHaveBeenCalledWith("comunes");
    expect(screen.getByText("Hechizos comunes")).toBeDefined();
  });
});
