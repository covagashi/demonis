/**
 * E2E del sprint 29 (T12): diario de misiones, navegación (bordes y Autopilot) y `.fouiller`
 * contra Demonis REAL en docker, con `dctest1`/Dcuno (MJ). Todo con intenciones del núcleo
 * (`questsOpen`, `questDetail`, `edgeGo`, `autopilotTo`, `autopilotCancel`, `searchSpot`) y
 * esperando los paquetes reales (formatos en `sprints/reports/sprint-29-t1.md`).
 *
 * Adaptaciones a T1: Dcuno no tiene misiones, así que se añade la nativa 181 con `ADDQUEST`
 * (el diario la recoge con `questsRefresh`); `YEQ` sale solo tras cargar el mapa; los dos mapas
 * del Autopilot son los de T1 (`YAP|4|-17` desde 7411); `.fouiller` puede responder «Actualmente
 * no se busca ningún préstamo de misión.»: cualquier `cs` de Frigost vale.
 * El mundo se restaura al final con `restoreWorld` (incluye las tablas de Frigost y Gladiatrool).
 * Proyecto Vitest `e2e` (`pnpm test:e2e sprint29`); `pnpm check` no lo ejecuta.
 */

import { describe, expect, it } from "vitest";
import { closeTeam, openTeam, type Team, tp } from "../scripts/sprint20-lib";
import { admin } from "../src/flows/admin";
import {
  restoreWorld,
  snapshotWorld,
  type WorldSnapshot,
  worldChanged,
} from "../src/flows/worldSnapshot";
import type { BotSession } from "../src/session";

const T = { timeoutMs: 10_000 } as const;
const FROM = 7411;

function must(bs: BotSession, intent: Parameters<BotSession["do"]>[0]): void {
  const r = bs.do(intent);
  if (!r.ok) {
    throw new Error(
      `${intent.type} rechazada en ${bs.id}: ${JSON.stringify(r)}`,
    );
  }
}

const stripTags = (html: string): string => html.replace(/<[^>]*>/g, "");

/** Líneas `in`/`out` de la sesión desde `since`. */
const lines = (bs: BotSession, dir: "in" | "out", since: number): string[] =>
  bs.log.entries.flatMap((e) =>
    e.kind === "line" &&
    e.dir === dir &&
    e.sessionId === bs.id &&
    e.seq >= since
      ? [e.line]
      : [],
  );

const sleep = (ms: number): Promise<void> =>
  new Promise((r) => setTimeout(r, ms));

async function quests(a: BotSession): Promise<void> {
  const m0 = a.mark();
  must(a, { type: "questsOpen" });
  await a.waitForPacket((p) => p.kind === "quest.list", { ...T, since: m0 });
  await admin(a, "ADDQUEST 181 Dcuno", { quietMs: 500 });
  await sleep(700);
  const m1 = a.mark();
  must(a, { type: "questsRefresh" });
  await a.waitForPacket(
    (p) => p.kind === "quest.list" && p.quests.some((q) => q.id === 181),
    { ...T, since: m1 },
  );
  const list = a.state.quests.list;
  expect(list?.some((q) => q.id === 181)).toBe(true);
  const first = list?.[0];
  expect(first).toBeDefined();
  if (first === undefined) return;
  const m2 = a.mark();
  must(a, { type: "questDetail", id: first.id });
  await a.waitForPacket((p) => p.kind === "quest.detail" && p.id === first.id, {
    ...T,
    since: m2,
  });
  const detail = a.state.quests.details.get(first.id);
  console.log(
    `sprint29: diario ${list?.length} misión(es), detalle ${first.id} etapa ${detail?.currentStep} objetivos ${detail?.objectives.length}`,
  );
  expect(detail?.currentStep).toBeGreaterThan(0);
  expect(detail?.objectives.length).toBeGreaterThan(0);
  must(a, { type: "questsClose" });
}

