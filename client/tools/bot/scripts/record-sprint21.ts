/**
 * record-sprint21 [paso ...]  (sprint 21, T1)
 *
 * Graba con el bot contra Demonis REAL (docker) las capturas del personaje en formato C9
 * (anonimizado, sin la consola de admin `BA`/`BAT`): objetos, ficha, hechizos y oficios. Todo sale
 * de `dctest1`/Dcuno (la única cuenta MJ). Pasos:
 *
 *   world    una sola sesión: nivel 100, objetos, `AB`, hechizos y oficio (escenario + 11 goldens)
 *   rarity   `ITEM <plantilla> RARITYTEST 102`. Necesita el game con -Ddemonis.rarity.debug=true:
 *            con un compose de apoyo fuera del repo (no se toca `server/`), desde `server/`:
 *            `printf 'services:\n  game:\n    environment:\n      JAVA_TOOL_OPTIONS: "-Ddemonis.rarity.debug=true"\n' > /tmp/rarity.yml`
 *            `docker compose -f docker-compose.yml -f docker-compose.override.yml -f /tmp/rarity.yml up -d game`
 *            y esperar a «Server is ready». Al terminar, `docker compose up -d game` sin el
 *            fichero extra recrea el contenedor normal.
 *   probe-om investigación de `OM` (no escribe fixtures)
 *
 * Sin argumentos ejecuta `world`. Se ejecuta desde `client/`:
 * `pnpm exec tsx tools/bot/scripts/record-sprint21.ts [paso ...]`. Requiere el Docker de `server/`
 * levantado. El personaje se restaura al terminar con `worldSnapshot` (nivel, XP, kamas, capital,
 * hechizos, oficios, objetos y filas creadas).
 *
 * Sintaxis de admin verificada en `Demonis/02-game/src/command/CommandAdmin.java` (1.8.102:
 * LEVEL :2052, KAMAS :2085, ITEM :2159, SPELLPOINT :2270, CAPITAL :2368, LJOB :2507, XPJOB :2466)
 * y en `server/game/src/command/CommandAdmin.kt` (mismos comandos). Paquetes de cliente: `OM`
 * (`GameClient.movementObject`), `Od`/`OD` (`ObjectPackets.kt`), `AB<carac>|<n>`
 * (`AccountPackets.boostStats`), `SB`/`SM`/`SR` (`SpellPackets.kt`), `JO` (`JobPackets.kt`).
 */

import { execFileSync } from "node:child_process";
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
  openTeam,
  send,
  sleep,
  type Team,
  waitLine,
} from "./sprint20-lib";

const CHARACTER = "Dcuno";
/** Anillo Gelano (tipo 9, nivel 60, panoplia 6). */
const RING = 2469;
/** Amuleto en Crabe (tipo 1, nivel 24, sin condiciones ni panoplia). */
const AMULET = 610;
/** Blé (recurso apilable que Dcuno no tiene: no se suma a una pila existente). */
const BREAD = 289;
/** Cinturón Vitalesco pequeño (tipo 10), para el golden de rareza. */
const BELT = 252;
const MINER = 24;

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

/** `ITEM <plantilla> <cantidad>` a uno mismo y espera `OAKO`/`OQ` y `Ow`. */
async function giveItem(
  t: Team,
  template: number,
  quantity: number,
): Promise<Stack> {
  const since = t.a.mark();
  await admin(t.a, `ITEM ${template} ${quantity}`, { quietMs: 400 });
  await waitLine(t.a, /^OAKO/, since, "in", 5000);
  await waitLine(t.a, /^Ow/, since, "in", 5000);
  const stack = oakoStacks(t, t.a, since).find((s) => s.template === template);
  if (stack === undefined) throw new Error(`ITEM ${template}: sin OAKO`);
  return stack;
}

const lines = (t: Team, since: number, dir: "in" | "out" = "in"): string[] =>
  entries(t, since, [t.a], dir).map((e) => e.line);

