/**
 * E2E del sprint 41 (telemetría) contra Demonis REAL en docker, con `dctest1`/Dcuno (MJ). Proyecto
 * Vitest `e2e` (`pnpm exec vitest run --project e2e sprint41`); `pnpm check` no lo ejecuta.
 * Necesita el Docker de `server/` con las imágenes del sprint 41 (métricas en `127.0.0.1:9101` y
 * logs JSON en `server/logs/`).
 *
 *  1. Con Dcuno en el mundo, `pippop_players_online` del game es al menos 1.
 *  2. En el horno del mapa 900, una mesa que no es receta (solo harina) recibe `EcEI`: suben
 *     `pippop_job_rejected_total{reason="noRecipe"}` y el log JSON del game tiene la línea
 *     `game.job` con `reason":"noRecipe"`, la receta `285*1` y el personaje (MDC).
 *  3. Harina y agua fabrican pan: sube `pippop_job_crafts_total`.
 */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";
import { closeTeam, openTeam, sleep, tp } from "../scripts/sprint20-lib";
import { admin } from "../src/flows/admin";
import type { BotSession } from "../src/session";

const OVEN = { map: 900, obj: 205, stand: 192, skill: 27 } as const;
const FLOUR = 285;
const WATER = 311;
const T = { timeoutMs: 8000 } as const;
const LOGS = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../../server/logs",
);

async function metric(name: string, labels = ""): Promise<number> {
  const text = await (await fetch("http://127.0.0.1:9101/metrics")).text();
  const line = text.split("\n").find((l) => l.startsWith(`${name}${labels} `));
  return line === undefined ? 0 : Number(line.split(" ")[1]);
}

function jobLines(): Array<Record<string, unknown>> {
  return readdirSync(LOGS)
    .filter((f) => /^game-.*\.jsonl$/.test(f))
    .flatMap((f) => readFileSync(path.join(LOGS, f), "utf8").split("\n"))
    .filter((l) => l.includes('"logger":"game.job"'))
    .map((l) => JSON.parse(l) as Record<string, unknown>);
}

/** Da `quantity` de `template` (nueva pila o sumada a la que ya había) y devuelve la pila. */
async function give(a: BotSession, template: number, quantity: number) {
  const have = (st: BotSession["state"]): number =>
    [...st.inventory.items.values()]
      .filter((i) => i.templateId === template && i.position === -1)
      .reduce((n, i) => n + i.quantity, 0);
  const before = have(a.state);
  await admin(a, `ITEM ${template} ${quantity} ${a.state.character?.name}`, {
    quietMs: 300,
  });
  await a.waitForState((st) => have(st) >= before + quantity, {
    timeoutMs: 5000,
  });
  const item = [...a.state.inventory.items.values()].find(
    (i) => i.templateId === template && i.position === -1,
  );
  if (item === undefined) throw new Error(`ITEM ${template}: sin pila`);
  return item;
}

function must(bs: BotSession, intent: Parameters<BotSession["do"]>[0]): void {
  const r = bs.do(intent);
  if (!r.ok) throw new Error(`${intent.type}: ${JSON.stringify(r)}`);
}

describe("sprint41", () => {
  it("sprint41 job telemetry", async () => {
    const t = await openTeam({ accounts: 1, heroes: false });
    const { a } = t;
    try {
      expect(await metric("pippop_players_online")).toBeGreaterThanOrEqual(1);

      await tp(t, a, OVEN.map, OVEN.stand);
      await sleep(t.h, 800);
      const flour = await give(a, FLOUR, 3);
      const water = await give(a, WATER, 3);
      must(a, { type: "useObject", cell: OVEN.obj, skillId: OVEN.skill });
      await a.waitForState((s) => s.world.craft !== null, T);
      await sleep(t.h, 600);

      const rejected0 = await metric(
        "pippop_job_rejected_total",
        '{reason="noRecipe"}',
      );
      const linesBefore = jobLines().length;
      must(a, { type: "addIngredient", guid: flour.guid, quantity: 1 });
      await a.waitForState((s) => s.world.craft?.ingredients.size === 1, T);
      must(a, { type: "craft" });
      await a.waitForState(
        (s) =>
          s.world.craft?.result !== null &&
          s.world.craft?.result !== undefined &&
          "failed" in s.world.craft.result,
        T,
      );
      await sleep(t.h, 500);
      expect(
        await metric("pippop_job_rejected_total", '{reason="noRecipe"}'),
      ).toBe(rejected0 + 1);
      const fresh = jobLines().slice(linesBefore);
      const line = fresh.find((l) => l.reason === "noRecipe");
      expect(line).toMatchObject({
        level: "WARN",
        event: "craft",
        skill: OVEN.skill,
        recipe: `${FLOUR}*1`,
        player: a.state.character?.name,
        map: OVEN.map,
      });

      const crafts0 = await metric("pippop_job_crafts_total", '{result="ok"}');
      const failed0 = await metric(
        "pippop_job_crafts_total",
        '{result="failed"}',
      );
      await a.waitForState((s) => s.world.craft?.ingredients.size === 0, T);
      must(a, { type: "addIngredient", guid: flour.guid, quantity: 1 });
      await a.waitForState((s) => s.world.craft?.ingredients.size === 1, T);
      must(a, { type: "addIngredient", guid: water.guid, quantity: 1 });
      await a.waitForState((s) => s.world.craft?.ingredients.size === 2, T);
      must(a, { type: "craft" });
      await a.waitForState((s) => (s.world.craft?.crafted ?? 0) === 1, T);
      await sleep(t.h, 500);
      const crafts1 = await metric("pippop_job_crafts_total", '{result="ok"}');
      const failed1 = await metric(
        "pippop_job_crafts_total",
        '{result="failed"}',
      );
      expect(crafts1 + failed1).toBe(crafts0 + failed0 + 1);
      must(a, { type: "leaveExchange" });
      await a.waitForState((s) => s.world.craft === null, T);
    } finally {
      await closeTeam(t);
    }
  });
});