async function navigation(t: Team): Promise<void> {
  const a = t.a;
  // Bordes: YEQ sale solo tras la carga del mapa.
  await tp(t, a, FROM, -1);
  await a.waitForState(
    (s) => s.demonis.edges?.mapId === FROM && s.demonis.edges.exits.length > 0,
    T,
  );
  const exit = a.state.demonis.edges?.exits[0];
  expect(exit).toBeDefined();
  if (exit === undefined) return;
  console.log(
    `sprint29: bordes de ${FROM}: ${a.state.demonis.edges?.exits.length}, primera ${exit.dir} celda ${exit.cell}`,
  );
  const m1 = a.mark();
  must(a, { type: "edgeGo", dir: exit.dir });
  await a.waitForState((s) => s.map?.id !== FROM && s.map?.loaded === true, {
    timeoutMs: 30_000,
  });
  const sent = lines(a, "out", m1);
  console.log(`sprint29: edgeGo ${exit.dir} -> mapa ${a.state.map?.id}`);
  expect(sent.some((l) => l.startsWith("YED|"))).toBe(true);
  expect(sent.some((l) => l.startsWith("GKK"))).toBe(true);
  await sleep(1000);

  // Autopilot hasta [4,-17] (dos mapas desde 7411, T1).
  await tp(t, a, FROM, -1);
  await sleep(800);
  const m2 = a.mark();
  must(a, { type: "autopilotTo", x: 4, y: -17 });
  await a.waitForState((s) => s.demonis.autopilot.active, T);
  await a.waitForState(
    (s) =>
      !s.demonis.autopilot.active &&
      lines(a, "in", m2).some((l) =>
        /destination atteinte|llegada/i.test(stripTags(l)),
      ),
    { timeoutMs: 60_000 },
  );
  console.log(`sprint29: Autopilot llegó a ${a.state.map?.id}`);
  expect(a.state.map?.id).not.toBe(FROM);
  expect(a.state.demonis.autopilot.active).toBe(false);
  await sleep(1000);

  // Autopilot + cancelar.
  await tp(t, a, FROM, -1);
  await sleep(800);
  const m3 = a.mark();
  must(a, { type: "autopilotTo", x: 4, y: -14 });
  await a.waitForState((s) => s.demonis.autopilot.active, T);
  await a.waitForState(
    () => lines(a, "in", m3).some((l) => /^GA\d+;1;\d+;a/.test(l)),
    T,
  );
  must(a, { type: "autopilotCancel" });
  expect(a.state.demonis.autopilot.active).toBe(false);
  expect(lines(a, "out", m3)).toContain("YAC");
  await sleep(3000);
  expect(a.state.demonis.autopilot.active).toBe(false);
}

async function fouiller(t: Team): Promise<void> {
  const a = t.a;
  await tp(t, a, 21826, -1);
  await sleep(800);
  const m = a.mark();
  must(a, { type: "searchSpot" });
  const p = await a.waitForPacket(
    (x) =>
      x.kind === "chat.server" &&
      /pr[eé]stamo|Muestras|B[uú]squeda|Recherche/i.test(stripTags(x.html)),
    { timeoutMs: 15_000, since: m },
  );
  if (p.kind !== "chat.server") throw new Error("cs");
  console.log(`sprint29: .fouiller -> ${stripTags(p.html).slice(0, 120)}`);
  expect(lines(a, "out", m)).toContain("BM*|.fouiller|");
}

describe("sprint29", () => {
  it("sprint29 quests and navigation", async () => {
    const snap: WorldSnapshot = await snapshotWorld(["Dcuno"]);
    const t = await openTeam({ accounts: 1, heroes: false });
    try {
      await admin(t.a, "LEVEL 95", { quietMs: 500 });
      await sleep(1500);
      await quests(t.a);
      await navigation(t);
      await fouiller(t);
    } finally {
      await closeTeam(t);
      await sleep(4000);
      const r = await restoreWorld(snap);
      console.log(`sprint29: restauración cambió=${r.changed} ${r.ms} ms`);
    }
    expect(await worldChanged(snap)).toBe(false);
  }, 300_000);
});
