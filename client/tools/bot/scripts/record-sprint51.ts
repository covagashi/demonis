/**
 * record-sprint51  (sprint 51, HUD y chat)
 *
 * Graba con el bot contra Demonis REAL (docker) los bocadillos y las caritas, en formato C9
 * anonimizado: `dctest1`/Dcuno y `dctest2`/Dcdos en el mismo mapa. Dcuno habla en el canal del
 * mapa (`BM*|...`), piensa (`!THINK!`), manda la carita 5 (`BS5`) y se sienta (`eU1`). Dcdos
 * recibe `cMK`, `cS<id>|5` y `eUK` y su estado tiene en `chat.overheads` el bocadillo, el de
 * pensar y la carita de Dcuno, y el gesto en el modelo del mundo (`emote1`). Guarda
 * `fixtures/golden/chat/overheads.jsonl`.
 *
 * Se ejecuta desde `client/`: `pnpm exec tsx tools/bot/scripts/record-sprint51.ts`.
 */

import {
  createActorLang,
  EMPTY_LANG,
  selectOverheads,
  selectWorldActors,
} from "@dc/game-core";
import {
  closeTeam,
  dump,
  HOME,
  openTeam,
  ownId,
  sleep,
  tp,
  waitLine,
} from "./sprint20-lib";

async function main(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  const b = t.all[1];
  if (b === undefined) throw new Error("falta la segunda cuenta");
  const a = t.a;
  try {
    await tp(t, a, HOME.mapId, HOME.cellId);
    await tp(t, b, HOME.mapId, -1);
    await sleep(t.h, 1200);
    const id = ownId(a);
    const mark = t.h.log.mark();
    const said = a.do({ type: "say", channel: "*", text: "Hola, sprint 51" });
    if (!said.ok) throw new Error(`say rechazado: ${said.reason}`);
    await waitLine(b, new RegExp(`^cMK\\|${id}\\|`), mark);
    await sleep(t.h, 700);
    const thought = a.do({
      type: "say",
      channel: "*",
      text: "!THINK!Tengo hambre",
    });
    if (!thought.ok) throw new Error(`pensar rechazado: ${thought.reason}`);
    await waitLine(b, new RegExp(`^cMK\\|${id}\\|.*!THINK!`), mark);
    const smiled = a.do({ type: "useSmiley", smiley: 5 });
    if (!smiled.ok) throw new Error(`useSmiley rechazado: ${smiled.reason}`);
    await waitLine(b, new RegExp(`^cS${id}\\|5$`), mark);
    const sat = a.do({ type: "useEmote", emote: 1 });
    if (!sat.ok) throw new Error(`useEmote rechazado: ${sat.reason}`);
    await waitLine(b, new RegExp(`^eUK${id}\\|1$`), mark);
    await sleep(t.h, 400);

    const views = selectOverheads(b.state, EMPTY_LANG, 0).filter(
      (v) => v.actorId === id,
    );
    console.log(
      `Dcdos pinta sobre Dcuno: ${views.map((v) => (v.kind === "smiley" ? `carita ${v.smiley}` : `${v.kind} «${v.text}»`)).join(", ")}`,
    );
    const kinds = views.map((v) => v.kind).join(",");
    if (kinds !== "say,think,smiley") {
      throw new Error(`se esperaba say,think,smiley y llegó ${kinds}`);
    }
    const anim = selectWorldActors(b.state, createActorLang({})).get(id)?.anim;
    console.log(`gesto de Dcuno en el mundo de Dcdos: ${anim?.name}`);
    if (anim?.name !== "emote1") throw new Error("Dcdos no ve el gesto");

    // Dcuno se levanta y el gesto se va.
    a.do({ type: "useEmote", emote: 1 });
    await waitLine(b, new RegExp(`^eUK${id}\\|0$`), mark);

    const out = dump(t, mark, [a, b], "golden/chat/overheads.jsonl", {
      filter: (e) => /^(cMK|BM|BS|cS|eU)/.test(e.line),
    });
    console.log(`${out.file}: ${out.lines} líneas (${out.inLines} in)`);
  } finally {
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
