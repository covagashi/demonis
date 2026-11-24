/**
 * E2E del sprint 63 (T9): «Recuperar todo» del cofre de recompensas de logros contra Demonis REAL en
 * docker con `dctest1`/Dcuno. La intención `achievementClaimAll` manda `.succes lot <ids>`
 * (`server/game/src/feature/achievements/AchievementRuntime.kt`, `batch`) y el servidor contesta
 * con `ZHA|N` y `ZHA|R` (resumen del lote y lo que queda por reclamar).
 *
 * Para no tocar la experiencia ni las kamas de Dcuno, el test marca como terminados y sin reclamar
 * tres logros de recompensa nula (Prestigio I, III y V: 0 XP y 0 kamas en
 * `server/game/achievements/catalog.json`) que Dcuno no tiene (prestigio 0). Al acabar borra esas
 * filas de `demonis_achievement_completion` y `demonis_achievement_reward` y comprueba que la
 * experiencia, las kamas y el nivel de Dcuno no cambian. No usa `snapshotWorld`/`restoreWorld`: cada
 * entrada de Dcuno cambia `lastConnection` de su gremio y la restauración pararía el game, que
 * comparten otros agentes.
 *
 * Además comprueba lo que arregla la T9 en el cliente: con una vista pedida (filtro «Terminados sin
 * reclamar»), el lote va seguido de una relista (`ZHA|L2`) que ya no trae los recuperados.
 */

import { spawn } from "node:child_process";
import { describe, expect, it } from "vitest";
import { closeTeam, openTeam, type Team } from "../scripts/sprint20-lib";
import { playerIdByName } from "../src/flows/worldSnapshot";
import type { BotSession } from "../src/session";

const T = { timeoutMs: 10_000 } as const;
/** Logros de prestigio con recompensa 0 XP y 0 kamas (scope `CHARACTER`). */
const ZERO_REWARD_IDS = [300101, 300102, 300103] as const;
/** Filtro «Terminados sin reclamar» (`AchievementPresentation.kt`, `matches`). */
const FILTER_COMPLETED = 3;

function sql(statement: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(
      "docker",
      [
        "exec",
        "demonis-mariadb",
        "mariadb",
        "-uroot",
        "-pdemonis",
        "-N",
        "-B",
        "demonis_login",
        "-e",
        statement,
      ],
      { shell: false },
    );
    let output = "";
    child.stdout.on("data", (c: Buffer) => {
      output += c.toString("utf8");
    });
    child.stderr.on("data", (c: Buffer) => {
      output += c.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(output.trim());
      else reject(new Error(`SQL falló: ${output.trim()}`));
    });
  });
}

function must(bs: BotSession, intent: Parameters<BotSession["do"]>[0]): void {
  const r = bs.do(intent);
  if (!r.ok) {
    throw new Error(
      `${intent.type} rechazada en ${bs.id}: ${JSON.stringify(r)}`,
    );
  }
}

async function flow(t: Team): Promise<void> {
  const { a } = t;

  // 0. Vista «Terminados sin reclamar»: los tres preparados.
  const m0 = a.mark();
  must(a, {
    type: "achievementsList",
    page: 0,
    category: 0,
    filter: FILTER_COMPLETED,
  });
  await a.waitForPacket(
    (p) =>
      p.kind === "demonis.achievementList" && p.filter === FILTER_COMPLETED,
    { ...T, since: m0 },
  );
  const listed = (a.state.demonis.achievements.list?.entries ?? []).map(
    (e) => e.id,
  );
  for (const id of ZERO_REWARD_IDS) expect(listed).toContain(id);

  // 1. Cofre: los tres logros preparados están por reclamar.
  const m1 = a.mark();
  must(a, { type: "achievementRewards" });
  await a.waitForPacket((p) => p.kind === "demonis.achievementRewards", {
    ...T,
    since: m1,
  });
  const before = a.state.demonis.achievements.rewards?.entries ?? [];
  const ids = before.map((e) => e.id);
  console.log(
    `sprint63: por reclamar antes ${JSON.stringify(ids)}, contador ${a.state.demonis.achievements.claimable}`,
  );
  for (const id of ZERO_REWARD_IDS) expect(ids).toContain(id);

  // 2. «Recuperar todo» con todas las marcadas, como el diálogo.
  const m2 = a.mark();
  must(a, { type: "achievementClaimAll", ids });
  const r = await a.waitForPacket(
    (p) => p.kind === "demonis.achievementRewards" && p.summary !== "",
    { ...T, since: m2 },
  );
  if (r.kind !== "demonis.achievementRewards") throw new Error("ZHA|R");
  const out = a.log.entries.flatMap((e) =>
    e.kind === "line" &&
    e.dir === "out" &&
    e.sessionId === a.id &&
    e.seq >= m2 &&
    e.line.startsWith("BM*|")
      ? [e.line]
      : [],
  );
  console.log(
    `sprint63: enviado ${JSON.stringify(out)}; resumen «${r.summary}»; quedan ${JSON.stringify(r.entries.map((e) => e.id))}`,
  );
  expect(r.summary).toMatch(/^\d+ reclamada/);
  expect(r.entries).toHaveLength(0);
  await a.waitForState((s) => s.demonis.achievements.claimable === 0, T);
  expect(a.state.demonis.achievements.rewards?.entries).toHaveLength(0);

  // 3. La relista que sigue al lote ya no trae ninguno de los tres.
  const l = await a.waitForPacket(
    (p) =>
      p.kind === "demonis.achievementList" && p.filter === FILTER_COMPLETED,
    { ...T, since: m2 },
  );
  if (l.kind !== "demonis.achievementList") throw new Error("ZHA|L2");
  const after = l.entries.map((e) => e.id);
  console.log(`sprint63: relista tras el lote ${JSON.stringify(after)}`);
  for (const id of ZERO_REWARD_IDS) expect(after).not.toContain(id);
}

describe("sprint63", () => {
  it("sprint63 recuperar todo deja el cofre vacío", async () => {
    const charId = await playerIdByName("Dcuno");
    const owner = `C:${charId}`;
    const idList = ZERO_REWARD_IDS.join(",");
    const remove = `DELETE FROM demonis_achievement_reward WHERE owner_key='${owner}' AND achievement_id IN (${idList}); DELETE FROM demonis_achievement_completion WHERE owner_key='${owner}' AND achievement_id IN (${idList});`;
    // Si un intento anterior se cortó, sus filas se quitan antes de empezar.
    await sql(remove);
    const purse = `SELECT xp, kamas, level FROM players WHERE id=${charId}`;
    const start = await sql(purse);
    await sql(
      `INSERT INTO demonis_achievement_completion(owner_key,achievement_id,completed_at) VALUES ${ZERO_REWARD_IDS.map((id) => `('${owner}',${id},CURRENT_TIMESTAMP(3))`).join(",")};`,
    );
    const t = await openTeam({ accounts: 1, heroes: false });
    try {
      await flow(t);
    } finally {
      await closeTeam(t);
      await sql(remove);
    }
    expect(await sql(purse)).toBe(start);
  }, 180_000);
});
