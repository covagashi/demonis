import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FrigostSearchButton } from "../../src/hud/FrigostSearchButton";

afterEach(cleanup);

describe("FrigostSearchButton", () => {
  it("FrigostSearchButton disabled in fight", () => {
    const onSearch = vi.fn();
    render(<FrigostSearchButton visible fighting onSearch={onSearch} />);
    const button = screen.getByRole("button", { name: "Fouiller" });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(button);
    expect(onSearch).not.toHaveBeenCalled();
  });

  it("calls searchSpot outside combat", () => {
    const onSearch = vi.fn();
    render(
      <FrigostSearchButton visible fighting={false} onSearch={onSearch} />,
    );
    const button = screen.getByRole("button", { name: "Fouiller" });
    expect(button.getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(button);
    expect(onSearch).toHaveBeenCalledTimes(1);
  });

  it("renders nothing when not visible", () => {
    render(
      <FrigostSearchButton
        visible={false}
        fighting={false}
        onSearch={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button")).toBeNull();
  });
});
