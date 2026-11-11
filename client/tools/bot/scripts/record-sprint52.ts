/**
 * record-sprint52  (sprint 52, T1: minijuego del PNJ de pago, H17)
 *
 * Graba con el bot contra Demonis REAL (docker) la ruleta del bouftou: `dctest1`/Dcuno va al mapa
 * 3336, habla con el PNJ 408 (celda 198) y paga con la respuesta 1273 (`Payer 100 kamas`, acción 36,
 * `other/Action.kt:1299-1338`). El servidor manda `TC30|7001010000` (o `TC31`, el premio gordo, una
 * vez de cada 200) y deja al personaje ausente en `IN_TUTORIAL`. El bot carga el guion de
 * `assets-out/data/tutorials.json` con los textos del lang `scripts`, lo ejecuta con el motor del
 * cliente (`attachTutorialDriver`) y contesta `TV<lista>|<celda>|<dir>` al acabar. Mientras dura,
 * hablar con el PNJ da `ERES` (`DialogPackets.kt:95-97`: hay una acción de intercambio); tras el
 * `TV` se vuelve a pagar (`DQ`), así que el servidor ya lo sacó de `IN_TUTORIAL`, y anda.
 * Segunda partida: abandona a medio guion (`tutorialCancel`, `TV0`) y vuelve a andar.
 * Guarda `fixtures/golden/tutorial/roulette.jsonl`.
 *
 * Se ejecuta desde `client/`: `pnpm exec tsx tools/bot/scripts/record-sprint52.ts`.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  attachTutorialDriver,
  localizeScript,
  type TutorialScript,
} from "@dc/game-core";

import { admin } from "../src/flows/admin";
import type { BotSession } from "../src/session";
import {
  CLIENT_ROOT,
  closeTeam,
  dump,
  openTeam,
  ownId,
  send,
  sleep,
  type Team,
  tp,
  waitLine,
} from "./sprint20-lib";

const MAP = 3336;
const NPC_TEMPLATE = 408;
const ANSWER = 1273;

const scripts = JSON.parse(
  readFileSync(resolve(CLIENT_ROOT, "assets-out/data/tutorials.json"), "utf8"),
) as Record<string, TutorialScript>;
const texts = (
  JSON.parse(
    readFileSync(
      resolve(CLIENT_ROOT, "assets-out/lang/es/scripts.json"),
      "utf8",
    ),
  ) as { SCR: Record<string, unknown> }
).SCR;

function npcOnMap(bs: BotSession): number {
  for (const a of bs.state.actors.values()) {
    if (
      a.kind === "npc" &&
      a.wire.type === "npc" &&
      a.wire.templateId === NPC_TEMPLATE
    ) {
      return a.id;
    }
  }
  throw new Error(`el PNJ ${NPC_TEMPLATE} no está en el mapa`);
}

/** Paga la ruleta y espera el `TC`; arranca el guion como el cliente web. */
async function pay(bs: BotSession): Promise<string> {
  const npc = npcOnMap(bs);
  let m = bs.mark();
  bs.do({ type: "talkTo", actorId: npc });
  await waitLine(bs, /^DQ1646/, m, "in", 5000);
  m = bs.mark();
  const r = bs.do({ type: "answer", answerId: ANSWER });
  if (!r.ok) throw new Error(`answer rechazado: ${r.reason}`);
  const tc = await waitLine(bs, /^TC\d+\|\d+$/, m, "in", 8000);
  await bs.waitForState((s) => s.world.tutorial?.phase === "loading", {
    timeoutMs: 2000,
  });
  const key = bs.state.world.tutorial?.key ?? "";
  const raw = scripts[key];
  if (raw === undefined) throw new Error(`sin guion ${key}`);
  bs.do({ type: "tutorialStart", key, script: localizeScript(raw, texts) });
  console.log(`${tc.line}: guion ${key} en marcha`);
  return key;
}

/** Tras el `TV`, el personaje anda: el servidor difunde su `GA;1`. */
async function walks(bs: BotSession): Promise<string> {
  const me = bs.state.actors.get(ownId(bs));
  if (me === undefined) throw new Error("sin actor propio");
  for (const cell of [me.cell + 14, me.cell - 14, me.cell + 15, me.cell - 15]) {
    const m = bs.mark();
    const r = bs.do({ type: "moveTo", cell, allowFast: true });
    if (!r.ok) continue;
    const ga = await waitLine(
      bs,
      new RegExp(`^GA\\d+;1;${ownId(bs)};`),
      m,
      "in",
      5000,
    );
    return ga.line;
  }
  throw new Error("no se pudo andar tras el minijuego");
}

async function main(): Promise<void> {
  const t = await openTeam({ accounts: 1, heroes: false });
  const bs = t.a;
  const driver = attachTutorialDriver(bs.session, bs.clock);
  try {
    await admin(bs, `KAMAS 1000 ${bs.state.character?.name ?? ""}`, {
      quietMs: 300,
    });
    await tp(t, bs, MAP, 213);
    await sleep(t.h, 800);
    const mark = t.h.log.mark();

    // Partida completa: el guion termina solo con END.
    const key = await pay(bs);
    const tv = await waitLine(bs, /^TV\d/, mark, "out", 30_000);
    console.log(`partida completa (${key}): ${tv.line}`);
    if (bs.state.world.tutorial !== null) throw new Error("el minijuego sigue");
    await sleep(t.h, 500);
    console.log(`anda tras el premio: ${await walks(bs)}`);
    await sleep(t.h, 1500);

    // Abandono a medio guion: `tutorialCancel` con el bloque de salida 10000 inexistente da `TV0`.
    await tp(t, bs, MAP, 213);
    await sleep(t.h, 800);
    const m2 = bs.mark();
    await pay(bs);
    await sleep(t.h, 1500);
    const busy = bs.mark();
    send(t, bs, `DC${npcOnMap(bs)}`);
    const refused = await waitLine(bs, /^ERES$/, busy, "in", 3000);
    console.log(`hablar durante el minijuego: ${refused.line}`);
    bs.do({ type: "tutorialCancel" });
    const tv0 = await waitLine(bs, /^TV0/, m2, "out", 3000);
    console.log(`abandono: ${tv0.line}`);
    await sleep(t.h, 500);
    console.log(`anda tras el abandono: ${await walks(bs)}`);
    await sleep(t.h, 800);

    const out = dump(t, mark, [bs], "golden/tutorial/roulette.jsonl", {
      filter: (e) => /^(TC|TV|DC|DQ|DR|DV|ERE|Im046|GA\d*;1;)/.test(e.line),
    });
    console.log(`${out.file}: ${out.lines} líneas (${out.inLines} in)`);
  } finally {
    driver.detach();
    send(t, bs, "DV");
    await closeTeam(t);
  }
}

main().then(
  () => process.exit(0),
  (err: unknown) => {
    console.error(err);
    process.exit(1);
  },
);
