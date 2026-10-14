import fs from "node:fs";

import { parseSwf } from "../../src/swf/parse";

export interface ParseResult {
  file: string;
  error?: string;
}

/** Worker del test `parses every swf under RC without error`. */
export function run(abs: string): ParseResult {
  try {
    parseSwf(fs.readFileSync(abs));
    return { file: abs };
  } catch (e) {
    return {
      file: abs,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}
