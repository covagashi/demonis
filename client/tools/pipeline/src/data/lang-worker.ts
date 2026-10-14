import fs from "node:fs";

import { sha1 } from "../util/hash";
import { stableStringify } from "../util/json";
import {
  cleanGlobals,
  errorMessage,
  evalDataSwf,
  type WorkerOutcome,
} from "./common";

export interface LangItem {
  abs: string;
  rel: string;
  outAbs: string;
}

export type LangResult = WorkerOutcome<{ jsonSha1: string; bytes: number }>;

/** Convierte un SWF de idioma: globales sin marcadores ni FILE_BEGIN/FILE_END. */
export function run(item: LangItem): LangResult {
  try {
    const data = cleanGlobals(evalDataSwf(item.abs), true);
    const text = stableStringify(data);
    const buf = Buffer.from(text, "utf8");
    fs.writeFileSync(item.outAbs, buf);
    return { ok: true, jsonSha1: sha1(buf), bytes: buf.length };
  } catch (e) {
    return { ok: false, error: `${item.rel}: ${errorMessage(e)}` };
  }
}
