import { parseRecord } from "@dc/protocol";
import { expect, it } from "vitest";

import { createFakeClock } from "../../src/clock";
import { createReplayTransport } from "../../src/transport/replay";

const raw = import.meta.glob("../../../../fixtures/golden/login/ok.jsonl", {
  query: "?raw",
  import: "default",
  eager: true,
});

// PENDIENTE-USUARIO: falla mientras fixtures/golden/login/ok.jsonl no exista (capturas del
// sprint 01). Proyecto Vitest `transport-golden` (`pnpm test:golden`); `pnpm check` lo excluye.
it("replay of fixtures/golden/login/ok.jsonl delivers HC first", async () => {
  const text = Object.values(raw)[0];
  expect(
    typeof text,
    "falta fixtures/golden/login/ok.jsonl (captura del sprint 01)",
  ).toBe("string");
  const records = String(text)
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map(parseRecord);
  const firstIn = records.find(
    (r) => r.dir === "in" && !r.line.startsWith("<"),
  );
  expect(firstIn, "ok.jsonl no tiene lineas `in`").toBeDefined();
  const sessionId = (firstIn as (typeof records)[number]).s;
  const clock = createFakeClock(0);
  const replay = createReplayTransport(records, { clock, speed: 0 });
  const lines: string[] = [];
  replay.onLine((_s, l) => lines.push(l));
  const opened = replay.open(sessionId, {
    host: "127.0.0.1",
    port: 1135,
    role: "login",
  });
  clock.advance(0);
  await opened;
  expect(lines[0]).toMatch(/^HC[a-z]{32}$/);
});
