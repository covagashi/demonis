/**
 * E2E del sprint 21 (T9): flujo del personaje contra Demonis REAL en docker, con `dctest1`/Dcuno
 * (MJ) y las intenciones reales de `@dc/game-core`. Proyecto Vitest `e2e`
 * (`pnpm exec vitest run --project e2e sprint21`); `pnpm check` no lo ejecuta.
 *
 * `sprint21 character flow`: prepara con la consola admin (`LEVEL 100`, `KAMAS`, `CAPITAL 20`,
 * `SPELLPOINT 10`), destruye 1 de una pila de 2 (`Od` y `OQ`), reparte `AB11|1` (`As` con
 * vitalidad +1), sube un hechizo (`SB` y `SUK`), coloca y quita de la barra (`SM`/`SR` y `SL`) y
 * comprueba el oficio minero en `JobsState`. Equipar el anillo comprueba que la intención envía
 * `OM<guid>|2`; el eco se espera con un plazo corto y, si no llega, se avisa y se sigue.
 *
 * `sprint21 equip ring round trip`: exige el eco `OM<guid>|2` al equipar y `OM<guid>|` al
 * desequipar. FALLA mientras el servidor tenga el bug de `OM` (`docs/server-issues.md`,
 * `GameClient.kt:1505-1561`); es a propósito (sin `.skip` ni `.fails`).
 *
 * Al terminar destruye solo los objetos creados (nunca `DELINVENTORY`) y restaura el mundo con
 * `resetCharacter` y `restoreWorld`.
 */

import { afterEach, describe, expect, it } from "vitest";

import { admin } from "../src/flows/admin";
import { enterWorld } from "../src/flows/enterWorld";
import { resetCharacter } from "../src/flows/resetCharacter";
import {
  restoreWorld,
  snapshotWorld,
  type WorldSnapshot,
} from "../src/flows/worldSnapshot";
import { type BotHarness, createBotHarness } from "../src/harness";
import { type BotSession, createBotSession } from "../src/session";
import { waitForLine } from "../src/waitFor";

const ACCOUNT = "dctest1";
const CHARACTER = "Dcuno";
/** Anillo Gelano (tipo 9, nivel 60); se equipa en la posición 2 (anillo izquierdo). */
const RING = 2469;
/** Amuleto en Crabe (tipo 1, nivel 24). */
const AMULET = 610;
/** Blé: recurso apilable que Dcuno no tiene, para destruir 1 de 2. */
const WHEAT = 289;
/** Oficio minero: id 24, índice de cliente 1 en el `JS`. */
const MINER = 24;
const RING_POSITION = 2;
/** Plazo corto del eco de `OM` en el flujo principal. */
const OM_ECHO_MS = 2500;
/** Plazo del eco de `OM` en el test que lo exige. */
const OM_STRICT_MS = 4000;
const VITALITY = 125;

interface Run {
  harness: BotHarness;
  bs: BotSession;
  snap: WorldSnapshot;
  created: number[];
}

let current: Run | null = null;

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** Foto del mundo y sesión de `dctest1` en el mundo; reintenta si el login se cierra justo tras otro uso. */
async function open(): Promise<Run> {
  const snap = await snapshotWorld([CHARACTER]);
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const harness = createBotHarness();
    const bs = createBotSession(harness, "h1");
    try {
      await enterWorld(bs, { account: ACCOUNT, character: CHARACTER });
      const run: Run = { harness, bs, snap, created: [] };
      current = run;
      return run;
    } catch (err) {
      lastError = err;
      console.error(
        `sprint21: intento ${attempt} de entrada falló (${(err as Error).message.split("\n")[0]}); reintento en 6 s`,
      );
      bs.dispose();
      await harness.close();
      await sleep(6000);
    }
  }
  throw lastError;
}

/** `ITEM <plantilla> <cantidad>` a uno mismo; devuelve el guid de la pila nueva y lo anota para borrarlo. */
async function give(
  run: Run,
  template: number,
  quantity: number,
): Promise<number> {
  const { bs } = run;
  const before = new Set(bs.state.inventory.items.keys());
  await admin(bs, `ITEM ${template} ${quantity}`, { quietMs: 400 });
  await bs.waitForState(
    (s) =>
      [...s.inventory.items.values()].some(
        (i) => i.templateId === template && !before.has(i.guid),
      ),
    { timeoutMs: 5000 },
  );
  const item = [...bs.state.inventory.items.values()].find(
    (i) => i.templateId === template && !before.has(i.guid),
  );
  if (item === undefined) throw new Error(`ITEM ${template}: sin pila nueva`);
  run.created.push(item.guid);
  return item.guid;
}

/** Líneas `out` de la sesión desde `since`. */
function outLines(run: Run, since: number): string[] {
  return run.harness.log.entries.flatMap((e) =>
    e.kind === "line" &&
    e.dir === "out" &&
    e.sessionId === run.bs.id &&
    e.seq >= since
      ? [e.line]
      : [],
  );
}

