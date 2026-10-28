import { describe, expect, it } from "vitest";

import {
  hardenWebContents,
  isTestPackage,
  remoteDebugArgs,
} from "../../src/main/hardening";

describe("hardening", () => {
  it("remote debugging is refused in a packaged app unless built for e2e", () => {
    expect(isTestPackage({ isPackaged: false, appPackage: null })).toBe(true);
    expect(isTestPackage({ isPackaged: true, appPackage: { name: "x" } })).toBe(
      false,
    );
    expect(isTestPackage({ isPackaged: true, appPackage: null })).toBe(false);
    expect(
      isTestPackage({
        isPackaged: true,
        appPackage: { dcE2E: "true" },
      }),
    ).toBe(false);
    expect(
      isTestPackage({
        isPackaged: true,
        appPackage: { dcE2E: true },
      }),
    ).toBe(true);
  });

  it("remoteDebugArgs finds every remote debugging switch", () => {
    expect(
      remoteDebugArgs([
        "/opt/demonis",
        "--remote-debugging-port=9222",
        "--Remote-Debugging-Pipe",
        "--dc-user-data=x",
        "--remote-debugging-address=0.0.0.0",
      ]),
    ).toEqual([
      "--remote-debugging-port=9222",
      "--Remote-Debugging-Pipe",
      "--remote-debugging-address=0.0.0.0",
    ]);
    expect(remoteDebugArgs(["--login-endpoint=127.0.0.1:1135"])).toEqual([]);
  });

  it("hardenWebContents blocks navigation and new windows", () => {
    const listeners = new Map<
      string,
      (e: { preventDefault(): void; url: string }) => void
    >();
    let openHandler: (() => { action: "deny" }) | null = null;
    const logs: string[] = [];
    hardenWebContents(
      {
        on: (event, fn) => listeners.set(event, fn),
        setWindowOpenHandler: (fn) => {
          openHandler = fn;
        },
      },
      (e) => logs.push(e),
    );
    for (const event of ["will-navigate", "will-redirect"]) {
      let prevented = false;
      listeners.get(event)?.({
        preventDefault: () => {
          prevented = true;
        },
        url: "dca://assets/x.svg",
      });
      expect(prevented, event).toBe(true);
    }
    expect((openHandler as unknown as () => { action: string })()).toEqual({
      action: "deny",
    });
    expect(logs).toEqual([
      "navigation-blocked",
      "navigation-blocked",
      "window-open-blocked",
    ]);
  });
});
