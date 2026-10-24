/**
 * E2E del sprint 28 (T9): doble clase, Prestigio y equipamientos rápidos contra Demonis REAL en
 * docker. Todo con intenciones del núcleo (`dualClassQuery/Choose/Remove`, `prestigeOpen`,
 * `quickSetCreate/Save/Equip/Delete`, `setQuickSetShortcut`) y esperando los paquetes reales
 * (formatos en `sprints/reports/sprint-28-t1.md`).
 *
 * Desviación del sprint: `dctest7` no es GM y no puede subir de nivel, así que el paso del
 * Prestigio usa `dctest1`/Dcuno con `LEVEL 200` y el mundo se restaura por SQL al final
 * (`restoreWorld` devuelve nivel, XP y columnas de Prestigio a lo guardado).
 * Proyecto Vitest `e2e` (`pnpm test:e2e sprint28`); `pnpm check` no lo ejecuta.
 */

import { describe, expect, it } from "vitest";
import { closeTeam, openTeam, type Team } from "../scripts/sprint20-lib";
import { admin } from "../src/flows/admin";
import {
  restoreWorld,
  snapshotWorld,
  type WorldSnapshot,
  worldChanged,
} from "../src/flows/worldSnapshot";
import type { BotSession } from "../src/session";

const T = { timeoutMs: 10_000 } as const;

function must(bs: BotSession, intent: Parameters<BotSession["do"]>[0]): void {
  const r = bs.do(intent);
  if (!r.ok) {
    throw new Error(
      `${intent.type} rechazada en ${bs.id}: ${JSON.stringify(r)}`,
    );
  }
}

const stripTags = (html: string): string => html.replace(/<[^>]*>/g, "");

/** Mayor número de hechizos de los `SL` recibidos desde `since` (0 si no hubo ninguno). */
const spellCount = (bs: BotSession, since: number): number =>
  Math.max(
    0,
    ...bs.log.entries.flatMap((e) =>
      e.kind === "line" &&
      e.dir === "in" &&
      e.sessionId === bs.id &&
      e.seq >= since &&
      e.line.startsWith("SL")
        ? [e.line.split(";").filter((s) => s.length > 0).length]
        : [],
    ),
  );

async function dualClass(a: BotSession): Promise<void> {
  const m0 = a.mark();
  must(a, { type: "dualClassQuery" });
  const first = await a.waitForPacket((p) => p.kind === "demonis.dualClass", {
    ...T,
    since: m0,
  });
  if (first.kind !== "demonis.dualClass") throw new Error("YDC");
  console.log(
    `sprint28: YDC inicial principal ${first.primary} secundaria ${first.secondary} permitidas ${first.allowed.join(",")}`,
  );
  if (first.secondary !== 0) {
    const mr = a.mark();
    must(a, { type: "dualClassRemove" });
    await a.waitForPacket(
      (p) => p.kind === "demonis.dualClass" && p.secondary === 0,
      { ...T, since: mr },
    );
  }
  const target = a.state.demonis.dualClass?.allowed[0];
  expect(target).toBeDefined();
  if (target === undefined) return;

  // Elegir: YDC con la secundaria y SL con más hechizos.
  const mc = a.mark();
  must(a, { type: "dualClassChoose", classId: target });
  await a.waitForPacket(
    (p) => p.kind === "demonis.dualClass" && p.secondary === target,
    { ...T, since: mc },
  );
  const spellsChosen = spellCount(a, mc);
  console.log(
    `sprint28: secundaria ${target}; hechizos en el SL tras elegir ${spellsChosen}`,
  );
  expect(spellsChosen).toBeGreaterThan(0);
  expect(a.state.demonis.dualClass?.secondary).toBe(target);
  expect(a.state.demonis.dualClass?.pending).toBeNull();

  // Quitar: SL con menos hechizos, As y YDC con 0.
  const mq = a.mark();
  must(a, { type: "dualClassRemove" });
  await a.waitForPacket(
    (p) => p.kind === "demonis.dualClass" && p.secondary === 0,
    { ...T, since: mq },
  );
  await a.waitForPacket((p) => p.kind === "stats.full", { ...T, since: mq });
  const spellsRemoved = spellCount(a, mq);
  console.log(`sprint28: hechizos en el SL tras quitar ${spellsRemoved}`);
  expect(spellsRemoved).toBeGreaterThan(0);
  expect(spellsRemoved).toBeLessThan(spellsChosen);
  expect(a.state.demonis.dualClass?.secondary).toBe(0);
}

