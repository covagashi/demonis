/**
 * PENDIENTE-SERVIDOR: usa `fixtures/scenarios/bot-enter-dctest1.jsonl`, que graba
 *
 *   pnpm bot enter --account dctest1 --record fixtures/scenarios/bot-enter-dctest1.jsonl
 *
 * contra Demonis real. Falla con un mensaje claro mientras el fichero no exista. Proyecto Vitest
 * `transport-golden` (`pnpm test:golden`); `pnpm check` lo excluye. La misma lógica la cubre
 * con datos sintéticos `bot-enter.test.ts`.
 */

import {
  DEFAULT_PARSE_CONTEXT,
  type FixtureRecord,
  parseRecord,
  parseServer,
} from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { ENTER_SENT_PREFIXES, runEnterScenario, toPlain } from "./enterRecords";

const raw = import.meta.glob(
  "../../../../fixtures/scenarios/bot-enter-dctest1.jsonl",
  { query: "?raw", import: "default", eager: true },
);

function load(): {
  records: FixtureRecord[];
  sessionId: string;
  characterId: number;
  mapId: number;
} {
  const text = Object.values(raw)[0];
  expect(
    typeof text,
    "falta fixtures/scenarios/bot-enter-dctest1.jsonl (pnpm bot enter --account dctest1 --record ...)",
  ).toBe("string");
  const records = String(text)
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map(parseRecord);
  const parsed = records
    .filter((r) => r.dir === "in")
    .map((r) => ({ r, p: parseServer(r.line, DEFAULT_PARSE_CONTEXT) }));
  const list = parsed.find((x) => x.p.kind === "char.list");
  const map = parsed.find((x) => x.p.kind === "map.data");
  expect(list, "el escenario no tiene ALK").toBeDefined();
  expect(map, "el escenario no tiene GDM").toBeDefined();
  const characters =
    list?.p.kind === "char.list" ? list.p.characters : undefined;
  const dcuno = characters?.find((c) => c.name === "Dcuno");
  expect(dcuno, "el ALK no incluye a Dcuno").toBeDefined();
  return {
    records,
    sessionId: (records[0] as FixtureRecord).s,
    characterId: (dcuno as { id: number }).id,
    mapId: map?.p.kind === "map.data" ? map.p.mapId : -1,
  };
}

describe("scenario bot-enter-dctest1", () => {
  it("scenario bot-enter-dctest1 reaches world deterministically", async () => {
    const { records, sessionId, characterId, mapId } = load();
    const first = await runEnterScenario(records, { sessionId, characterId });
    expect(first.state.phase).toBe("world");
    expect(first.state.map?.id).toBe(mapId);
    expect(first.state.map?.loaded).toBe(true);
    expect(first.state.character?.name).toBe("Dcuno");
    ENTER_SENT_PREFIXES.forEach((prefix, i) => {
      expect(first.sent[i], `línea ${i}`).toBeDefined();
      expect(first.sent[i]?.startsWith(prefix), `línea ${i}`).toBe(true);
    });
    const second = await runEnterScenario(records, { sessionId, characterId });
    expect(toPlain(second.state)).toEqual(toPlain(first.state));
  });

  it("scenario bot-enter-dctest1 matches snapshot", async () => {
    const { records, sessionId, characterId } = load();
    const { state } = await runEnterScenario(records, {
      sessionId,
      characterId,
    });
    expect(toPlain(state)).toMatchSnapshot();
  });
});
