import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Gauge, gaugeRatio } from "../src/components/Gauge";

describe("Gauge", () => {
  it("Gauge: renders empty bar when max is 0", () => {
    expect(gaugeRatio(10, 0)).toBe(0);
    const { container } = render(
      <Gauge kind="pods" value={0} max={0} label="Pods" />,
    );
    const fill = container.querySelector("[role=meter] div div") as HTMLElement;
    expect(fill.style.width).toBe("0%");
    expect(screen.getByRole("meter").textContent).toBe("Pods 0 / 0");
  });

  it("Gauge: exposes meter role with values", () => {
    render(<Gauge kind="hp" value={588} max={1176} label="PV" />);
    const meter = screen.getByRole("meter", { name: "PV" });
    expect(meter.getAttribute("aria-valuenow")).toBe("588");
    expect(meter.getAttribute("aria-valuemin")).toBe("0");
    expect(meter.getAttribute("aria-valuemax")).toBe("1176");
    expect(meter.getAttribute("aria-valuetext")).toBe("PV 588 / 1 176");
  });

  it("Gauge: ring variant shows value and max on two lines", () => {
    render(
      <Gauge
        kind="hp"
        variant="ring"
        value={1176}
        max={1176}
        ariaLabel="Vida"
      />,
    );
    const meter = screen.getByRole("meter", { name: "Vida" });
    expect(meter.textContent).toBe("1 1761 176");
  });
});
