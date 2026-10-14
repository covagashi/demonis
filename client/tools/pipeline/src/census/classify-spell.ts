import { createHash } from "node:crypto";

import { allActions } from "../avm1/calls";
import { disasm } from "../avm1/disasm";
import { iterOps, type Pushed } from "../avm1/iter";
import type { SwfFile } from "../swf/types";

export const PROC_STR = new Set([
  "onEnterFrame",
  "attachMovie",
  "duplicateMovieClip",
  "createEmptyMovieClip",
  "setInterval",
  "random",
  "sin",
  "cos",
  "atan2",
  "sqrt",
  "pow",
  "abs",
  "Math",
  "getTimer",
]);

export const PARAM_STR = new Set([
  "cellFrom",
  "cellTo",
  "angle",
  "level",
  "params",
  "_ACTION",
  "displayType",
  "targetSprite",
  "sprite",
]);

export interface SpellResult {
  cls: "timeline" | "parametric" | "procedural" | "noAs";
  pattern?: string;
  params: string[];
  proc: string[];
}

/** Port de spellclassify.py. */
export function classifySpell(sw: SwfFile): SpellResult {
  const strs = new Map<string, number>();
  const norm: string[] = [];
  for (const { body } of allActions(sw)) {
    try {
      for (const { name: op, args } of iterOps(body)) {
        if (op === "Push") {
          for (const a of args as Pushed[]) {
            if (a.t === "str") strs.set(a.v, (strs.get(a.v) ?? 0) + 1);
          }
        }
      }
      norm.push(disasm(body, { normalize: true }).join("\n"));
    } catch {
      strs.set("__ERR__", (strs.get("__ERR__") ?? 0) + 1);
    }
  }
  const hasProc = [...strs.keys()].some((s) => PROC_STR.has(s));
  const hasParam = [...strs.keys()].some((s) => PARAM_STR.has(s));
  const cls: SpellResult["cls"] =
    norm.length === 0
      ? "noAs"
      : hasProc
        ? "procedural"
        : hasParam
          ? "parametric"
          : "timeline";
  const res: SpellResult = {
    cls,
    params: [...strs.keys()].filter((s) => PARAM_STR.has(s)).sort(),
    proc: [...strs.keys()].filter((s) => PROC_STR.has(s)).sort(),
  };
  if (cls === "procedural") {
    const joined = [...norm].sort().join("\n=\n");
    res.pattern = createHash("sha1")
      .update(joined, "utf8")
      .digest("hex")
      .slice(0, 10);
  }
  return res;
}
