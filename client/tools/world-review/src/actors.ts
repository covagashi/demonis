/**
 * Actores del arnés (sprint 13, T6): lang real (`assets-out/lang/es/`), `GM` de
 * `fixtures/scenarios/actors-showcase.jsonl` o generados (prueba de 40 actores) y la cadena real
 * `parseServer -> reduce -> selectWorldActors`.
 */

import {
  type ActorLang,
  createActorLang,
  createInitialState,
  type LangData,
  reduce,
  selectWorldActors,
  type WorldActorModel,
} from "@dc/game-core";

// El arnés no depende de `@dc/protocol` en su `package.json`: se importa la fuente directamente.
import { parseServer } from "../../../packages/protocol/src/index";

/** Familias del lang que leen los actores (`createActorLang`). */
export const ACTOR_LANG_FAMILIES = [
  "items",
  "npc",
  "monsters",
  "rides",
  "names",
  "lang",
] as const;

export async function loadActorLang(locale = "es"): Promise<ActorLang> {
  const data: Record<string, unknown> = {};
  await Promise.all(
    ACTOR_LANG_FAMILIES.map(async (family) => {
      const res = await fetch(`/assets/lang/${locale}/${family}.json`);
      if (res.ok) data[family] = await res.json();
    }),
  );
  return createActorLang(data as LangData);
}

/** Actores de unas líneas `GM` por la cadena real del cliente. */
export function actorsFromLines(
  lines: readonly string[],
  lang: ActorLang,
): ReadonlyMap<number, WorldActorModel> {
  let state = createInitialState("review");
  for (const line of lines) {
    const packet = parseServer(line, { fighting: false });
    if (packet.kind === "malformed") {
      throw new Error(`GM malformado: ${line.slice(0, 80)}`);
    }
    state = reduce(state, packet as Parameters<typeof reduce>[1], 0);
  }
  return selectWorldActors(state, lang);
}

/** Líneas `GM` del escenario de réplica de actores. */
export async function showcaseLines(): Promise<string[]> {
  const res = await fetch("/fixtures/scenarios/actors-showcase.jsonl");
  if (!res.ok) throw new Error(`HTTP ${res.status} actors-showcase.jsonl`);
  const out: string[] = [];
  for (const raw of (await res.text()).split("\n")) {
    if (raw.trim() === "") continue;
    const rec = JSON.parse(raw) as { dir: string; line: string };
    if (rec.dir === "in" && rec.line.startsWith("GM|")) out.push(rec.line);
  }
  return out;
}

export { syntheticLines } from "./synthetic";
