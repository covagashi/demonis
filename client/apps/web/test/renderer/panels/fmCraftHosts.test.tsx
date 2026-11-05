// @vitest-environment jsdom
/**
 * Sprint 26, T7: `FmHost` y `CraftHost` comparten el `ECK3` de forjamagia y la fase de `FmState`
 * decide cuál se ve; cerrar cualquiera de las dos pasa por `fmClose`.
 */

import {
  handleIntent,
  type Intent,
  type IntentResult,
  type Session,
  type SessionState,
} from "@dc/game-core";
import {
  memoryStore,
  SessionProvider,
  type SessionSource,
  WindowManager,
} from "@dc/ui";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import {
  LANG,
  opening,
  readyWorld,
  SESSION,
} from "../../../../../packages/game-core/test/fm/fmHelpers";
import { CraftHost } from "../../../src/renderer/panels/CraftHost";
import { FmHost } from "../../../src/renderer/panels/FmHost";
import { clearFmClosing } from "../../../src/renderer/panels/fmClosing";

afterEach(() => {
  cleanup();
  // El cierre en curso es estado de módulo: el `EV` que lo borra no llega en estas pruebas.
  clearFmClosing();
});

interface Harness {
  source: SessionSource;
  state(): SessionState;
  intents: Intent[];
  lines: string[];
  set(next: SessionState): void;
}

function harness(initial: SessionState): Harness {
  let state = initial;
  const listeners = new Set<() => void>();
  const intents: Intent[] = [];
  const lines: string[] = [];
  const notify = (): void => {
    for (const l of [...listeners]) l();
  };
  const session = {
    id: initial.sessionId,
    getState: () => state,
    subscribe: () => () => {},
    do: (intent: Intent): IntentResult => {
      intents.push(intent);
      const o = handleIntent(state, intent, 10_000, LANG);
      if (!o.result.ok) return o.result;
      state = o.state;
      for (const e of o.effects) if (e.type === "send") lines.push(e.line);
      notify();
      return o.result;
    },
    dispose: () => {},
  } as unknown as Session;
  return {
    intents,
    lines,
    state: () => state,
    set(next) {
      state = next;
      notify();
    },
    source: {
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      activeState: () => state,
      active: () => session,
    },
  };
}

function mount(h: Harness): ReactElement {
  return (
    <SessionProvider source={h.source}>
      <WindowManager store={memoryStore()}>
        <CraftHost lang={LANG} assetsBaseUrl="http://assets.invalid" />
        <FmHost lang={LANG} assetsBaseUrl="http://assets.invalid" />
      </WindowManager>
    </SessionProvider>
  );
}

const craftWindow = (c: HTMLElement): Element | null =>
  c.querySelector('[data-window-id="craft"]');
const fmWindow = (c: HTMLElement): Element | null =>
  c.querySelector('[data-window-id="fm"]');

function buttonOf(root: Element | null, text: string): Element {
  const button = Array.from(root?.querySelectorAll("button") ?? []).find(
    (b) => b.textContent === text || b.getAttribute("aria-label") === text,
  );
  if (button === undefined) throw new Error(`sin botón «${text}»`);
  return button;
}

describe("fm and craft hosts", () => {
  it("fm and craft never visible together", async () => {
    const h = harness(opening());
    const { container } = render(mount(h));
    // `opening`: solo la moderna (el `ECK3` creó también el `CraftState` nativo).
    expect(h.state().world.craft).not.toBeNull();
    expect(fmWindow(container)).not.toBeNull();
    expect(craftWindow(container)).toBeNull();
    const seen: [string, boolean, boolean][] = [];
    const record = (label: string): void => {
      const fm = fmWindow(container) !== null;
      const craft = craftWindow(container) !== null;
      seen.push([label, fm, craft]);
      expect(fm && craft).toBe(false);
    };
    record("opening");

    // `ready` -> moderna; "Componentes especiales" -> nativa; "Taller moderno" -> moderna.
    await act(async () => h.set(readyWorld()));
    record("ready");
    expect(fmWindow(container)).not.toBeNull();

    await act(async () => {
      fireEvent.click(buttonOf(fmWindow(container), "Componentes especiales"));
    });
    record("native");
    expect(h.state().demonis.fm?.phase).toBe("native");
    expect(craftWindow(container)).not.toBeNull();
    expect(fmWindow(container)).toBeNull();

    await act(async () => {
      h.source.active()?.do({ type: "fmToModern" });
    });
    record("opening-again");
    expect(h.state().demonis.fm?.phase).toBe("opening");
    expect(craftWindow(container)).toBeNull();
    expect(seen.map(([label]) => label)).toEqual([
      "opening",
      "ready",
      "native",
      "opening-again",
    ]);
  });

  it("closing the native workshop sends fmClose and neither window reopens", async () => {
    const h = harness(readyWorld());
    const { container } = render(mount(h));
    await act(async () => {
      h.source.active()?.do({ type: "fmToNative" });
    });
    expect(craftWindow(container)).not.toBeNull();
    h.intents.length = 0;
    h.lines.length = 0;
    await act(async () => {
      fireEvent.click(buttonOf(craftWindow(container), "Cerrar"));
    });
    expect(h.intents.map((i) => i.type)).toEqual(["fmClose"]);
    // `X` ya se mandó al pasar a nativo: solo queda `EV`; ninguna ventana ni `YFM|S` hasta el `EV`.
    expect(h.lines).toEqual(["EV"]);
    expect(fmWindow(container)).toBeNull();
    expect(craftWindow(container)).toBeNull();
    expect(h.lines.some((l) => l.startsWith("YFM|S"))).toBe(false);
  });

  it("closing the modern workshop sends YFM|X then EV", async () => {
    const h = harness(readyWorld());
    const { container } = render(mount(h));
    h.lines.length = 0;
    await act(async () => {
      fireEvent.click(buttonOf(fmWindow(container), "Cerrar"));
    });
    expect(h.lines).toEqual([`YFM|X|${SESSION}`, "EV"]);
  });
});