/** Cuenta las entradas de un paquete `JS|` (oficios separados por `|`). */
function countJs(line: string): number {
  return line.slice(3).split("|").filter(Boolean).length;
}

function show(label: string, since: number, t: Team): void {
  console.log(
    `${label}: ${JSON.stringify(lines(t, since).map((l) => l.slice(0, 90)))}`,
  );
}

// ---------------------------------------------------------------- world
async function stepWorld(): Promise<void> {
  const snap = await snapshotWorld([CHARACTER]);
  console.log(
    `foto: ${snap.fingerprint.length} bytes; maxObjectId ${snap.maxObjectId}`,
  );
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    const jsAtEntry = lines(t, 0).find((l) => l.startsWith("JS|"));
    note(
      `JS al entrar: ${jsAtEntry === undefined ? "ausente" : `${countJs(jsAtEntry)} entradas`}`,
    );

    // Preparación (no es un caso): nivel 100, kamas, capital, puntos de hechizo.
    for (const cmd of [
      "LEVEL 100",
      "KAMAS 100000",
      "CAPITAL 20",
      "SPELLPOINT 10",
    ]) {
      console.log(
        `${cmd}: ${JSON.stringify(await admin(t.a, cmd, { quietMs: 500 }))}`,
      );
    }
    await sleep(t.h, 800);

    // item/add-and-weight: OAKO + Ow tras ITEM (amuleto).
    {
      const mark = t.a.mark();
      const amulet = await giveItem(t, AMULET, 1);
      await sleep(t.h, 500);
      saved(dump(t, mark, [t.a], "golden/item/add-and-weight.jsonl"));
      note(`amuleto usado: ${AMULET} (guid ${amulet.guid})`);
      show("add", mark, t);
    }

    // item/equip-ring: OM a 2 y vuelta a -1.
    {
      const ring = await giveItem(t, RING, 1);
      const mark = t.a.mark();
      send(t, t.a, `OM${ring.guid}|2`);
      const eq = await waitLine(t.a, /^OM/, mark, "in", 4000).catch(() => null);
      await sleep(t.h, 700);
      send(t, t.a, `OM${ring.guid}|-1`);
      const un = await waitLine(
        t.a,
        new RegExp(`^OM${ring.guid}\\|$`),
        mark,
        "in",
        4000,
      ).catch(() => null);
      await sleep(t.h, 700);
      show("equip-ring", mark, t);
      note(
        `OM de equipar: respuesta=${eq?.line ?? "ninguna"}; al desequipar: ${un?.line ?? "ninguna"}`,
      );
      saved(dump(t, mark, [t.a], "golden/item/equip-ring.jsonl"));
    }

    // item/destroy-partial y item/drop con una pila de pan.
    {
      const bread = await giveItem(t, BREAD, 5);
      const mark = t.a.mark();
      send(t, t.a, `Od${bread.guid}|2`);
      await waitLine(t.a, /^OQ/, mark, "in", 5000);
      await sleep(t.h, 600);
      saved(dump(t, mark, [t.a], "golden/item/destroy-partial.jsonl"));
      const mark2 = t.a.mark();
      send(t, t.a, `OD${bread.guid}|1`);
      await waitLine(t.a, /^OQ/, mark2, "in", 5000);
      await sleep(t.h, 800);
      show("drop", mark2, t);
      saved(dump(t, mark2, [t.a], "golden/item/drop.jsonl"));
    }

    // stats/full-after-boost: AB10|5 y As.
    {
      const mark = t.a.mark();
      send(t, t.a, "AB10|5");
      await waitLine(t.a, /^As/, mark, "in", 5000);
      await sleep(t.h, 600);
      show("boost", mark, t);
      saved(dump(t, mark, [t.a], "golden/stats/full-after-boost.jsonl"));
    }

    // Hechizos: se parte del último SL recibido.
    const sl = [...lines(t, 0)].reverse().find((l) => l.startsWith("SL"));
    if (sl === undefined) throw new Error("sin SL");
    const spells = sl
      .slice(2)
      .split(";")
      .filter(Boolean)
      .map((e) => e.split("~"))
      .map(([id, lv, pos]) => ({
        id: Number(id),
        level: Number(lv),
        pos: pos ?? "",
      }));
    console.log(`SL: ${JSON.stringify(spells)}`);
    const target = spells.find((s) => s.level === 1) ?? spells[0];
    if (target === undefined) throw new Error("sin hechizos");
    {
      const mark = t.a.mark();
      send(t, t.a, `SB${target.id}`);
      await waitLine(t.a, /^SUK/, mark, "in", 5000);
      await sleep(t.h, 600);
      show("upgrade-ok", mark, t);
      saved(dump(t, mark, [t.a], "golden/spell/upgrade-ok.jsonl"));
    }
    {
      // Hechizo que el personaje no tiene: el servidor contesta `SUE`.
      const mark = t.a.mark();
      send(t, t.a, "SB99999");
      await waitLine(t.a, /^SUE/, mark, "in", 5000);
      await sleep(t.h, 400);
      show("upgrade-error", mark, t);
      saved(dump(t, mark, [t.a], "golden/spell/upgrade-error.jsonl"));
    }
    {
      // Casilla libre de la barra (la 20 es un valor de 1 a 31 sin hechizo).
      const used = new Set(spells.map((s) => s.pos));
      const free = [20, 21, 22, 23, 24].find((p) => !used.has(String(p))) ?? 20;
      const mark = t.a.mark();
      send(t, t.a, `SM${target.id}|${free}`);
      await waitLine(t.a, /^SL/, mark, "in", 5000);
      await sleep(t.h, 600);
      show("bar-move", mark, t);
      saved(dump(t, mark, [t.a], "golden/spell/bar-move.jsonl"));
      const mark2 = t.a.mark();
      send(t, t.a, `SR${free}`);
      await waitLine(t.a, /^SL/, mark2, "in", 5000);
      await sleep(t.h, 600);
      show("bar-remove", mark2, t);
      saved(dump(t, mark2, [t.a], "golden/spell/bar-remove.jsonl"));
    }

    // Oficios. Demonis da los 33 oficios a todo personaje al cargarlo (`DemonisJobs.ensureAll`,
    // Player.kt:715), así que `LJOB 24` no hace nada (`learnJob` devuelve -1, PlayerJobs.kt:20-24)
    // y el `JS`/`JX`/`JO` de los oficios llega al entrar (PlayerLifecycle.kt:63-67). El golden
    // junta esos tres de la entrada con `LJOB 24` y `XPJOB 24 200` (JX y subida de nivel `JN`).
    {
      const mark = t.a.mark();
      console.log(
        `LJOB: ${JSON.stringify(await admin(t.a, `LJOB ${MINER}`, { quietMs: 500 }))}`,
      );
      console.log(
        `XPJOB: ${JSON.stringify(await admin(t.a, `XPJOB ${MINER} 200`, { quietMs: 500 }))}`,
      );
      await sleep(t.h, 1000);
      show("learn-miner", mark, t);
      note(
        `JN tras XPJOB: ${lines(t, mark).find((l) => l.startsWith("JN")) ?? "ausente"}`,
      );
      saved(
        dump(t, 0, [t.a], "golden/job/learn-miner.jsonl", {
          filter: (e) =>
            e.seq >= mark || (e.dir === "in" && /^J[SXO]/.test(e.line)),
        }),
      );
    }
    {
      const mark = t.a.mark();
      send(t, t.a, "JO1|5|3");
      const echo = await waitLine(t.a, /^JO/, mark, "in", 5000).catch(
        () => null,
      );
      await sleep(t.h, 500);
      show("options", mark, t);
      note(`JO eco: ${echo?.line ?? "ninguno"}`);
      saved(dump(t, mark, [t.a], "golden/job/options.jsonl"));
    }

    // Escenario: entrada al mundo + todo lo anterior en una sola sesión.
    saved(dump(t, 0, [t.a], "scenarios/sprint21-character.jsonl"));
  } finally {
    await closeTeam(t);
    await restore(snap);
  }
}

