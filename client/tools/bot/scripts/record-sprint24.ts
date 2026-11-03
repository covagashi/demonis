/**
 * record-sprint24 [paso ...]  (sprint 24, T1)
 *
 * Graba con el bot contra Demonis REAL (docker) las capturas de los sistemas del mundo (zaap y
 * zaapi, recolección, taller, montura, cercado y casas) en formato C9 anonimizado, sin la consola
 * de admin `BA`/`BAT`. `dctest1`/Dcuno (MJ) hace de administrador y de jugador; `dctest2`/Dcdos (sin
 * rango) es el segundo jugador de las casas. Pasos:
 *
 *   zaap     `zaap/save-list-use`, `zaap/use-error`
 *   zaapi    `zaap/zaapi`
 *   harvest  `job/harvest`
 *   craft    `job/craft-once`, `craft-fail`, `craft-repeat`, `replay`
 *   mount    `mount/equipped`, `mount/park`, `mount/park-sale` (cercado público, skills 175 a 178)
 *   house    `house/map-enter`, `buy`, `code`, `sell`, `trunk-code`
 *
 * Sin argumentos ejecuta todos. Se ejecuta desde `client/`:
 * `pnpm exec tsx tools/bot/scripts/record-sprint24.ts [paso ...] [--no-restore]`. Requiere el
 * Docker de `server/` levantado. Foto del mundo con `snapshotWorld` al empezar (personajes con su
 * montura y zaaps, casas, cofres, cercados y monturas) y `restoreWorld` al terminar (se omite con
 * `--no-restore`, solo para desarrollar el script).
 *
 * Mapas, celdas y habilidades (se eligieron mirando `demonis_game.maps` descifrado y
 * `area/map/GameCase.java:760-1222`, `canDoAction`: la habilidad exige el gfx del objeto de la celda):
 *   zaap     mapa 10297 [1,3] (zaap gfx 7000 en la celda 214, llegada 199) y 10304 [5,0] (celda 124, llegada 138)
 *   zaapi    mapa 4179 [-28,-58] Bonta (gfx 7030 en la 279) y 4216 [-33,-60] (celda 649)
 *   harvest  mapa 10304: trigo (gfx 7511, skill 45) en la celda 336
 *   craft    mapa 900 [3,0] panadería: horno (gfx 7001, skill 27 «Cocer pan») en la celda 205
 *   mount    cercado público 8743 [-38,-57]: objeto gfx 6767 en la celda 586 (skills 175 a 178)
 *   house    casa 68 «Petite Maison» (puerta: mapa 30 celda 309, gfx 6701; interior 1524 con cofre
 *            gfx 7350 en la 314), 2 000 000 de kamas
 * Consola admin usada: `TP`, `KAMAS`, `ITEM` (`CommandAdmin.java`). Montura: `ITEM 7811 1` da el
 * certificado de dragopavo pelirrojo (tipo `ITEM_TYPE_CERTIF_MONTURE`; `CommandAdmin.java:2243-2251`
 * crea la montura con `new Mount(color, owner, false)` y `setToMax`).
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";

import { admin } from "../src/flows/admin";
import {
  restoreWorld,
  snapshotWorld,
  type WorldSnapshot,
} from "../src/flows/worldSnapshot";
import type { BotSession } from "../src/session";
import {
  closeTeam,
  dump,
  entries,
  type LineEntry,
  openTeam,
  ownId,
  send,
  sleep,
  type Team,
  tp,
  waitLine,
} from "./sprint20-lib";

const NAMES = ["Dcuno", "Dcdos"] as const;

const ZAAP_A = { map: 951, obj: 141, stand: 126 } as const;
const ZAAP_B = { map: 2191, obj: 185, stand: 200 } as const;
/** Zaap de otra superárea (Incarnam) desde Amakna: `WUE`. */
const WUE_MAP = 10304;
const ZAAPI_A = { map: 4179, obj: 279 } as const;
const ZAAPI_B = { map: 4216, obj: 649 } as const;
const WHEAT = { map: 10304, obj: 336, stand: 321, skill: 45 } as const;
/** Cercado privado en venta (4216 [-33,-60]): objeto gfx 6767 en la celda 283, 785 000 kamas. */
const SALE_PARK = { map: 4216, obj: 283 } as const;
const OVEN = { map: 900, obj: 205, stand: 192, skill: 27 } as const;
const PARK = { map: 8743, obj: 586 } as const;
const HOUSE = {
  id: 68,
  doorMap: 30,
  doorCell: 309,
  standA: 324,
  standB: 338,
  inside: 1524,
  chest: 314,
  price: 2_000_000,
} as const;

