/** `measure-processes` (sprint 32, T6): cuentas puras del muestreo de procesos del Héroes Flash. */

import { describe, expect, it } from "vitest";

import {
  intervalCpu,
  markdownTable,
  type ProcSample,
  parseCpuTime,
  summarize,
} from "../scripts/measure-processes";

const p = (pid: number, cpuSeconds: number, rssKb = 1024): ProcSample => ({
  pid,
  name: "x",
  cpuSeconds,
  rssKb,
});

describe("measure-processes", () => {
  it("computes the interval CPU as a percentage of one core", () => {
    // Dos procesos que gastan 0,5 s y 0,25 s en 1 s: 75 % de un núcleo.
    expect(
      intervalCpu([p(1, 10), p(2, 4)], [p(1, 10.5), p(2, 4.25)], 1),
    ).toBeCloseTo(75);
  });

  it("ignores processes that appear or whose counter went backwards", () => {
    expect(intervalCpu([p(1, 10)], [p(1, 9), p(2, 50)], 1)).toBe(0);
    expect(intervalCpu([p(1, 1)], [p(1, 2)], 0)).toBe(0);
  });

  it("parses the ps cputime formats", () => {
    expect(parseCpuTime("0:01.50")).toBeCloseTo(1.5);
    expect(parseCpuTime("12:34")).toBe(754);
    expect(parseCpuTime("1:02:03")).toBe(3723);
    expect(parseCpuTime("2-00:00:10")).toBe(172810);
  });

  it("summarizes the ticks and renders the markdown row", () => {
    const s = summarize([
      { second: 1, cpuPct: 10, memMb: 100, processes: 3 },
      { second: 2, cpuPct: 30, memMb: 300, processes: 4 },
    ]);
    expect(s).toEqual({
      seconds: 2,
      cpuAvgPct: 20,
      cpuPeakPct: 30,
      memAvgMb: 200,
      memPeakMb: 300,
      processesPeak: 4,
    });
    expect(markdownTable("Flash", s)).toContain(
      "| Flash | 2 | 20 % | 30 % | 200 MB | 300 MB | 4 |",
    );
  });
});
