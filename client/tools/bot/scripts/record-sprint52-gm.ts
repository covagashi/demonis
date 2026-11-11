/**
 * record-sprint52-gm  (sprint 52, T4 y T5: orientación, `whois`, ausente, invisible y MJ)
 *
 * Graba con el bot contra Demonis REAL (docker), en formato C9 anonimizado:
 * - Dcuno (MJ) y Dcdos en el mismo mapa. Dcuno pregunta `whois` por Dcdos y por sí mismo
 *   (`BW<nombre>`, `BW`; el servidor contesta `BWK<cuenta>|1|<nombre>|<área>`,
 *   `game/GameClient.java:2549-2572`) y Dcdos ve a Dcuno girar (`eD3`, difundido como
 *   `eD<id>|3`, `game/GameClient.java:6083-6084`).
 * - Dcuno se pone ausente e invisible y lo quita (`BYA`, `BYI`: `Im037`/`Im038`, `Im050`/`Im051`).
 * - Dcuno manda un comando de consola (`BAWHO`, respuesta `BAT`, que el volcado no guarda) y se
 *   teletransporta con `BaM<x>,<y>` a las coordenadas de otro mapa (`game/handler/BasicsPackets.kt:400-425`).
 * Guarda `fixtures/golden/basic/gm-tools.jsonl`.
 *
 * Se ejecuta desde `client/`: `pnpm exec tsx tools/bot/scripts/record-sprint52-gm.ts`.
 */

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

/** Destino del `BaM`: el mapa 10297, junto a HOME (la superárea tiene que ser la misma, `GameClient.kt:140-148`). */
const GM_TARGET = { x: 1, y: 3 } as const;

async function main(): Promise<void> {
  const t = await openTeam({ accounts: 2, heroes: false });
  const a = t.a;
  const b = t.all[1];
  if (b === undefined) throw new Error("falta la segunda cuenta");
  try {
    await tp(t, a, HOME.mapId, HOME.cellId);
    await tp(t, b, HOME.mapId, -1);
    await sleep(t.h, 800);
    const mark = t.h.log.mark();

    // whois de otro y de uno mismo.
    a.do({ type: "whoIs", name: b.state.character?.name ?? "" });
    const other = await waitLine(a, /^BWK/, mark);
    console.log(`whois Dcdos: ${other.line}`);
    let m = a.mark();
    a.do({ type: "whoIs", name: "" });
    const self = await waitLine(a, /^BWK/, m);
    console.log(`whoami: ${self.line}`);

    // Orientación: Dcdos ve el giro de Dcuno.
    const dirs = [3, 5, 1, 7];
    const current = a.state.actors.get(ownId(a))?.dir;
    const dir = dirs.find((d) => d !== current) ?? 3;
    m = b.mark();
    const turned = a.do({ type: "setDirection", dir });
    if (!turned.ok) throw new Error(`setDirection: ${turned.reason}`);
    const seen = await waitLine(b, new RegExp(`^eD${ownId(a)}\\|${dir}$`), m);
    console.log(`Dcdos ve el giro: ${seen.line}`);
    if (b.state.actors.get(ownId(a))?.dir !== dir) {
      throw new Error("Dcdos no tiene la dirección nueva");
    }

    // Ausente e invisible, encender y apagar.
    for (const state of ["away", "invisible"] as const) {
      for (let i = 0; i < 2; i++) {
        m = a.mark();
        a.do({ type: "playerState", state });
        const im = await waitLine(a, /^Im0(37|38|50|51)/, m);
        console.log(`${state}: ${im.line}`);
      }
    }

    // Consola y teletransporte de MJ.
    m = a.mark();
    a.do({ type: "adminCommand", command: "WHO" });
    const bat = await waitLine(a, /^BAT/, m);
    console.log(`consola: ${bat.line.slice(0, 80)}`);
    await sleep(t.h, 400);
    const before = a.state.map?.id;
    a.do({ type: "gmMove", x: GM_TARGET.x, y: GM_TARGET.y });
    await a.waitForState(
      (s) => s.map?.id !== before && s.map?.loaded === true,
      { timeoutMs: 10_000 },
    );
    console.log(`BaM: mapa ${before} -> ${a.state.map?.id}`);
    console.log(`consola guardada: ${a.state.world.gmConsole.length} líneas`);
    await sleep(t.h, 600);

    const out = dump(t, mark, [a, b], "golden/basic/gm-tools.jsonl", {
      // `dump` ya deja fuera la consola (`BA` y `BAT`).
      filter: (e) =>
        /^(BW|BYA|BYI|BaM|eD|Im0(37|38|50|51)|GDM|GA;2)/.test(e.line),
    });
    console.log(`${out.file}: ${out.lines} líneas (${out.inLines} in)`);
    await tp(t, a, HOME.mapId, HOME.cellId);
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