const summary: string[] = [];
const notes: string[] = [];

function note(msg: string): void {
  notes.push(msg);
  console.log(`NOTA ${msg}`);
}

function saved(r: { file: string; lines: number; inLines: number }): void {
  summary.push(`${r.file}: ${r.lines} líneas (${r.inLines} in)`);
  console.log(`GRABADO ${r.file} ${r.lines} líneas (${r.inLines} in)`);
  if (r.inLines === 0) throw new Error(`${r.file}: sin líneas in`);
}

function show(t: Team, label: string, since: number, bs: BotSession): void {
  console.log(`${label} (${bs.state.character?.name ?? bs.id}):`);
  for (const e of entries(t, since, [bs])) {
    console.log(`   ${e.dir === "in" ? "<" : ">"} ${e.line.slice(0, 200)}`);
  }
}

const settle = (t: Team, ms = 500): Promise<void> => sleep(t.h, ms);

/** Manda y espera (o no) una respuesta; nunca lanza por silencio. */
async function exchange(
  t: Team,
  bs: BotSession,
  line: string,
  re: RegExp | null,
  settleMs = 350,
): Promise<string | null> {
  const m = bs.mark();
  send(t, bs, line);
  let hit: string | null = null;
  if (re !== null) {
    hit = await waitLine(bs, re, m, "in", 3000)
      .then((e) => e.line)
      .catch(() => null);
    if (hit === null) note(`sin respuesta a ${line} (${re})`);
  }
  await sleep(t.h, settleMs);
  return hit;
}

/** `GA500<celda>;<habilidad>` (`GameClient.java:6559-6561`). */
const ga = (cell: number, skill: number): string => `GA500${cell};${skill}`;

/** Vuelca solo las líneas cuyo `seq` cae en alguno de los rangos `[desde, hasta)`. */
function dumpRanges(
  t: Team,
  sessions: readonly BotSession[],
  rel: string,
  ranges: readonly (readonly [number, number])[],
): void {
  const first = Math.min(...ranges.map((r) => r[0]));
  saved(
    dump(t, first, sessions, rel, {
      filter: (e: LineEntry) =>
        ranges.some(([a, b]) => e.seq >= a && e.seq < b),
    }),
  );
}

interface Stack {
  guid: number;
  template: number;
  quantity: number;
}

/** Pilas que llegaron por `OAKO<guid>~<plantilla>~<cantidad>~...` (todo en hex). */
function oakoStacks(t: Team, bs: BotSession, since: number): Stack[] {
  const out: Stack[] = [];
  for (const e of entries(t, since, [bs], "in")) {
    if (!e.line.startsWith("OAKO")) continue;
    for (const block of e.line.slice(4).split("*")) {
      const m = /^([0-9a-f]+)~([0-9a-f]+)~([0-9a-f]+)~/.exec(block);
      if (m === null) continue;
      out.push({
        guid: Number.parseInt(m[1] ?? "", 16),
        template: Number.parseInt(m[2] ?? "", 16),
        quantity: Number.parseInt(m[3] ?? "", 16),
      });
    }
  }
  return out;
}