/** Espera un eco `in` que cumpla `pred`; `null` si vence el plazo. */
function maybeLine(
  run: Run,
  pred: RegExp,
  since: number,
  timeoutMs: number,
): Promise<string | null> {
  return waitForLine(run.harness.log, run.bs.id, pred, {
    since,
    timeoutMs,
  }).catch(() => null);
}

/** Destruye solo lo creado por el test (`Od`), desconecta, restaura el personaje y el mundo. */
async function close(run: Run): Promise<void> {
  const { bs } = run;
  try {
    for (const guid of run.created) {
      const item = bs.state.inventory.items.get(guid);
      if (item === undefined) continue;
      if (item.position !== -1) {
        bs.do({ type: "unequipItem", guid });
        await sleep(300);
      }
      const left = bs.state.inventory.items.get(guid);
      if (left === undefined) continue;
      bs.harness.transport.send(bs.id, `Od${guid}|${left.quantity}`);
      await bs
        .waitForState((s) => !s.inventory.items.has(guid), { timeoutMs: 3000 })
        .catch(() => undefined);
    }
    await resetCharacter(bs);
  } finally {
    bs.do({ type: "disconnect" });
    bs.dispose();
    await run.harness.close();
    // El game guarda al personaje al cerrar la sesión: espera antes de tocar el SQL.
    await sleep(4000);
    const r = await restoreWorld(run.snap);
    console.log(`sprint21: restauración cambió=${r.changed} ${r.ms} ms`);
  }
}

afterEach(async () => {
  if (current !== null) {
    const run = current;
    current = null;
    await close(run);
  }
}, 120_000);

