import type { LeagueView } from "@dc/game-core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { memoryStore, WindowManager } from "../../src/components/Window";
import {
  KolizeumWindow,
  type KolizeumWindowProps,
  seasonTitle,
} from "../../src/panels/league";

afterEach(cleanup);

function makeView(over: Partial<LeagueView> = {}): LeagueView {
  return {
    enabled: true,
    score: {
      season: "2026-11",
      rating: 1137,
      division: 1,
      wins: 5,
      losses: 3,
      attacksToday: 7,
      attacksMax: 20,
      position: 14,
    },
    attacksLeft: 13,
    nextDivisionRating: 1250,
    ghost: { profile: "a", spells: [141] },
    ownSpells: [3, 141, 161, 7],
    queue: { status: "idle", seconds: 0, secondsToGhost: null },
    match: null,
    result: null,
    defenses: [],
    ranking: null,
    rankingLoading: false,
    profile: null,
    profileLoading: false,
    inFight: false,
    ...over,
  };
}

const resolve = {
  className: (id: number) => `Clase ${id}`,
  spellName: (id: number) => `Hechizo ${id}`,
};

function mount(
  view: LeagueView,
  over: Partial<KolizeumWindowProps> = {},
): KolizeumWindowProps {
  const props: KolizeumWindowProps = {
    view,
    resolve,
    onJoin: vi.fn(),
    onLeave: vi.fn(),
    onSaveGhost: vi.fn(),
    onRanking: vi.fn(),
    onProfile: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  render(
    <WindowManager store={memoryStore()}>
      <KolizeumWindow {...props} />
    </WindowManager>,
  );
  return props;
}

const part = (name: string): Element | null =>
  document.querySelector(`[data-part="${name}"]`);

describe("KolizeumWindow, Combatir", () => {
  it("shows the division, the record, the position and the daily attacks", () => {
    mount(makeView());
    expect(part("division")?.textContent).toBe("Plata");
    expect(part("rating")?.textContent).toMatch(/Elo\s*1\s*137/);
    expect(part("record")?.textContent).toBe("5 victorias, 3 derrotas");
    expect(part("position")?.textContent).toBe("Puesto 14");
    expect(part("attacks")?.textContent).toBe("Ataques de hoy: 7 de 20");
    expect(screen.getByText("Siguiente división: 1250 de Elo")).toBeTruthy();
    expect(
      screen.getByText("Temporada: Plata de noviembre de 2026"),
    ).toBeTruthy();
  });

  it("joins the queue and disables the button in a fight or without attacks", () => {
    const props = mount(makeView());
    fireEvent.click(screen.getByRole("button", { name: "Entrar en la cola" }));
    expect(props.onJoin).toHaveBeenCalledTimes(1);
    cleanup();

    const blocked = mount(makeView({ inFight: true }));
    const button = screen.getByRole("button", { name: "Entrar en la cola" });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(button);
    expect(blocked.onJoin).not.toHaveBeenCalled();
    expect(
      screen.getByText("No puedes entrar en la cola durante un combate."),
    ).toBeTruthy();
    cleanup();

    mount(makeView({ attacksLeft: 0 }));
    expect(
      screen.getByText("Has agotado los ataques de hoy. Vuelve mañana."),
    ).toBeTruthy();
  });

  it("shows the live queue with the seconds and the ghost warning, and leaves", () => {
    const props = mount(
      makeView({ queue: { status: "live", seconds: 12, secondsToGhost: 18 } }),
    );
    expect(screen.getByText("Buscando un rival en vivo... 12 s")).toBeTruthy();
    expect(
      screen.getByText(
        "Si en 18 s no aparece nadie, pelearás contra el fantasma de otro jugador.",
      ),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Entrar en la cola" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Salir de la cola" }));
    expect(props.onLeave).toHaveBeenCalledTimes(1);
  });

  it("shows the ghost search", () => {
    mount(
      makeView({
        queue: { status: "ghost", seconds: 31, secondsToGhost: null },
      }),
    );
    expect(
      screen.getByText("Buscando el fantasma de un rival parecido... 31 s"),
    ).toBeTruthy();
    expect(part("ghostWait")).toBeNull();
  });

  it("shows the opponent and the last result", () => {
    mount(
      makeView({
        match: {
          mode: "ghost",
          opponentId: 412,
          name: "Dcuno",
          classId: 2,
          level: 34,
          rating: 1080,
          division: 0,
        },
      }),
    );
    expect(part("match")?.textContent).toContain(
      "Dcuno (fantasma), Clase 2, nivel 34, Elo 1080",
    );
    cleanup();
    mount(
      makeView({
        result: {
          mode: "live",
          won: false,
          change: -9,
          rating: 1128,
          division: 1,
          count: 1,
        },
      }),
    );
    expect(part("result")?.textContent).toContain("Derrota, -9 Elo");
  });

  it("lists the defenses of the ghost", () => {
    mount(
      makeView({
        defenses: [
          {
            attacker: "Dcdos",
            classId: 7,
            level: 33,
            won: true,
            change: 12,
            at: null,
          },
          {
            attacker: "Dcuno",
            classId: 2,
            level: 34,
            won: false,
            change: -9,
            at: 1794823411,
          },
        ],
      }),
    );
    const rows = part("defenses")?.querySelectorAll("li") ?? [];
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain("Tu fantasma ganó, +12 Elo");
    expect(rows[1]?.textContent).toContain("Tu fantasma perdió, -9 Elo");
  });

  it("waits for the league data and lists no defenses", () => {
    mount(makeView({ enabled: false, score: null, attacksLeft: 20 }));
    expect(part("loading")).not.toBeNull();
    expect(
      screen.getByText("Nadie ha atacado a tu fantasma todavía."),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Entrar en la cola" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
  });
});

