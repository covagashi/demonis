import { parseRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import type { LangData } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import { jobWorkshopSlots } from "../../src/rules/jobSlots";
import {
  selectJobsPage,
  selectJobWorkshopSlots,
} from "../../src/selectors/jobs";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

const raw = import.meta.glob("../../../../fixtures/golden/job/*.jsonl", {
  query: "?raw",
  import: "default",
  eager: true,
});

function goldenIn(name: string): string[] {
  const entry = Object.entries(raw).find(([p]) => p.endsWith(`/${name}.jsonl`));
  return String((entry as [string, unknown])[1])
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => parseRecord(l))
    .filter((r) => r.dir === "in")
    .map((r) => r.line);
}

const sends = (effects: { type: string; line?: string }[]) =>
  effects.filter((e) => e.type === "send").map((e) => e.line);

function learned(): SessionState {
  return feed(reduce, worldState(), goldenIn("learn-miner"));
}

describe("jobs reducer", () => {
  it("keeps client index order", () => {
    const state = learned();
    const list = state.jobs.list;
    expect(list.length).toBe(33);
    expect(list.map((j) => j.clientIndex)).toEqual(list.map((_, i) => i));
    // El minero (24) es el segundo oficio de JS en la captura: índice de cliente 1.
    expect(list[0]?.jobId).toBe(2);
    expect(list[1]?.jobId).toBe(24);
    expect(list[1]?.skills[0]).toMatchObject({ skillId: 24, craft: false });
    expect(list[1]?.skills[1]).toMatchObject({
      skillId: 32,
      craft: true,
      chance: 50,
    });
    // La captura termina con `JX|24;3;140;200;271;` y `JN24|3` (el minero aprende y sube).
    expect(list[1]).toMatchObject({
      level: 3,
      xp: { min: 140, cur: 200, next: 271 },
    });
    expect(list[0]).toMatchObject({
      level: 1,
      xp: { min: 0, cur: 0, next: 50 },
    });
  });

  it("updates one job without reordering", () => {
    const base = learned();
    const next = feed(reduce, base, [
      "JS|24;24~1~3~0~5900,48~3~0~0~54",
      "JX|24;3;140;200;271;",
      "JN24|3",
      "JO1|5|3",
    ]);
    const job = next.jobs.list[1];
    expect(job).toMatchObject({
      jobId: 24,
      clientIndex: 1,
      level: 3,
      xp: { min: 140, cur: 200, next: 271 },
      options: { cheap: true, freeOnFail: false, noResource: true },
      publicSlots: 3,
    });
    expect(job?.skills).toHaveLength(2);
    expect(next.jobs.list.map((j) => j.jobId)).toEqual(
      base.jobs.list.map((j) => j.jobId),
    );
  });

  it("ignores packets for unknown jobs and resets on ASK", () => {
    const base = learned();
    expect(
      feed(reduce, base, ["JN99|3", "JO50|1|1", "JX|99;1;0;0;5;"]),
    ).toEqual(base);
    const again = feed(reduce, base, ["ASK|38|Dcuno|1|8|0|80|-1|-1|-1|"]);
    expect(again.jobs.list).toEqual([]);
  });
});

describe("setJobOptions", () => {
  it("emits JO with option bits", () => {
    const out = handleIntent(
      learned(),
      {
        type: "setJobOptions",
        jobId: 24,
        cheap: true,
        freeOnFail: false,
        noResource: true,
        publicSlots: 3,
      },
      0,
      {},
    );
    expect(out.result).toEqual({ ok: true });
    expect(sends(out.effects)).toEqual(["JO1|5|3"]);
  });

  it("refuses unknown jobs and bad slots", () => {
    const intent = {
      type: "setJobOptions" as const,
      cheap: false,
      freeOnFail: true,
      noResource: false,
    };
    const unknown = handleIntent(
      learned(),
      { ...intent, jobId: 999, publicSlots: 0 },
      0,
      {},
    );
    expect(unknown.result).toEqual({ ok: false, reason: "notFound" });
    const bad = handleIntent(
      learned(),
      { ...intent, jobId: 24, publicSlots: -1 },
      0,
      {},
    );
    expect(bad.result).toEqual({ ok: false, reason: "invalid" });
    const early = handleIntent(
      feed(reduce, worldState(), []),
      { ...intent, jobId: 24, publicSlots: 0 },
      0,
      {},
    );
    expect(early.result).toEqual({ ok: false, reason: "notFound" });
  });
});

describe("job selectors", () => {
  const lang: LangData = {
    jobs: { J: { "2": { n: "Leñador" }, "24": { n: "Minero" } } },
  };

  it("pages by level descending then name", () => {
    const state = feed(reduce, learned(), ["JN24|7", "JN2|7", "JN28|9"]);
    const page = selectJobsPage(state, 0, 8, lang);
    expect(page.total).toBe(33);
    expect(page.pageCount).toBe(5);
    expect(page.jobs).toHaveLength(8);
    expect(page.jobs.map((j) => j.jobId).slice(0, 3)).toEqual([28, 2, 24]);
    const last = selectJobsPage(state, 99, 8, lang);
    expect(last.page).toBe(4);
    expect(last.jobs).toHaveLength(1);
  });

  it("derives workshop slots from the job level", () => {
    expect(
      [1, 9, 10, 19, 20, 39, 40, 60, 80, 99, 100].map(jobWorkshopSlots),
    ).toEqual([2, 2, 3, 3, 4, 4, 5, 6, 7, 7, 9]);
    const state = feed(reduce, learned(), ["JN24|100"]);
    expect(selectJobWorkshopSlots(state, 24)).toBe(9);
    expect(selectJobWorkshopSlots(state, 999)).toBeNull();
  });
});
