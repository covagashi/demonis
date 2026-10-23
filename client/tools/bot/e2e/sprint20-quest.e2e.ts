/**
 * E2E del sprint 20 (T13), misión sincronizada contra Demonis REAL en docker: el diálogo de la
 * principal con el PNJ de T2 (mapa 10305, plantilla 876, actor -2, `DC-2` -> `DQ3772|...`,
 * `DR3772|3400`, misión 188) hasta el `YHQ`; el `QuestSync` real reenvía el ticket y las dos
 * secundarias, en el mismo mapa, reciben el replay (`Im054;188`, `DV` y el `cs` «sincronizada»).
 * Quita la misión 188 antes y después (`DELQUEST`) y restaura el mundo (`restoreWorld`).
 */

import { afterEach, describe, expect, it } from "vitest";

import { admin } from "../src/flows/admin";
import { restoreWorld, snapshotWorld } from "../src/flows/worldSnapshot";
import type { BotSession } from "../src/session";
import {
  CHARACTERS,
  cleanTeam,
  type HeroTeam,
  IDS,
  lines,
  openHeroTeam,
  sleep,
  waitForIn,
} from "./sprint20-support";

const QUEST_MAP = 10305;
const NPC_ID = -2;
const NPC_TEMPLATE = 876;
const QUESTION = 3772;
const RESPONSE = 3400;
const QUEST = 188;

let open: HeroTeam | null = null;

afterEach(async () => {
  if (open !== null) {
    const team = open;
    open = null;
    await cleanTeam(team);
  }
});

async function delQuest(team: HeroTeam): Promise<void> {
  const gm = team.bot("h1");
  for (const name of CHARACTERS) {
    try {
      await admin(gm, `DELQUEST ${QUEST} ${name}`, { quietMs: 200 });
    } catch {
      // no la tenía
    }
  }
}

/** Celdas vecinas al PNJ (277); la primera que el servidor concede a `bs`. */
async function tpNearNpc(
  gm: BotSession,
  bs: BotSession,
  taken: readonly number[],
): Promise<number> {
  const name = bs.state.character?.name ?? "";
  for (const cell of [263, 291, 292, 262, 276, 278, 248, 306]) {
    if (taken.includes(cell)) continue;
    await admin(gm, `TP ${QUEST_MAP} ${cell} ${name}`, { quietMs: 300 });
    const ok = await bs
      .waitForState(
        (s) =>
          s.map?.id === QUEST_MAP &&
          s.map.loaded &&
          s.actors.get(bs.state.character?.id ?? -1)?.cell === cell,
        { timeoutMs: 4000 },
      )
      .then(() => true)
      .catch(() => false);
    if (ok) return cell;
  }
  throw new Error(`ninguna celda junto al PNJ para ${name}`);
}

describe("sprint20 quest", () => {
  it("sprint20 quest: ticket from the primary replays on both secondaries", async () => {
    const world = await snapshotWorld(CHARACTERS);
    try {
      const team = await openHeroTeam();
      open = team;
      const { harness } = team;
      const [gm, b, c] = IDS.map((id) => team.bot(id));
      if (gm === undefined || b === undefined || c === undefined) {
        throw new Error("faltan sesiones");
      }
      await delQuest(team);
      // Junto al PNJ (celda 277): el servidor no sincroniza a quien está lejos de él.
      const taken: number[] = [];
      for (const bs of [gm, b, c]) {
        taken.push(await tpNearNpc(gm, bs, taken));
      }
      console.log(
        `sprint20 quest: celdas ${JSON.stringify(taken)} (PNJ en 277)`,
      );
      await sleep(harness, 800);
      const npc = gm.state.actors.get(NPC_ID);
      expect(npc?.kind).toBe("npc");
      expect(
        (npc as unknown as { wire: { templateId?: number } }).wire.templateId,
      ).toBe(NPC_TEMPLATE);

      // Diálogo de la principal hasta el `YHQ`.
      const mark = harness.log.mark();
      harness.transport.send("h1", `DC${NPC_ID}`);
      await waitForIn(gm, new RegExp(`^DQ${QUESTION}\\|`), mark, 5000);
      harness.transport.send("h1", `DR${QUESTION}|${RESPONSE}`);
      const yhq = await waitForIn(gm, /^YHQ\|/, mark, 5000);
      harness.transport.send("h1", "DV");
      console.log(
        `sprint20 quest: ${yhq.line.replace(/\|[0-9a-f-]{36}$/, "|<ticket>")}`,
      );

      // El `QuestSync` real reenvía el ticket a las dos secundarias.
      const deadline = harness.clock.now() + 8000;
      while (
        team.questSync.snapshot().notices.length === 0 &&
        harness.clock.now() < deadline
      ) {
        await sleep(harness, 100);
      }
      expect(team.questSync.snapshot().notices.at(-1)).toMatchObject({
        text: "Misión sincronizada en 2 héroes",
        count: 2,
      });
      for (const bs of [b, c]) {
        await waitForIn(
          bs,
          /^cs.*Misión Héroe sincronizada con/,
          mark,
          8000,
        ).catch((err: unknown) => {
          console.log(
            `DEBUG ${bs.id}: ${JSON.stringify(lines(harness, bs, mark, "in").map((e) => e.line.slice(0, 100)))} out=${JSON.stringify(lines(harness, bs, mark, "out").map((e) => e.line))}`,
          );
          throw err;
        });
        const got = lines(harness, bs, mark, "in").map((e) => e.line);
        expect(
          got.some((l) => l === `Im054;${QUEST}`),
          `Im054;${QUEST} en ${bs.id}`,
        ).toBe(true);
        expect(
          got.some((l) => l === "DV"),
          `DV en ${bs.id}`,
        ).toBe(true);
        expect(
          got.some((l) => /^cs.*no sincronizada/.test(l)),
          `cs de rechazo en ${bs.id}`,
        ).toBe(false);
      }
    } finally {
      if (open !== null) {
        const team = open;
        open = null;
        try {
          await delQuest(team);
        } catch {
          // sin consola
        }
        await cleanTeam(team);
      }
      await restoreWorld(world);
    }
  }, 180_000);
});