describe("KolizeumWindow, Mi fantasma", () => {
  const openGhost = (): void => {
    fireEvent.click(screen.getByRole("tab", { name: "Mi fantasma" }));
  };

  it("starts from the saved configuration and saves a new one", () => {
    const props = mount(makeView());
    openGhost();
    const defensive = screen.getByRole("radio", { name: /Defensivo/ });
    expect(
      (screen.getByRole("radio", { name: /Agresivo/ }) as HTMLInputElement)
        .checked,
    ).toBe(true);
    expect(part("saved")?.textContent).toBe("Guardado");
    const save = screen.getByRole("button", { name: "Guardar" });
    expect(save.getAttribute("aria-disabled")).toBe("true");

    fireEvent.click(defensive);
    fireEvent.click(screen.getByRole("checkbox", { name: /Hechizo 161/ }));
    expect(part("saved")?.textContent).toBe("Hay cambios sin guardar");
    fireEvent.click(save);
    expect(props.onSaveGhost).toHaveBeenCalledWith("d", [141, 161]);
  });

  it("numbers the priorities and allows at most 3 spells", () => {
    mount(makeView({ ghost: { profile: "r", spells: [] } }));
    openGhost();
    for (const id of [161, 3, 141]) {
      fireEvent.click(
        screen.getByRole("checkbox", { name: new RegExp(`Hechizo ${id}`) }),
      );
    }
    const priorities = [
      ...document.querySelectorAll('[data-part="priority"]'),
    ].map((e) => e.textContent);
    // En el orden de la lista (3, 141, 161, 7): 3 se marcó segundo, 141 tercero y 161 primero.
    expect(priorities).toEqual(["Prioridad 2", "Prioridad 3", "Prioridad 1"]);
    const fourth = screen.getByRole("checkbox", {
      name: /Hechizo 7/,
    }) as HTMLInputElement;
    expect(fourth.disabled).toBe(true);
  });
});

describe("KolizeumWindow, Clasificación", () => {
  const rows = [
    {
      position: 1,
      playerId: 518,
      name: "Dcdos",
      classId: 7,
      level: 33,
      rating: 1721,
      division: 5 as const,
      wins: 12,
      losses: 3,
    },
    {
      position: 2,
      playerId: 412,
      name: "Dcuno",
      classId: 2,
      level: 34,
      rating: 1088,
      division: 0 as const,
      wins: 9,
      losses: 6,
    },
  ];
  const openRanking = (): void => {
    fireEvent.click(screen.getByRole("tab", { name: "Clasificación" }));
  };

  it("asks for the general page 0 when opened and shows the loading state", () => {
    const props = mount(makeView({ rankingLoading: true }));
    openRanking();
    expect(props.onRanking).toHaveBeenCalledWith("g", null, 0);
    expect(part("loading")).not.toBeNull();
  });

  it("lists the rows and pages with 20 per page", () => {
    const props = mount(
      makeView({
        ranking: { scope: "g", filter: null, page: 0, total: 45, rows },
      }),
    );
    openRanking();
    expect(document.querySelectorAll('[data-part="rows"] li')).toHaveLength(2);
    expect(part("page")?.textContent).toBe("Página 1 de 3");
    expect(
      screen
        .getByRole("button", { name: "Anterior" })
        .getAttribute("aria-disabled"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(props.onRanking).toHaveBeenLastCalledWith("g", null, 1);
  });

  it("switches to the division and class scopes with their filters", () => {
    const props = mount(makeView());
    openRanking();
    fireEvent.click(screen.getByRole("button", { name: "Por división" }));
    expect(props.onRanking).toHaveBeenLastCalledWith("d", 1, 0);
    fireEvent.click(screen.getByRole("button", { name: "Por clase" }));
    expect(props.onRanking).toHaveBeenLastCalledWith("c", 1, 0);
  });

  it("opens a profile with the titles of past seasons", () => {
    const props = mount(
      makeView({
        ranking: { scope: "g", filter: null, page: 0, total: 2, rows },
        profile: {
          playerId: 518,
          name: "Dcdos",
          classId: 7,
          level: 33,
          rating: 1721,
          division: 5,
          wins: 12,
          losses: 3,
          history: [
            { season: "2026-10", division: 5, position: 1 },
            { season: "2026-09", division: 2, position: 31 },
          ],
        },
      }),
    );
    openRanking();
    fireEvent.click(
      screen.getByRole("button", { name: "Ver el perfil de Dcdos" }),
    );
    expect(props.onProfile).toHaveBeenCalledWith(518);
    const history = [
      ...document.querySelectorAll('[data-part="history"] li'),
    ].map((li) => li.textContent);
    expect(history).toEqual([
      "Leyenda de octubre de 2026Puesto 1",
      "Oro de septiembre de 2026Puesto 31",
    ]);
    fireEvent.click(
      screen.getByRole("button", { name: "Volver a la clasificación" }),
    );
    expect(part("rows")).not.toBeNull();
  });

  it("shows a loading profile until it arrives", () => {
    mount(
      makeView({
        ranking: { scope: "g", filter: null, page: 0, total: 2, rows },
        profileLoading: true,
      }),
    );
    openRanking();
    fireEvent.click(
      screen.getByRole("button", { name: "Ver el perfil de Dcuno" }),
    );
    expect(screen.getByText("Cargando el perfil...")).toBeTruthy();
  });
});

describe("seasonTitle", () => {
  it("composes the title from the division and the season id", () => {
    expect(seasonTitle(5, "2026-11")).toBe("Leyenda de noviembre de 2026");
    expect(seasonTitle(0, "2027-01")).toBe("Bronce de enero de 2027");
  });
});