describe("sprint21", () => {
  it("sprint21 character flow", async () => {
    const run = await open();
    const { bs } = run;
    const warnings: string[] = [];

    // Preparación.
    for (const cmd of [
      "LEVEL 100",
      "KAMAS 100000",
      "CAPITAL 20",
      "SPELLPOINT 10",
    ]) {
      await admin(bs, cmd, { quietMs: 500 });
    }
    await bs.waitForState(
      (s) =>
        s.character?.level === 100 &&
        (s.stats?.capital ?? 0) >= 20 &&
        (s.stats?.spellPoints ?? 0) >= 10,
      { timeoutMs: 8000 },
    );
    const baselineCapital = bs.state.stats?.capital ?? 0;

    // Equipar el anillo: la intención envía `OM<guid>|2`; el eco se espera con plazo corto.
    const ring = await give(run, RING, 1);
    const amulet = await give(run, AMULET, 1);
    expect(bs.state.inventory.items.get(amulet)?.position).toBe(-1);
    {
      const mark = bs.mark();
      const sent = bs.do({
        type: "equipItem",
        guid: ring,
        position: RING_POSITION,
      });
      expect(sent.ok).toBe(true);
      expect(outLines(run, mark)).toContain(`OM${ring}|${RING_POSITION}`);
      const echo = await maybeLine(
        run,
        new RegExp(`^OM${ring}\\|${RING_POSITION}$`),
        mark,
        OM_ECHO_MS,
      );
      if (echo === null) {
        const warning = "servidor sin OM: ver docs/server-issues.md";
        warnings.push(warning);
        console.warn(`AVISO sprint21: ${warning}`);
      } else {
        await bs.waitForState(
          (s) => s.inventory.items.get(ring)?.position === RING_POSITION,
          { timeoutMs: 3000 },
        );
        const mark2 = bs.mark();
        expect(bs.do({ type: "unequipItem", guid: ring }).ok).toBe(true);
        expect(outLines(run, mark2)).toContain(`OM${ring}|-1`);
        await bs.waitForState(
          (s) => s.inventory.items.get(ring)?.position === -1,
          { timeoutMs: 3000 },
        );
      }
    }

    // Destruir 1 de una pila de 2: `Od` y `OQ`.
    {
      const wheat = await give(run, WHEAT, 2);
      expect(bs.state.inventory.items.get(wheat)?.quantity).toBe(2);
      const mark = bs.mark();
      expect(bs.do({ type: "destroyItem", guid: wheat, quantity: 1 }).ok).toBe(
        true,
      );
      expect(outLines(run, mark)).toContain(`Od${wheat}|1`);
      const oq = await waitForLine(run.harness.log, bs.id, /^OQ/, {
        since: mark,
        timeoutMs: 5000,
      });
      expect(oq).toMatch(/^OQ/);
      await bs.waitForState(
        (s) => s.inventory.items.get(wheat)?.quantity === 1,
        { timeoutMs: 3000 },
      );
    }

    // Repartir un punto de vitalidad: `AB11|1` y `As` con vitalidad +1.
    {
      const before = bs.state.stats?.effects[VITALITY]?.base ?? 0;
      const mark = bs.mark();
      expect(bs.do({ type: "boostStat", statId: 11, points: 1 }).ok).toBe(true);
      expect(outLines(run, mark)).toContain("AB11|1");
      await waitForLine(run.harness.log, bs.id, /^As/, {
        since: mark,
        timeoutMs: 5000,
      });
      await bs.waitForState(
        (s) => (s.stats?.effects[VITALITY]?.base ?? 0) === before + 1,
        { timeoutMs: 3000 },
      );
      expect(bs.state.stats?.capital ?? 0).toBeLessThan(baselineCapital);
    }

    // Subir un hechizo: `SB` y `SUK`.
    const spell = [...bs.state.spells.byId.values()].find((s) => s.level === 1);
    if (spell === undefined) throw new Error("sin hechizos de nivel 1");
    {
      const points = bs.state.stats?.spellPoints ?? 0;
      const mark = bs.mark();
      expect(bs.do({ type: "upgradeSpell", spellId: spell.id }).ok).toBe(true);
      expect(outLines(run, mark)).toContain(`SB${spell.id}`);
      await waitForLine(run.harness.log, bs.id, /^SUK/, {
        since: mark,
        timeoutMs: 5000,
      });
      await bs.waitForState((s) => s.spells.byId.get(spell.id)?.level === 2, {
        timeoutMs: 3000,
      });
      // El servidor manda `As` tras `SUK` (`game/GameClient.java:10016-10018`): subir de nivel 1
      // a 2 cuesta 1 punto.
      await bs.waitForState((s) => s.stats?.spellPoints === points - 1, {
        timeoutMs: 3000,
      });
    }

    // Colocar y quitar de la barra: `SM`/`SR` y `SL`.
    {
      const used = new Set(bs.state.spells.shortcuts.keys());
      const free = [20, 21, 22, 23, 24].find((p) => !used.has(p)) ?? 20;
      const mark = bs.mark();
      expect(
        bs.do({ type: "moveSpellShortcut", spellId: spell.id, position: free })
          .ok,
      ).toBe(true);
      expect(outLines(run, mark)).toContain(`SM${spell.id}|${free}`);
      await waitForLine(run.harness.log, bs.id, /^SL/, {
        since: mark,
        timeoutMs: 5000,
      });
      await bs.waitForState((s) => s.spells.shortcuts.get(free) === spell.id, {
        timeoutMs: 3000,
      });
      const mark2 = bs.mark();
      expect(bs.do({ type: "removeSpellShortcut", position: free }).ok).toBe(
        true,
      );
      expect(outLines(run, mark2)).toContain(`SR${free}`);
      await waitForLine(run.harness.log, bs.id, /^SL/, {
        since: mark2,
        timeoutMs: 5000,
      });
      await bs.waitForState((s) => !s.spells.shortcuts.has(free), {
        timeoutMs: 3000,
      });
    }

    // Oficio minero: ya presente en todo personaje (33 oficios), índice de cliente 1.
    {
      await admin(bs, `LJOB ${MINER}`, { quietMs: 500 });
      const mark = bs.mark();
      await admin(bs, `XPJOB ${MINER} 200`, { quietMs: 500 });
      await bs.waitForState(
        (s) => {
          const job = s.jobs.list.find((j) => j.jobId === MINER);
          return job !== undefined && job.xp.cur > 0;
        },
        { timeoutMs: 5000 },
      );
      const miner = bs.state.jobs.list.find((j) => j.jobId === MINER);
      expect(miner).toBeDefined();
      expect(miner?.clientIndex).toBe(1);
      expect(miner?.skills.length).toBeGreaterThan(0);
      const jx = await maybeLine(run, /^JX/, mark, 1000);
      console.log(`sprint21: JX tras XPJOB: ${jx ?? "ausente"}`);
    }

    console.log(
      `sprint21 character flow: ok; avisos=${JSON.stringify(warnings)}`,
    );
  });

  it("sprint21 equip ring round trip", async () => {
    const run = await open();
    const { bs } = run;
    await admin(bs, "LEVEL 100", { quietMs: 500 });
    await bs.waitForState((s) => s.character?.level === 100, {
      timeoutMs: 8000,
    });
    const ring = await give(run, RING, 1);

    const mark = bs.mark();
    expect(
      bs.do({ type: "equipItem", guid: ring, position: RING_POSITION }).ok,
    ).toBe(true);
    expect(outLines(run, mark)).toContain(`OM${ring}|${RING_POSITION}`);
    // Falla de verdad mientras el servidor no conteste (docs/server-issues.md).
    const echo = await waitForLine(
      run.harness.log,
      bs.id,
      new RegExp(`^OM${ring}\\|${RING_POSITION}$`),
      { since: mark, timeoutMs: OM_STRICT_MS },
    );
    expect(echo).toBe(`OM${ring}|${RING_POSITION}`);
    await bs.waitForState(
      (s) => s.inventory.items.get(ring)?.position === RING_POSITION,
      { timeoutMs: 3000 },
    );

    const mark2 = bs.mark();
    expect(bs.do({ type: "unequipItem", guid: ring }).ok).toBe(true);
    expect(outLines(run, mark2)).toContain(`OM${ring}|-1`);
    await waitForLine(run.harness.log, bs.id, new RegExp(`^OM${ring}\\|$`), {
      since: mark2,
      timeoutMs: OM_STRICT_MS,
    });
    await bs.waitForState((s) => s.inventory.items.get(ring)?.position === -1, {
      timeoutMs: 3000,
    });
  });
});
