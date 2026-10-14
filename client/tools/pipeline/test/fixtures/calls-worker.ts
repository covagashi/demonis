import fs from "node:fs";

import { allActions, callKey, calls } from "../../src/avm1/calls";
import { iterOps } from "../../src/avm1/iter";
import { parseSwf } from "../../src/swf/parse";

export interface CallsResult {
  file: string;
  calls: Record<string, number>;
  ops: Record<string, number>;
  clipEvents: Record<string, number>;
  error?: string;
}

/** Worker de los tests de paridad AVM1: llamadas literales y censo de opcodes. */
export function run(abs: string): CallsResult {
  const callMap: Record<string, number> = {};
  const ops: Record<string, number> = {};
  const clipEvents: Record<string, number> = {};
  try {
    const sw = parseSwf(fs.readFileSync(abs));
    for (const { body, eventFlags } of allActions(sw)) {
      if (eventFlags !== undefined) {
        const k = eventFlags.toString(16);
        clipEvents[k] = (clipEvents[k] ?? 0) + 1;
      }
      try {
        for (const rec of calls(body)) {
          const k = callKey(rec);
          if (k) callMap[k] = (callMap[k] ?? 0) + 1;
        }
      } catch {
        // mismo tratamiento que spritecalls.py
      }
      try {
        for (const { name } of iterOps(body)) {
          ops[name] = (ops[name] ?? 0) + 1;
        }
      } catch {
        ops.ERR = (ops.ERR ?? 0) + 1;
      }
    }
    return { file: abs, calls: callMap, ops, clipEvents };
  } catch (e) {
    return {
      file: abs,
      calls: callMap,
      ops,
      clipEvents,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}