async function prestige(t: Team): Promise<void> {
  const a = t.a;
  await admin(a, "LEVEL 200", { quietMs: 500 });
  await a.waitForState((s) => s.character?.level === 200, T);
  await new Promise((r) => setTimeout(r, 800));
  const m = a.mark();
  must(a, { type: "prestigeOpen" });
  await a.waitForPacket((p) => p.kind === "demonis.prestigeCatalog", {
    ...T,
    since: m,
  });
  await a.waitForState(
    (s) =>
      s.demonis.prestige !== null &&
      s.demonis.prestige.tiers !== null &&
      s.demonis.prestige.tiers.length === s.demonis.prestige.max,
    T,
  );
  const p = a.state.demonis.prestige;
  console.log(
    `sprint28: Prestigio rango ${p?.rank} de ${p?.max}, tiers ${p?.tiers?.length}, activo ${p?.enabled}`,
  );
  expect(p?.max).toBeGreaterThan(0);
  expect(p?.tiers?.length).toBe(p?.max);
}

async function quickSets(a: BotSession): Promise<void> {
  const m1 = a.mark();
  must(a, { type: "quickSetCreate", index: 0, icon: 1, name: "Prueba" });
  await a.waitForPacket(
    (p) => p.kind === "item.quickSet" && p.index === 0 && p.name === "Prueba",
    { ...T, since: m1 },
  );
  expect(a.state.inventory.quickSets.get(0)?.name).toBe("Prueba");
  expect(a.state.inventory.quickSets.get(0)?.icon).toBe(1);

  const m2 = a.mark();
  must(a, { type: "quickSetSave", index: 0 });
  await a.waitForPacket((p) => p.kind === "item.quickSet" && p.index === 0, {
    ...T,
    since: m2,
  });

  const m3 = a.mark();
  must(a, { type: "setQuickSetShortcut", position: 5, index: 0 });
  await a.waitForPacket(
    (p) =>
      p.kind === "item.shortcutAdded" &&
      p.position === 5 &&
      p.shortcut.kind === "quickSet" &&
      p.shortcut.index === 1,
    { ...T, since: m3 },
  );

  const m4 = a.mark();
  must(a, { type: "quickSetEquip", index: 0 });
  await a.waitForPacket(
    (p) =>
      p.kind === "chat.server" &&
      stripTags(p.html).includes("ha sido equipado"),
    { ...T, since: m4 },
  );

  const m5 = a.mark();
  must(a, { type: "quickSetDelete", index: 0 });
  await a.waitForPacket(
    (p) => p.kind === "item.shortcutRemoved" && p.position === 5,
    { ...T, since: m5 },
  );
  await a.waitForPacket(
    (p) => p.kind === "item.quickSet" && p.index === 0 && p.removed,
    { ...T, since: m5 },
  );
  expect(a.state.inventory.quickSets.has(0)).toBe(false);
  const lines = a.log.entries.flatMap((e) =>
    e.kind === "line" && e.dir === "in" && e.sessionId === a.id && e.seq >= m1
      ? [e.line]
      : [],
  );
  expect(lines).toContain("xC0|1|Prueba");
  expect(lines).toContain("OrA5;-1;QS");
  expect(lines).toContain("OrR5");
  expect(lines).toContain("xC0|0|");
}

describe("sprint28", () => {
  it("sprint28 dual class, prestige and quick sets", async () => {
    const snap: WorldSnapshot = await snapshotWorld(["Dcuno"]);
    const t = await openTeam({ accounts: 1, heroes: false });
    try {
      await dualClass(t.a);
      await prestige(t);
      await quickSets(t.a);
    } finally {
      await closeTeam(t);
      await new Promise((r) => setTimeout(r, 4000));
      const r = await restoreWorld(snap);
      console.log(`sprint28: restauración cambió=${r.changed} ${r.ms} ms`);
    }
    expect(await worldChanged(snap)).toBe(false);
  }, 240_000);
});
