/**
 * hold-fight (sprint 53, T1b): `dctest2`/Dcdos ataca el grupo de monstruos que Dcuno (el Flash) ha creado con
 * `SPAWN` en el mismo mapa y se queda en la colocación unos segundos, para que el Flash enseñe la lista de peleas
 * del mapa (`FightsInfos`). Uso: `pnpm exec tsx tools/bot/scripts/parity/hold-fight.ts [segundos]` con Dcdos ya en
 * el mapa de Dcuno (el Flash hace `TP <mapa> <celda> Dcdos` y `SPAWN ...` antes).
 */
import { enterWorld } from "../../src/flows/enterWorld";
import { createBotHarness } from "../../src/harness";
import { createBotSession } from "../../src/session";

const seconds = Number(process.argv[2] ?? "60");
const h = createBotHarness();
const bs = createBotSession(h, "h2");
try {
  await enterWorld(bs, { account: "dctest2", character: "Dcdos" });
  console.log("Dcdos en el mapa", bs.state.map?.id);
  await bs.waitForState(
    (s) => [...s.actors.values()].some((a) => a.kind === "monsterGroup"),
    { timeoutMs: 120_000 },
  );
  const group = [...bs.state.actors.values()].find(
    (a) => a.kind === "monsterGroup",
  );
  if (group === undefined) throw new Error("sin grupo");
  const r = bs.do({ type: "attackGroup", groupId: group.id });
  console.log("attackGroup", r.ok);
  await bs.waitForState((s) => s.fight?.phase === "placement", {
    timeoutMs: 15_000,
  });
  console.log("en colocación; espero", seconds, "s");
  await new Promise<void>((res) =>
    bs.clock.setTimeout(() => res(), seconds * 1000),
  );
} finally {
  bs.do({ type: "disconnect" });
  await h.close();
}
