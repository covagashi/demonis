import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { getShortcutHandler, useShortcut } from "../../src/index";

function Probe(props: { onFire: () => void; context?: "world" | "fm" }) {
  useShortcut("openInventory", props.onFire, { context: props.context });
  return null;
}

describe("useShortcut", () => {
  it("registers on mount, calls the latest handler and unregisters on unmount", () => {
    const first = vi.fn();
    const second = vi.fn();
    const view = render(<Probe onFire={first} />);
    expect(getShortcutHandler("openInventory")).toBeDefined();
    view.rerender(<Probe onFire={second} />);
    const entry = getShortcutHandler("openInventory");
    entry?.handler(new KeyboardEvent("keydown"));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    view.unmount();
    expect(getShortcutHandler("openInventory")).toBeUndefined();
  });

  it("keeps the declared context", () => {
    const view = render(<Probe onFire={() => {}} context="fm" />);
    expect(getShortcutHandler("openInventory")?.context).toBe("fm");
    view.unmount();
  });
});
