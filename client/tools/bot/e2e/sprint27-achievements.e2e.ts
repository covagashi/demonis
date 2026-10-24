/**
 * E2E del sprint 27 (T9): logros contra Demonis REAL en docker con `dctest1`/Dcuno. Todo con las
 * intenciones de `@dc/game-core` (`achievementsOpen`, `achievementsList`, `achievementDetail`,
 * `achievementRewards`, `achievementClaim`), que pasan por la cola de comandos de chat (T2).
 * Proyecto Vitest `e2e` (`pnpm test:e2e sprint27`); `pnpm check` no lo ejecuta.
 *
 * Textos reales del game Kotlin (`sprints/reports/sprint-27-t1.md`): primera categoría
 * `Síntesis`; al reclamar, `cs` con «Recompensa de logro reclamada.»; si ya estaba reclamado,
 * «Esta recompensa ya ha sido reclamada.» (`server/game/src/feature/achievements/
 * AchievementRuntime.kt:241`).
 *
 * Reclamar la primera recompensa de `ZHA|R` es irreversible en la base: el test lo hace y lo
 * anota por consola (`sprint27: reclamado id ...`). Si no queda ninguna, comprueba el aviso de
 * «ya reclamada» con el id 3 (reclamado en T1).
 */

import { describe, expect, it } from "vitest";
import { closeTeam, openTeam, type Team } from "../scripts/sprint20-lib";
import {
  restoreWorld,
  snapshotWorld,
  type WorldSnapshot,
  worldChanged,
} from "../src/flows/worldSnapshot";
import type { BotSession } from "../src/session";

const T = { timeoutMs: 8000 } as const;
const MIN_SPACING_MS = 550;

function must(bs: BotSession, intent: Parameters<BotSession["do"]>[0]): void {
  const r = bs.do(intent);
  if (!r.ok) {
    throw new Error(
      `${intent.type} rechazada en ${bs.id}: ${JSON.stringify(r)}`,
    );
  }
}

async function until(
  bs: BotSession,
  pred: Parameters<BotSession["waitForState"]>[0],
): Promise<void> {
  await bs.waitForState(pred, T);
}

const stripTags = (html: string): string => html.replace(/<[^>]*>/g, "");

async function flow(t: Team): Promise<void> {
  const { a } = t;
  const first = a.mark();

  // 1. Abrir: lista de la página 0 con Síntesis la primera.
  must(a, { type: "achievementsOpen" });
  const open = await a.waitForPacket(
    (p) => p.kind === "demonis.achievementList",
    { ...T, since: first },
  );
  if (open.kind !== "demonis.achievementList") throw new Error("lista");
  expect(open.categories[0]?.name).toBe("Síntesis");
  expect(open.page).toBe(0);
  expect(open.entries.length).toBeGreaterThan(0);
  expect(open.entries.length).toBeLessThanOrEqual(7);
  await until(a, (s) => s.demonis.achievements.list?.category === 0);
  expect(a.state.demonis.achievements.claimable).toEqual(expect.any(Number));

  // 2. Categoría 1.
  const m2 = a.mark();
  must(a, { type: "achievementsList", page: 0, category: 1, filter: 0 });
  await a.waitForPacket(
    (p) => p.kind === "demonis.achievementList" && p.category === 1,
    { ...T, since: m2 },
  );
  await until(a, (s) => s.demonis.achievements.list?.category === 1);

  // 3. Detalle del logro 3.
  const m3 = a.mark();
  must(a, { type: "achievementDetail", id: 3 });
  await a.waitForPacket(
    (p) => p.kind === "demonis.achievementDetail" && p.id === 3,
    { ...T, since: m3 },
  );
  expect(a.state.demonis.achievements.detail?.name).toBe("Débutant");

  // 4. Recompensas.
  const m4 = a.mark();
  must(a, { type: "achievementRewards" });
  await a.waitForPacket((p) => p.kind === "demonis.achievementRewards", {
    ...T,
    since: m4,
  });
  const rewards = a.state.demonis.achievements.rewards;
  expect(rewards).not.toBeNull();

  // 5. Reclamar.
  const m5 = a.mark();
  const firstReward = rewards?.entries[0];
  if (firstReward !== undefined) {
    console.log(
      `sprint27: reclamado id ${firstReward.id} (${firstReward.name}), irreversible; pendientes antes ${rewards?.entries.length}`,
    );
    must(a, { type: "achievementClaim", id: firstReward.id });
    await a.waitForPacket(
      (p) =>
        p.kind === "chat.server" &&
        stripTags(p.html).includes("Recompensa de logro reclamada."),
      { timeoutMs: 10_000, since: m5 },
    );
    // Tras el `cs`, el servidor manda la página 0 de Síntesis y la cola reencola la vista pedida.
    await a.waitForPacket(
      (p) => p.kind === "demonis.achievementList" && p.category === 1,
      { timeoutMs: 10_000, since: m5 },
    );
    await until(a, (s) => s.demonis.achievements.list?.category === 1);
  } else {
    console.log("sprint27: sin recompensas pendientes; se prueba el id 3");
    must(a, { type: "achievementClaim", id: 3 });
    await a.waitForPacket(
      (p) =>
        p.kind === "chat.server" &&
        stripTags(p.html).includes("Esta recompensa ya ha sido reclamada."),
      { timeoutMs: 10_000, since: m5 },
    );
  }
  await new Promise((r) => setTimeout(r, 1500));

  // 6. Antiflood: dos `BM*|` consecutivos nunca a menos de 550 ms, y ningún `M10`.
  const bm = a.log.entries.flatMap((e) =>
    e.kind === "line" &&
    e.dir === "out" &&
    e.sessionId === a.id &&
    e.seq >= first &&
    e.line.startsWith("BM*|")
      ? [e]
      : [],
  );
  expect(bm.length).toBeGreaterThanOrEqual(5);
  const gaps = bm.slice(1).map((e, i) => e.t - (bm[i]?.t ?? e.t));
  console.log(
    `sprint27: ${bm.length} BM*|; separaciones (ms) ${JSON.stringify(gaps)}; líneas ${JSON.stringify(bm.map((e) => e.line))}`,
  );
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(MIN_SPACING_MS);
  const m10 = a.log.entries.filter(
    (e) =>
      e.kind === "line" &&
      e.dir === "in" &&
      e.sessionId === a.id &&
      e.seq >= first &&
      e.line === "M10",
  );
  expect(m10).toHaveLength(0);
}

describe("sprint27", () => {
  it("sprint27 achievements flow", async () => {
    const snap: WorldSnapshot = await snapshotWorld(["Dcuno"]);
    const t = await openTeam({ accounts: 1, heroes: false });
    try {
      await flow(t);
    } finally {
      await closeTeam(t);
      await new Promise((r) => setTimeout(r, 4000));
      const r = await restoreWorld(snap);
      console.log(`sprint27: restauración cambió=${r.changed} ${r.ms} ms`);
    }
    expect(await worldChanged(snap)).toBe(false);
  }, 180_000);
});