/** `ITEM <plantilla> <cantidad> <nombre>` desde la consola de la principal; devuelve la pila nueva. */
async function giveItem(
  t: Team,
  target: BotSession,
  template: number,
  quantity: number,
): Promise<Stack> {
  const since = target.mark();
  const sinceHarness = t.h.log.mark();
  const name = target.state.character?.name ?? "";
  await admin(t.a, `ITEM ${template} ${quantity} ${name}`, { quietMs: 250 });
  await waitLine(target, /^OAKO/, since, "in", 5000).catch(() => {
    throw new Error(`ITEM ${template} ${quantity}: sin OAKO`);
  });
  const stack = oakoStacks(t, target, sinceHarness).find(
    (s) => s.template === template,
  );
  if (stack === undefined) throw new Error(`ITEM ${template}: sin OAKO`);
  return stack;
}

async function kamasOf(t: Team, bs: BotSession): Promise<number> {
  void t;
  return bs.state.inventory.kamas;
}

async function giveKamas(
  t: Team,
  target: BotSession,
  amount: number,
): Promise<void> {
  const name = target.state.character?.name ?? "";
  await admin(t.a, `KAMAS ${amount} ${name}`, { quietMs: 250 });
}

/** Espera a estar cargado en el mapa `mapId`. */
async function inMap(bs: BotSession, mapId: number): Promise<void> {
  await bs.waitForState((s) => s.map?.id === mapId && s.map.loaded, {
    timeoutMs: 15_000,
  });
}

