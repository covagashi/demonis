// @vitest-environment jsdom
/** Sprints 44 y 45: tostadas del Kolizeum (`YKZ|M`, `E`, `D`, `L`, `X`) y ventana desde el menú. */

import { reduce } from "@dc/game-core";
import { DEFAULT_PARSE_CONTEXT, parseServer } from "@dc/protocol";
import { SessionProvider } from "@dc/ui";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  LEAGUE_NOTICE_MS,
  LeagueNotices,
} from "../../src/renderer/league/LeagueNotices";
import { type FakeSource, fakeSource, stateWith } from "./shell/harness";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function feed(source: FakeSource, ...lines: string[]): void {
  act(() => {
    let state = source.activeState() as never;
    for (const line of lines) {
      state = reduce(
        state,
        parseServer(line, DEFAULT_PARSE_CONTEXT),
        0,
      ) as never;
    }
    source.set(state);
  });
}

function mount(): FakeSource {
  const source = fakeSource(stateWith("world", null));
  render(
    <SessionProvider source={source}>
      <LeagueNotices />
    </SessionProvider>,
  );
  return source;
}

const texts = (): string[] =>
  [...document.querySelectorAll('[data-notice="league"] p')].map(
    (p) => p.textContent ?? "",
  );

describe("LeagueNotices", () => {
  it("shows nothing until the league speaks", () => {
    mount();
    expect(document.querySelector('[data-notice="league"]')).toBeNull();
  });

  it("announces the opponent, ghost or live", () => {
    const source = mount();
    feed(source, "YKZ|M|ghost|412|Dcuno|2|34|1080|0");
    expect(texts()).toEqual(["Rival encontrado: Dcuno (fantasma)"]);
    feed(source, "YKZ|M|live|518|Dcdos|7|33|1121|1");
    expect(texts()).toEqual([
      "Rival encontrado: Dcuno (fantasma)",
      "Rival encontrado: Dcdos (en vivo)",
    ]);
  });

  it("announces the result with the Elo change", () => {
    const source = mount();
    feed(source, "YKZ|E|ghost|1|+12|1012|0");
    expect(texts()).toEqual(["Victoria, +12 Elo"]);
    feed(source, "YKZ|E|live|0|-9|1003|0");
    expect(texts().at(-1)).toBe("Derrota, -9 Elo");
  });

  it("announces the defenses of my ghost, live and missed", () => {
    const source = mount();
    feed(source, "YKZ|D|Dcdos|7|33|1|+12|1100|1");
    expect(texts()).toEqual(["Tu fantasma ha vencido a Dcdos: +12 Elo"]);
    feed(source, "YKZ|D|Dcuno|2|34|0|-9|1091|1");
    expect(texts().at(-1)).toBe("Tu fantasma ha perdido contra Dcuno: -9 Elo");
    feed(
      source,
      "YKZ|L|1794823411;Dcuno;2;34;0;-9~1794820002;Dcdos;7;31;1;+12",
    );
    expect(texts().at(-1)).toBe(
      "Tu fantasma ha defendido 2 veces mientras no estabas (victorias: 1, derrotas: 1, Elo +3).",
    );
  });

  it("does not announce an empty YKZ|L", () => {
    const source = mount();
    feed(source, "YKZ|L|");
    expect(document.querySelector('[data-notice="league"]')).toBeNull();
  });

  it("explains every YKZ|X code in Spanish", () => {
    const expected: Record<string, string> = {
      disabled: "La liga no está activa en este servidor.",
      level: "Necesitas el nivel 20 para jugar en la liga.",
      limit: "Has agotado los ataques de hoy. Vuelve mañana.",
      fight: "No puedes entrar en la cola en combate ni con otra cola abierta.",
      busy: "Termina lo que estás haciendo (intercambio o diálogo) antes de entrar en la cola.",
      queued: "Ya estás en la cola.",
      none: "No se ha encontrado ningún rival. Prueba de nuevo más tarde.",
      notfound: "No se ha encontrado esa página ni ese perfil.",
    };
    for (const [code, text] of Object.entries(expected)) {
      cleanup();
      const source = mount();
      feed(source, `YKZ|X|${code}`);
      expect(texts()).toEqual([text]);
    }
  });

  it("dismisses with the button and by itself after a while", () => {
    const source = mount();
    feed(source, "YKZ|X|queued", "YKZ|X|busy");
    expect(texts()).toHaveLength(2);
    fireEvent.click(
      screen.getAllByRole("button", { name: "Vale" })[0] as Element,
    );
    expect(texts()).toHaveLength(1);
    act(() => {
      vi.advanceTimersByTime(LEAGUE_NOTICE_MS + 10);
    });
    expect(document.querySelector('[data-notice="league"]')).toBeNull();
  });

  it("shows at most three toasts at once", () => {
    const source = mount();
    feed(source, "YKZ|X|queued", "YKZ|X|busy", "YKZ|X|none", "YKZ|X|limit");
    expect(texts()).toHaveLength(3);
    expect(texts().at(-1)).toBe(
      "Has agotado los ataques de hoy. Vuelve mañana.",
    );
  });
});
