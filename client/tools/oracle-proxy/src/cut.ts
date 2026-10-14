/**
 * Curado de goldens (sprint 01 T2.5): recorta registros de una captura raw por
 * sesion y numeros de linea, re-etiqueta a h1,h2,..., rebasa t a 0, vuelve a
 * anonimizar y valida con lintRecord antes de escribir.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { FixtureChannel, FixtureRecord } from "@dc/protocol";
import {
  anonymizeRecord,
  lintRecord,
  parseRecord,
  serializeRecord,
} from "@dc/protocol";

export interface CutOptions {
  raw: string;
  sessions: string[];
  from?: number;
  to?: number;
  ch?: FixtureChannel;
  out: string;
}

export interface CutResult {
  written: number;
  problems: string[];
}

export function cutFixture(opts: CutOptions): CutResult {
  const lines = readFileSync(opts.raw, "utf8").split("\n");
  const label = new Map(opts.sessions.map((s, i) => [s, `h${i + 1}`]));
  const picked: FixtureRecord[] = [];
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i];
    if (text === undefined || text.trim() === "") continue;
    const lineNo = i + 1;
    if (opts.from !== undefined && lineNo < opts.from) continue;
    if (opts.to !== undefined && lineNo > opts.to) continue;
    const rec = parseRecord(text);
    if (!label.has(rec.s)) continue;
    if (opts.ch !== undefined && rec.ch !== opts.ch) continue;
    picked.push(rec);
  }
  if (picked.length === 0)
    return {
      written: 0,
      problems: [`sin registros para ${opts.sessions.join(",")}`],
    };
  const first = picked[0];
  const base = first === undefined ? 0 : first.t;
  const outLines: string[] = [];
  const problems: string[] = [];
  picked.forEach((rec, idx) => {
    const relabel = label.get(rec.s) ?? rec.s;
    const clean = anonymizeRecord({ ...rec, s: relabel, t: rec.t - base });
    for (const p of lintRecord(clean))
      problems.push(`${opts.out}:${idx + 1}: ${p}`);
    outLines.push(serializeRecord(clean));
  });
  if (problems.length > 0) return { written: 0, problems };
  mkdirSync(dirname(opts.out), { recursive: true });
  writeFileSync(opts.out, `${outLines.join("\n")}\n`, "utf8");
  return { written: outLines.length, problems: [] };
}
