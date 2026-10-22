/**
 * Escenarios de pelea grabados contra Demonis real (sprint 17, T7):
 * `fixtures/scenarios/fight-duel.jsonl` (duelo `dctest1` contra `dctest2`) y `fight-pvm.jsonl`
 * (`dctest1` contra un grupo de Larvas Azules). Se graban con
 * `DC_RECORD_SCENARIOS=1 pnpm exec vitest run --project e2e sprint17` y se reproducen aquí con
 * `ReplayTransport`, reloj falso y un conductor que lanza las intenciones grabadas
 * (`fightRecords.ts`).
 *
 * `fight-duel.jsonl` falta mientras el servidor no deje empezar un duelo (NPE de
 * `Fight.getMobGroup`, `docs/server-issues.md`): ese caso se activa solo cuando el fichero exista
 * (línea en `docs/backlog.md`).
 */

import { describe, expect, it } from "vitest";

import { parseRecords, runFightScenario } from "./fightRecords";

const raw = import.meta.glob("../../../../fixtures/scenarios/fight-*.jsonl", {
  query: "?raw",
  import: "default",
  eager: true,
});

const rejoinRaw = import.meta.glob(
  "../../../../fixtures/golden/fight/rejoin.jsonl",
  { query: "?raw", import: "default", eager: true },
);

const files = new Map(
  Object.entries(raw).map(([path, text]) => [
    /fight-(\w+)\.jsonl$/.exec(path)?.[1] ?? path,
    parseRecords(text),
  ]),
);

const NAMES = ["duel", "pvm"] as const;

for (const name of NAMES) {
  const records = files.get(name);
  describe(`scenario fight-${name}`, () => {
    it(`scenario fight-${name} replays to same state`, async () => {
      expect(
        records,
        `falta fixtures/scenarios/fight-${name}.jsonl`,
      ).toBeDefined();
      const first = await runFightScenario(records ?? []);
      const second = await runFightScenario(records ?? []);
      for (const [i, a] of first.entries()) {
        const b = second[i];
        expect(a.fightPhases, `${a.id} fases de pelea`).toEqual([
          "placement",
          "active",
          "ended",
        ]);
        expect(a.state.phase).toBe("world");
        expect(
          a.state.fight,
          "la pelea terminó y se volvió al mapa",
        ).toBeNull();
        expect(a.state.pending.fight.gameCreateDue).toBe(false);
        expect(a.snapshots.afterGS).toBeDefined();
        expect(a.snapshots.afterFirstGTM).toBeDefined();
        expect(a.snapshots.afterGE).toBeDefined();
        expect(b?.snapshots).toEqual(a.snapshots);
      }
      expect(first.map((o) => o.snapshots)).toMatchSnapshot();
    });
  });
}

describe("scenario out lines", () => {
  it("scenario out lines match recording", async () => {
    expect(files.has("pvm"), "falta fixtures/scenarios/fight-pvm.jsonl").toBe(
      true,
    );
    for (const name of NAMES) {
      const records = files.get(name);
      if (records === undefined) continue;
      for (const o of await runFightScenario(records)) {
        expect(o.sent, `${name} ${o.id}`).toEqual(o.recorded);
        // Cada familia de la tarea aparece en lo grabado.
        expect(o.recorded.length).toBeGreaterThan(0);
      }
    }
    const pvm = files.get("pvm") ?? [];
    const outs = pvm.filter((r) => r.dir === "out").map((r) => r.line);
    for (const re of [
      /^Gp\d+$/,
      /^GR1$/,
      /^GA001/,
      /^GKK\d+$/,
      /^GA300141;/,
      /^Gt$/,
      /^GC1$/,
    ]) {
      expect(
        outs.some((l) => re.test(l)),
        String(re),
      ).toBe(true);
    }
  });
});

describe("scenario fight-rejoin", () => {
  it("scenario fight-rejoin restores an active fight from GJK 3", async () => {
    const text = Object.values(rejoinRaw)[0];
    expect(typeof text, "falta fixtures/golden/fight/rejoin.jsonl").toBe(
      "string",
    );
    const [o] = await runFightScenario(parseRecords(text));
    const fight = o?.state.fight;
    expect(o?.state.phase).toBe("world");
    expect(fight?.phase).toBe("active");
    expect(fight?.fighters.size).toBe(2);
    expect(fight?.turnOrder).toHaveLength(2);
    // `GTS<id>|<ms>` sin duración total: `turn.total` es `null` (docs/fight.md, desviación 2).
    expect(fight?.turn?.total).toBeNull();
    expect(fight?.turn?.actorId).toBe(fight?.turnOrder[0]);
    // Sin `GP` en una reincorporación: el equipo propio sale de los luchadores.
    expect(fight?.myTeam).toBeNull();
    expect(o?.sent).toEqual(o?.recorded);
  });
});
