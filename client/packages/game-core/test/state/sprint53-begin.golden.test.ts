/**
 * Pruebas reales del sprint 53 (H73, H75): las capturas las grabó
 * `tools/bot/scripts/record-sprint53.ts` (pasos `begin` y `signquest`) contra el Docker de
 * `server/`. `TB` llega al crear un personaje; `GA034<misión>` es lo que manda el enlace
 * «Ponerse en busca de…» de un pergamino.
 */

import { type FixtureRecord, parseRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import { charPickState, feed, worldState } from "../helpers";

const raw = import.meta.glob("../../../../fixtures/golden/**/*.jsonl", {
  query: "?raw",
  import: "default",
  eager: true,
});

function capture(name: string): FixtureRecord[] {
  const entry = Object.entries(raw).find(([path]) =>
    path.endsWith(`/golden/${name}`),
  );
  expect(entry, `falta golden/${name}`).toBeDefined();
  return String((entry as [string, unknown])[1])
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => parseRecord(l));
}

const lines = (records: FixtureRecord[], dir: "in" | "out"): string[] =>
  records.filter((r) => r.dir === dir).map((r) => r.line);

describe("sprint 53: pruebas reales de la bienvenida y del pergamino", () => {
  it("H75: TB comes right after AAA and opens the intro cinematic (tutorial/game-begin)", () => {
    const records = capture("tutorial/game-begin.jsonl");
    expect(lines(records, "out")).toEqual(["AADcnuevo|1|0|-1|-1|-1"]);
    const ins = lines(records, "in");
    expect(ins[0]).toBe("TB");
    const s = feed(reduce, charPickState(), ins);
    expect(s.world.gameBegin).toBe("cinematic");
    expect(s.world.cinematic).toEqual({ id: 8, seq: 1 });
    const done = handleIntent(s, { type: "cinematicEnd" }, 0).state;
    expect(done.world.gameBegin).toBe("welcome");
    expect(
      handleIntent(done, { type: "gameBeginOk" }, 0).state.world.gameBegin,
    ).toBeNull();
  });

  it("H73: GA034<misión> then dV, the server teaches the quest once (document/sign-quest)", () => {
    const records = capture("document/sign-quest.jsonl");
    const outs = lines(records, "out");
    expect(outs).toEqual(["GA03429", "dV", "GA03429", "dV", "GA034999999"]);
    const start = feed(reduce, worldState(), ["dCK61_0802081743"]);
    const sent = handleIntent(
      start,
      { type: "acceptDocumentQuest", questId: 29 },
      0,
    );
    expect(
      sent.effects.flatMap((e) => (e.type === "send" ? [e.line] : [])),
    ).toEqual(outs.slice(0, 2));
    expect(sent.state.world.document).toBeNull();
    // Respuesta real: Im054;29, el PNJ de la misión y, la segunda vez, el aviso de que ya la tiene.
    const ins = lines(records, "in");
    expect(ins).toContain("Im054;29");
    expect(ins.some((l) => l.includes("Ya has aprendido la misión"))).toBe(
      true,
    );
    const after = feed(reduce, sent.state, ins);
    expect(after.world.document).toBeNull();
  });
});