// ---------------------------------------------------------------- zaap
async function stepZaap(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    // Kamas suficientes para el trayecto (100) y el intento a Incarnam (WUE), sin depender de la BD.
    const top = 3000 - (await kamasOf(t, t.a));
    if (top !== 0) await giveKamas(t, t.a, top);
    await tp(t, t.a, ZAAP_A.map, ZAAP_A.stand);
    await settle(t, 700);

    // save-list-use: guardar posición (44), abrir (114), usar (WU), abrir y cerrar con WV.
    {
      const mark = t.h.log.mark();
      await exchange(t, t.a, ga(ZAAP_A.obj, 44), /^Im06/);
      await exchange(t, t.a, ga(ZAAP_A.obj, 114), /^WC/);
      const m = t.a.mark();
      send(t, t.a, `WU${ZAAP_B.map}`);
      await waitLine(t.a, /^WV/, m, "in", 5000).catch(() =>
        note("sin WV tras WU"),
      );
      await inMap(t.a, ZAAP_B.map);
      await settle(t, 800);
      await exchange(t, t.a, ga(ZAAP_B.obj, 114), /^WC/);
      await exchange(t, t.a, "WV", /^WV/);
      await settle(t);
      show(t, "save-list-use", mark, t.a);
      saved(dump(t, mark, [t.a], "golden/zaap/save-list-use.jsonl"));
    }

    // use-error: sin kamas (silencio), el mapa actual (silencio), un mapa que no se conoce
    // (silencio) y un zaap de otra superárea (WUE).
    {
      const kamas = await kamasOf(t, t.a);
      await tp(t, t.a, ZAAP_A.map, ZAAP_A.stand);
      await settle(t, 700);
      // Los `Ow`/`As` de la consola admin no se graban (rangos por `seq`).
      const s0 = t.h.log.mark();
      await exchange(t, t.a, ga(ZAAP_A.obj, 114), /^WC/);
      const e0 = t.h.log.mark();
      await giveKamas(t, t.a, -kamas);
      await settle(t);
      const s1 = t.h.log.mark();
      await exchange(t, t.a, `WU${ZAAP_B.map}`, null, 800);
      const e1 = t.h.log.mark();
      await giveKamas(t, t.a, kamas);
      await settle(t);
      const s2 = t.h.log.mark();
      await exchange(t, t.a, `WU${ZAAP_A.map}`, null, 800);
      await exchange(t, t.a, "WU4", null, 800);
      await exchange(t, t.a, `WU${WUE_MAP}`, /^WUE/, 800);
      await exchange(t, t.a, "WV", /^WV/);
      await settle(t);
      const e2 = t.h.log.mark();
      show(t, "use-error", s0, t.a);
      dumpRanges(t, [t.a], "golden/zaap/use-error.jsonl", [
        [s0, e0],
        [s1, e1],
        [s2, e2],
      ]);
    }
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- zaapi
async function stepZaapi(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    await tp(t, t.a, ZAAPI_A.map, -1);
    await settle(t, 700);
    const mark = t.h.log.mark();
    const list = await exchange(t, t.a, ga(ZAAPI_A.obj, 157), /^Wc/);
    console.log(`Wc: ${list}`);
    await exchange(t, t.a, "Wv", /^Wv/);
    await exchange(t, t.a, ga(ZAAPI_A.obj, 157), /^Wc/);
    // Un destino que no está en la lista: silencio (el servidor lo valida por área, no por lista).
    const m = t.a.mark();
    send(t, t.a, `Wu${ZAAPI_B.map}`);
    await waitLine(t.a, /^Wv/, m, "in", 5000).catch(() =>
      note("sin Wv tras Wu"),
    );
    await inMap(t.a, ZAAPI_B.map);
    await settle(t, 800);
    await exchange(t, t.a, ga(ZAAPI_B.obj, 157), /^Wc/);
    await exchange(t, t.a, "Wv", /^Wv/);
    await settle(t);
    show(t, "zaapi", mark, t.a);
    saved(dump(t, mark, [t.a], "golden/zaap/zaapi.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- harvest
async function stepHarvest(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    await tp(t, t.a, WHEAT.map, WHEAT.stand);
    await settle(t, 800);
    const mark = t.h.log.mark();
    const m = t.a.mark();
    send(t, t.a, ga(WHEAT.obj, WHEAT.skill));
    const start = await waitLine(t.a, /^GA/, m, "in", 5000);
    console.log(`inicio: ${start.line}`);
    const gaId = /^GA(\d+);501/.exec(start.line)?.[1];
    const duration = Number(/,(\d+)$/.exec(start.line)?.[1] ?? 0);
    if (gaId === undefined) {
      note(`no hay GA;501 de recolección: ${start.line}`);
    } else {
      await sleep(t.h, duration + 400);
      send(t, t.a, `GKK${gaId}`);
      await waitLine(t.a, /^IQ/, m, "in", 5000).catch(() =>
        note("sin IQ tras GKK"),
      );
    }
    await settle(t, 1200);
    show(t, "harvest", mark, t.a);
    saved(dump(t, mark, [t.a], "golden/job/harvest.jsonl"));
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- craft
async function stepCraft(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    await tp(t, t.a, OVEN.map, OVEN.stand);
    await settle(t, 800);
    const flour = await giveItem(t, t.a, 285, 12);
    const water = await giveItem(t, t.a, 311, 12);
    console.log(`harina ${flour.guid}, agua ${water.guid}`);
    const open = async (): Promise<void> => {
      await exchange(t, t.a, ga(OVEN.obj, OVEN.skill), /^ECK/, 600);
    };

    // craft-once: EMO+ de los dos ingredientes, EK, cierre con EV.
    {
      const mark = t.h.log.mark();
      await open();
      await exchange(t, t.a, `EMO+${flour.guid}|1`, /^EMK/);
      await exchange(t, t.a, `EMO+${water.guid}|1`, /^EMK/);
      await exchange(t, t.a, "EK", /^Ec/, 900);
      await settle(t, 600);
      await exchange(t, t.a, "EV", /^EV/);
      await settle(t);
      show(t, "craft-once", mark, t.a);
      saved(dump(t, mark, [t.a], "golden/job/craft-once.jsonl"));
    }

    // craft-fail: EMO- (parcial y total) y una sola harina, que no es ninguna receta de la panadería (EcEI).
    {
      const mark = t.h.log.mark();
      await open();
      // Poner 3, quitar 1 (EMKO+ con la cantidad que queda), quitar el agua que aún no se puso (sin respuesta),
      // poner el agua y quitarla entera (EMKO-), y probar con la harina sola.
      await exchange(t, t.a, `EMO+${flour.guid}|3`, /^EMK/);
      await exchange(t, t.a, `EMO-${flour.guid}|2`, /^EMK/);
      await exchange(t, t.a, `EMO-${water.guid}|1`, null, 300);
      await exchange(t, t.a, `EMO+${water.guid}|1`, /^EMK/);
      await exchange(t, t.a, `EMO-${water.guid}|1`, /^EMK/);
      await exchange(t, t.a, "EK", /^Ec/, 900);
      await settle(t, 600);
      await exchange(t, t.a, "EV", /^EV/);
      await settle(t);
      show(t, "craft-fail", mark, t.a);
      saved(dump(t, mark, [t.a], "golden/job/craft-fail.jsonl"));
    }

    // craft-repeat: EMR5 sin EK previo y, en otra serie, EMr justo después.
    {
      const mark = t.h.log.mark();
      await open();
      await exchange(t, t.a, `EMO+${flour.guid}|1`, /^EMK/);
      await exchange(t, t.a, `EMO+${water.guid}|1`, /^EMK/);
      await exchange(t, t.a, "EMR5", /^Ea/, 600);
      await settle(t, 1500);
      await exchange(t, t.a, `EMO+${flour.guid}|1`, /^EMK/);
      await exchange(t, t.a, `EMO+${water.guid}|1`, /^EMK/);
      await exchange(t, t.a, "EMR4", null, 0);
      send(t, t.a, "EMr");
      await settle(t, 1800);
      await exchange(t, t.a, "EV", /^EV/);
      await settle(t);
      show(t, "craft-repeat", mark, t.a);
      saved(dump(t, mark, [t.a], "golden/job/craft-repeat.jsonl"));
    }

    // replay: se fabrica una vez y EL vuelve a poner los ingredientes de la última receta.
    {
      const mark = t.h.log.mark();
      await open();
      await exchange(t, t.a, `EMO+${flour.guid}|1`, /^EMK/);
      await exchange(t, t.a, `EMO+${water.guid}|1`, /^EMK/);
      await exchange(t, t.a, "EK", /^Ec/, 900);
      await settle(t, 600);
      await exchange(t, t.a, "EL", /^EMK/, 600);
      await exchange(t, t.a, "EK", /^Ec/, 900);
      await settle(t, 600);
      await exchange(t, t.a, "EV", /^EV/);
      await settle(t);
      show(t, "replay", mark, t.a);
      saved(dump(t, mark, [t.a], "golden/job/replay.jsonl"));
    }
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- mount
async function stepMount(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    await tp(t, t.a, PARK.map, -1);
    await settle(t, 800);
    // Montar exige nivel 60 (`Player.java:5133`); el nivel se restaura con `restoreWorld`.
    await admin(t.a, "LEVEL 60", { quietMs: 600 });
    await settle(t, 800);
    const cert = await giveItem(t, t.a, 7811, 1);
    console.log(`certificado ${cert.guid}`);
    const mountIdOf = (line: string | null): number | null => {
      const m = /^E[ef][+~](-?\d+):/.exec(line ?? "");
      return m === null ? null : Number(m[1]);
    };

    const mark = t.h.log.mark();
    const parkFrom = mark;
    await exchange(t, t.a, ga(PARK.obj, 175), /^ECK16/, 900);
    // Certificado -> establo.
    const c1 = await exchange(t, t.a, `ErC${cert.guid}`, /^Ee/);
    const id = mountIdOf(c1);
    if (id === null)
      throw new Error(`sin Ee+ al guardar el certificado: ${c1}`);
    console.log(`montura ${id}`);
    // Establo -> cercado y vuelta.
    await exchange(t, t.a, `Efp${id}`, /^Ef/);
    await exchange(t, t.a, `Rp${id}`, /^Rd/);
    await settle(t, 600);
    await exchange(t, t.a, `Efg${id}`, /^Ef/);
    // Establo -> equipada (queda para la ronda de monta) y equipada -> establo.
    await exchange(t, t.a, `Erg${id}`, /^Re/);
    await settle(t, 400);
    await exchange(t, t.a, `Erp${id}`, /^Re/);
    // Establo -> certificado y certificado -> establo.
    const toCert = t.a.mark();
    await exchange(t, t.a, `Erc${id}`, /^Ee-/);
    const sinceH = t.h.log.mark();
    void sinceH;
    await settle(t, 400);
    const cert2 = oakoStacks(t, t.a, parkFrom).find(
      (s) => s.template === 7811 && s.guid !== cert.guid,
    );
    void toCert;
    if (cert2 === undefined) {
      note("no llegó el segundo certificado (Erc)");
    } else {
      await exchange(t, t.a, `ErC${cert2.guid}`, /^Ee/);
    }
    const parkTo = t.h.log.mark();

    // Equipar, cerrar el cercado y probar la montura.
    const equipFrom = t.h.log.mark();
    await exchange(t, t.a, `Erg${id}`, /^Re/);
    await settle(t, 400);
    await exchange(t, t.a, "EV", /^EV/);
    await settle(t, 500);
    await exchange(t, t.a, "Rr", /^Rr/);
    await settle(t, 500);
    await exchange(t, t.a, "Rr", /^Rr/);
    await settle(t, 500);
    await exchange(t, t.a, "Rx50", /^Rx/);
    await exchange(t, t.a, "RnPippoplo", /^Rn/);
    await exchange(t, t.a, `Rd${-id}|0`, /^Rd/);
    await exchange(t, t.a, "Rc", /^Re/);
    // Liberar la montura de prueba (Rf): el servidor la borra de la BD.
    await exchange(t, t.a, "Rf", /^Re/);
    await settle(t, 400);
    const equipTo = t.h.log.mark();
    show(t, "mount", mark, t.a);
    dumpRanges(t, [t.a], "golden/mount/park.jsonl", [[parkFrom, parkTo]]);
    dumpRanges(t, [t.a], "golden/mount/equipped.jsonl", [[equipFrom, equipTo]]);

    // park-sale: cercado público (skills 176 a 178: Im196, Im194) y cercado privado en venta del
    // mapa 4216 [-33,-60] (objeto gfx 6767 en la 283, precio 785 000): sin gremio (Im1135), no es
    // tuyo (Im195) y, con un gremio de test, el diálogo de compra (RD), Rb (gremio de nivel 1: Im1103)
    // y Rv. El gremio se crea con `BACREATEGUILD` + `gC` y se borra saliendo (sprint 23, T1).
    {
      const a0 = t.h.log.mark();
      await exchange(t, t.a, ga(PARK.obj, 176), /^Im/, 500);
      await exchange(t, t.a, ga(PARK.obj, 177), /^Im/, 500);
      await exchange(t, t.a, ga(PARK.obj, 178), /^Im/, 500);
      await settle(t);
      const a1 = t.h.log.mark();
      await tp(t, t.a, SALE_PARK.map, -1);
      await settle(t, 800);
      await exchange(t, t.a, ga(SALE_PARK.obj, 176), /^Im/, 500);
      await exchange(t, t.a, ga(SALE_PARK.obj, 177), /^Im/, 500);
      await settle(t);
      const b1 = t.h.log.mark();
      await admin(t.a, "CREATEGUILD Dcuno", { quietMs: 300 });
      await exchange(t, t.a, "gC1|16711680|5|255|Pippopdoce", /^gCK/, 900);
      await settle(t, 600);
      const c0 = t.h.log.mark();
      await exchange(t, t.a, ga(SALE_PARK.obj, 176), /^RD/, 600);
      await exchange(t, t.a, "Rb", /^Im/, 600);
      await exchange(t, t.a, "Rv", /^Rv/, 400);
      await settle(t);
      const c1 = t.h.log.mark();
      show(t, "park-sale", a0, t.a);
      dumpRanges(t, [t.a], "golden/mount/park-sale.jsonl", [
        [a0, a1],
        [a1, b1],
        [c0, c1],
      ]);
      // El líder sale el último y el gremio desaparece.
      await exchange(t, t.a, "gKDcuno", null, 800);
    }
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- house
async function stepHouse(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  try {
    const idB = ownId(t.b);
    await giveKamas(t, t.a, HOUSE.price + 1000);

    // Entrada al mapa de la casa sin dueño.
    const aFrom = t.h.log.mark();
    await tp(t, t.a, HOUSE.doorMap, HOUSE.standA);
    await settle(t, 800);
    const aTo = t.h.log.mark();

    // buy: skill 97, hB, y la casa ya es suya.
    {
      const mark = t.h.log.mark();
      await exchange(t, t.a, ga(HOUSE.doorCell, 97), /^hCK/);
      await exchange(t, t.a, `hB${HOUSE.price}`, /^hV/, 900);
      await settle(t, 600);
      show(t, "buy", mark, t.a);
      saved(dump(t, mark, [t.a], "golden/house/buy.jsonl"));
    }

    // map-enter como dueño: salir del mapa y volver.
    const bFrom = t.h.log.mark();
    await tp(t, t.a, 10298, 314);
    await settle(t, 500);
    await tp(t, t.a, HOUSE.doorMap, HOUSE.standA);
    await settle(t, 800);
    const bTo = t.h.log.mark();
    dumpRanges(t, [t.a], "golden/house/map-enter.jsonl", [
      [aFrom, aTo],
      [bFrom, bTo],
    ]);

    // code: el dueño pone el código (81), Dcdos prueba (84) sin y con el código.
    {
      const mark = t.h.log.mark();
      await exchange(t, t.a, ga(HOUSE.doorCell, 81), /^KCK/);
      await exchange(t, t.a, "KK1|12345678", /^KV/);
      await settle(t);
      await tp(t, t.b, HOUSE.doorMap, HOUSE.standB);
      await settle(t, 800);
      await exchange(t, t.b, ga(HOUSE.doorCell, 84), /^KCK/);
      await exchange(t, t.b, "KK0|11111111", /^KKE/, 700);
      await exchange(t, t.b, ga(HOUSE.doorCell, 84), /^KCK/);
      await exchange(t, t.b, "KK0|12345678", /^KV|^GDM/, 1200);
      await settle(t, 800);
      // El dueño entra sin código.
      await exchange(t, t.a, ga(HOUSE.doorCell, 84), /^GDM|^GA/, 1200);
      await settle(t, 800);
      // El dueño expulsa a Dcdos de la casa (hQ).
      await exchange(t, t.a, `hQ${idB}`, null, 800);
      await settle(t, 800);
      show(t, "code", mark, t.a);
      show(t, "code", mark, t.b);
      saved(dump(t, mark, [t.a, t.b], "golden/house/code.jsonl"));
    }

    // trunk-code: el dueño abre el cofre (104), «le pone código» (105; en el servidor cambia el de la
    // casa, ver el informe) y Dcdos entra con el código nuevo y prueba el cofre.
    {
      await tp(t, t.a, HOUSE.doorMap, HOUSE.standA);
      await settle(t, 600);
      await exchange(t, t.a, ga(HOUSE.doorCell, 84), /^GDM|^GA/, 1200);
      await settle(t, 800);
      const mark = t.h.log.mark();
      await exchange(t, t.a, ga(HOUSE.chest, 104), /^ECK/, 800);
      await exchange(t, t.a, "EV", /^EV/);
      await exchange(t, t.a, ga(HOUSE.chest, 105), /^KCK/, 800);
      await exchange(t, t.a, "KK1|87654321", /^KV/, 800);
      await settle(t);
      // Dcdos entra por la puerta (código de la casa) y prueba el cofre.
      await tp(t, t.b, HOUSE.doorMap, HOUSE.standB);
      await settle(t, 800);
      await exchange(t, t.b, ga(HOUSE.doorCell, 84), /^KCK/);
      await exchange(t, t.b, "KK0|87654321", /^KV|^GDM/, 1200);
      await settle(t, 800);
      await exchange(t, t.b, ga(HOUSE.chest, 104), /^KCK/, 800);
      // Sin ExchangeAction de cofre ni casa activa el servidor ignora el código (ver el informe):
      // sin respuesta. El cliente cierra el teclado con KV.
      await exchange(t, t.b, "KK0|00000000", null, 700);
      await exchange(t, t.b, "KV", /^KV/, 500);
      await settle(t, 400);
      show(t, "trunk-code", mark, t.a);
      show(t, "trunk-code", mark, t.b);
      saved(dump(t, mark, [t.a, t.b], "golden/house/trunk-code.jsonl"));
    }

    // sell: el dueño sale a la puerta, abre la venta (98), la pone en venta (hS) y cambia el precio (108).
    {
      await tp(t, t.b, 10298, 314);
      await tp(t, t.a, HOUSE.doorMap, HOUSE.standA);
      await settle(t, 800);
      const mark = t.h.log.mark();
      await exchange(t, t.a, ga(HOUSE.doorCell, 98), /^hCK/);
      await exchange(t, t.a, "hS3000000", /^hSK/, 900);
      await settle(t, 600);
      await exchange(t, t.a, ga(HOUSE.doorCell, 108), /^hCK/);
      await exchange(t, t.a, "hS2500000", /^hSK/, 900);
      await settle(t, 600);
      show(t, "sell", mark, t.a);
      saved(dump(t, mark, [t.a], "golden/house/sell.jsonl"));
    }
  } finally {
    await closeTeam(t);
  }
}

// ---------------------------------------------------------------- main
const STEPS: Record<string, () => Promise<void>> = {
  zaap: stepZaap,
  zaapi: stepZaapi,
  harvest: stepHarvest,
  craft: stepCraft,
  mount: stepMount,
  house: stepHouse,
};

async function restore(snap: WorldSnapshot): Promise<void> {
  // El game guarda al personaje al cerrar la sesión: espera antes de tocar el SQL.
  await new Promise((r) => setTimeout(r, 4000));
  const r = await restoreWorld(snap);
  console.log(`restauración: cambió=${r.changed} ${r.ms} ms`);
}

const args = process.argv.slice(2);
const noRestore = args.includes("--no-restore");
const snapFile = args.find((a) => a.startsWith("--snap-file="))?.slice(12);

/** Con `--snap-file=<ruta>` la foto se guarda la primera vez y se reutiliza (desarrollo del script). */
async function takeSnapshot(): Promise<WorldSnapshot> {
  if (snapFile !== undefined && existsSync(snapFile)) {
    console.log(`foto reutilizada de ${snapFile}`);
    return JSON.parse(readFileSync(snapFile, "utf8")) as WorldSnapshot;
  }
  const fresh = await snapshotWorld(NAMES);
  if (snapFile !== undefined) writeFileSync(snapFile, JSON.stringify(fresh));
  return fresh;
}
const wanted = args.filter((a) => !a.startsWith("--"));
{
  const run = wanted.length > 0 ? wanted : Object.keys(STEPS);
  const snap = await takeSnapshot();
  console.log(`foto: ${snap.fingerprint.length} bytes`);
  let failed: unknown = null;
  try {
    for (const name of run) {
      const fn = STEPS[name];
      if (fn === undefined) {
        console.error(`paso desconocido: ${name}`);
        process.exitCode = 2;
        break;
      }
      console.log(`=== ${name}`);
      await fn();
    }
  } catch (err) {
    failed = err;
    console.error(`FALLO: ${(err as Error).stack ?? err}`);
  } finally {
    if (noRestore) console.log("restauración omitida (--no-restore)");
    else await restore(snap);
  }
  console.log("--- resumen");
  for (const s of summary) console.log(s);
  for (const n of notes) console.log(`NOTA ${n}`);
  if (failed !== null) process.exitCode = 1;
}
