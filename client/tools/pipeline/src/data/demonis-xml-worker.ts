import fs from "node:fs";

import { sha1 } from "../util/hash";
import { stableStringify } from "../util/json";
import { errorMessage, type WorkerOutcome } from "./common";
import {
  censusTree,
  convertMonster,
  parseXml,
  type XmlCensus,
} from "./demonis-xml-convert";

export interface MonsterItem {
  abs: string;
  rel: string;
  /** id esperado, el del nombre del fichero */
  id: number;
  outAbs: string;
}

export type MonsterResult = WorkerOutcome<{
  jsonSha1: string;
  bytes: number;
  census: XmlCensus;
}>;

/** Convierte un `monsters/<id>.xml`; devuelve también su censo. */
export function run(item: MonsterItem): MonsterResult {
  try {
    const root = parseXml(fs.readFileSync(item.abs, "utf8"), item.rel);
    const census = censusTree(root);
    const monster = convertMonster(root, item.rel);
    if (monster.id !== item.id) {
      throw new Error(
        `${item.rel}: id ${monster.id} distinto del nombre (${item.id})`,
      );
    }
    const buf = Buffer.from(stableStringify(monster), "utf8");
    fs.writeFileSync(item.outAbs, buf);
    return { ok: true, jsonSha1: sha1(buf), bytes: buf.length, census };
  } catch (e) {
    return { ok: false, error: errorMessage(e) };
  }
}