async function restore(snap: WorldSnapshot): Promise<void> {
  // El game guarda al personaje al cerrar la sesión: espera antes de tocar el SQL.
  await new Promise((r) => setTimeout(r, 4000));
  const r = await restoreWorld(snap);
  console.log(`restauración: cambió=${r.changed} ${r.ms} ms`);
}

// ---------------------------------------------------------------- rarity
async function stepRarity(): Promise<void> {
  const snap = await snapshotWorld([CHARACTER]);
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    const mark = t.a.mark();
    const texts = await admin(t.a, `ITEM ${BELT} RARITYTEST 102`, {
      quietMs: 600,
    });
    console.log(`RARITYTEST: ${JSON.stringify(texts)}`);
    await sleep(t.h, 600);
    const got = lines(t, mark).find((l) => l.startsWith("OAKO"));
    if (got === undefined) {
      throw new Error(
        `el game no tiene -Ddemonis.rarity.debug=true (${JSON.stringify(texts)}); ver la cabecera del script`,
      );
    } else {
      note(`rarity: real, OAKO=${got}`);
      saved(dump(t, mark, [t.a], "golden/item/rarity.jsonl"));
    }
  } finally {
    await closeTeam(t);
    await restore(snap);
  }
}

// ---------------------------------------------------------------- probe
async function stepProbeOm(): Promise<void> {
  const snap = await snapshotWorld([CHARACTER]);
  const t = await openTeam({ accounts: 1, heroes: false });
  try {
    await admin(t.a, "LEVEL 100", { quietMs: 500 });
    await sleep(t.h, 800);
    const cases: Array<[number, number]> = [
      [RING, 2],
      [AMULET, 0],
    ];
    for (const [tpl, pos] of cases) {
      const s = await giveItem(t, tpl, 1);
      const mark = t.a.mark();
      send(t, t.a, `OM${s.guid}|${pos}`);
      await sleep(t.h, 1500);
      console.log(
        `OM ${tpl} -> ${pos}: in=${JSON.stringify(lines(t, mark).map((l) => l.slice(0, 80)))} out=${JSON.stringify(lines(t, mark, "out"))}`,
      );
      send(t, t.a, `OM${s.guid}|${pos}`);
      await sleep(t.h, 1500);
      console.log(
        `   repetido: ${JSON.stringify(lines(t, mark).map((l) => l.slice(0, 60)))}`,
      );
      const row = execFileSync("docker", [
        "exec",
        "demonis-mariadb",
        "mariadb",
        "-uroot",
        "-pdemonis",
        "-N",
        "-B",
        "demonis_login",
        "-e",
        "SELECT objets FROM players WHERE name='Dcuno'",
      ]).toString();
      console.log(
        "   BD:",
        row
          .split("|")
          .filter((x) => x.includes(String(s.guid)))
          .join(" ; "),
      );
    }
  } finally {
    await closeTeam(t);
    await restore(snap);
  }
}

// ---------------------------------------------------------------- main
const STEPS: Record<string, () => Promise<void>> = {
  world: stepWorld,
  rarity: stepRarity,
  "probe-om": stepProbeOm,
};

const wanted = process.argv.slice(2);
{
  const run = wanted.length > 0 ? wanted : ["world"];
  for (const name of run) {
    const fn = STEPS[name];
    if (fn === undefined) {
      console.error(`paso desconocido: ${name}`);
      process.exit(2);
    }
    console.log(`=== ${name}`);
    await fn();
  }
  console.log("--- resumen");
  for (const s of summary) console.log(s);
  for (const n of notes) console.log(`NOTA ${n}`);
}
