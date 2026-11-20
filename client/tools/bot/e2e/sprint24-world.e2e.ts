/**
 * E2E del sprint 24 (T11): sistemas del mundo contra Demonis REAL en docker, con `dctest1`/Dcuno
 * (MJ, prepara con la consola admin y hace de jugador) y `dctest2`/Dcdos (segundo jugador del
 * código de la casa), usando las intenciones de `@dc/game-core` (`useObject`, `useZaap`,
 * `useZaapi`, `closeZaap`, `addIngredient`, `craft`, `craftRepeat`, `moveStableMount`,
 * `moveParkMount`, `toggleRide`, `submitCode`, `buyHouse`, `sellHouse`, `leaveHouse`...). Solo
 * van a mano los comandos admin (`ITEM`, `KAMAS`, `LEVEL`, `TP`).
 * Proyecto Vitest `e2e` (`pnpm test:e2e sprint24`); `pnpm check` no lo ejecuta.
 *
 * `sprint24 world systems`:
 *  1. Zaap: guardar posición (skill 44, `Im06`), abrir (114), viajar a otro zaap (kamas y mapa).
 *  2. Zaapi de Bonta.
 *  3. Recolección de trigo (`IQ`, `JX`, `world.harvest.lastGain`).
 *  4. Taller de la panadería: Pan de Amakna una vez y en serie de 3.
 *  5. Montura de prueba (certificado por admin, nivel 60): montar y desmontar.
 *  6. Cercado público (skill 175, `ECK16`): entrar, mover la montura y salir.
 *  7. Casa 68: comprar, poner código, salir, entrar con el código y venderla.
 *  8. `restoreWorld` y `worldChanged` = false.
 *
 * Mapas, celdas y habilidades: `sprints/reports/sprint-24-t1.md` y `tools/bot/scripts/record-sprint24.ts`.
 */

import type { ItemInstance } from "@dc/game-core";
import { describe, expect, it } from "vitest";
import {
  closeTeam,
  openTeam,
  ownId,
  sleep,
  type Team,
  tp,
} from "../scripts/sprint20-lib";
import { admin } from "../src/flows/admin";
import {
  freeHouses,
  restoreWorld,
  snapshotWorld,
  type WorldSnapshot,
  worldChanged,
} from "../src/flows/worldSnapshot";
import type { BotSession } from "../src/session";
import { waitForLine } from "../src/waitFor";

const T = { timeoutMs: 8000 } as const;

const ZAAP_A = { map: 951, obj: 141, stand: 126 } as const;
const ZAAP_B = { map: 2191 } as const;
const ZAAPI_A = { map: 4179, obj: 279, stand: 265 } as const;
const ZAAPI_B = { map: 4216 } as const;
const WHEAT = { map: 10304, obj: 336, stand: 321, skill: 45 } as const;
const OVEN = { map: 900, obj: 205, stand: 192, skill: 27 } as const;
const PARK = { map: 8743, obj: 586 } as const;
const HOUSE = {
  doorMap: 30,
  doorCell: 309,
  standA: 324,
  standB: 338,
  inside: 1524,
  price: 2_000_000,
  code: "12345678",
} as const;
const HOME_MAP = 10298;

const FLOUR = 285;
const WATER = 311;
const BREAD = 468;
const CERTIFICATE = 7811;

/** `waitForState` que nombra la línea del test que falló. */
async function until(
  bs: BotSession,
  pred: Parameters<BotSession["waitForState"]>[0],
  opts: Parameters<BotSession["waitForState"]>[1] = T,
): Promise<void> {
  const where = new Error().stack?.split("\n")[2]?.trim() ?? "?";
  try {
    await bs.waitForState(pred, opts);
  } catch (err) {
    throw new Error(`espera fallida en ${where}: ${(err as Error).message}`);
  }
}

function must(bs: BotSession, intent: Parameters<BotSession["do"]>[0]): void {
  const r = bs.do(intent);
  if (!r.ok) {
    throw new Error(
      `${intent.type} rechazada en ${bs.id}: ${JSON.stringify(r)}`,
    );
  }
}

const inMap = async (bs: BotSession, mapId: number): Promise<void> => {
  await bs.waitForState((s) => s.map?.id === mapId && s.map.loaded, {
    timeoutMs: 15_000,
  });
};

const count = (bs: BotSession, template: number): number =>
  [...bs.state.inventory.items.values()]
    .filter((i) => i.templateId === template)
    .reduce((n, i) => n + i.quantity, 0);

async function give(
  t: Team,
  target: BotSession,
  template: number,
  quantity: number,
): Promise<ItemInstance> {
  const before = new Map(
    [...target.state.inventory.items.values()].map((i) => [i.guid, i.quantity]),
  );
  const name = target.state.character?.name ?? "";
  await admin(t.a, `ITEM ${template} ${quantity} ${name}`, { quietMs: 300 });
  // Si el personaje ya lleva una pila de la plantilla (restos de otra pasada), el servidor la amplía
  // (`OQ`) en lugar de crear otra (`OAKO`): vale cualquier pila que haya crecido en `quantity`.
  const grown = (i: ItemInstance): boolean =>
    i.templateId === template &&
    i.quantity >= (before.get(i.guid) ?? 0) + quantity;
  await until(target, (s) => [...s.inventory.items.values()].some(grown), {
    timeoutMs: 5000,
  });
  const item = [...target.state.inventory.items.values()].find(grown);
  if (item === undefined) {
    throw new Error(`ITEM ${template}: sin pila nueva ni ampliada`);
  }
  return item;
}

/** Deja las kamas en `amount` con la consola admin (que suma o resta). */
async function setKamas(
  t: Team,
  target: BotSession,
  amount: number,
): Promise<void> {
  const diff = amount - target.state.inventory.kamas;
  if (diff === 0) return;
  const name = target.state.character?.name ?? "";
  await admin(t.a, `KAMAS ${diff} ${name}`, { quietMs: 300 });
  await until(target, (s) => s.inventory.kamas === amount, T);
}

async function zaap(t: Team): Promise<void> {
  const { a } = t;
  await setKamas(t, a, 3000);
  await tp(t, a, ZAAP_A.map, ZAAP_A.stand);
  await sleep(t.h, 700);

  const saveMark = a.mark();
  must(a, { type: "useObject", cell: ZAAP_A.obj, skillId: 44 });
  await waitForLine(t.h.log, a.id, /^Im06/, { since: saveMark, ...T });
  must(a, { type: "useObject", cell: ZAAP_A.obj, skillId: 114 });
  await until(a, (s) => s.world.zaap?.kind === "zaap", T);
  const open = a.state.world.zaap;
  const dest = open?.entries.find((e) => e.mapId === ZAAP_B.map);
  expect(open?.currentMapId).toBe(ZAAP_A.map);
  expect(open?.saveMapId).toBe(ZAAP_A.map);
  expect(dest).toBeDefined();
  const cost = dest?.cost ?? 0;
  expect(cost).toBeGreaterThan(0);

  const kamasBefore = a.state.inventory.kamas;
  must(a, { type: "useZaap", mapId: ZAAP_B.map });
  await inMap(a, ZAAP_B.map);
  await until(a, (s) => s.world.zaap === null, T);
  await until(a, (s) => s.inventory.kamas === kamasBefore - cost, T);
  expect(a.state.inventory.kamas).toBe(kamasBefore - cost);
  expect(a.state.map?.id).toBe(ZAAP_B.map);
}

async function zaapi(t: Team): Promise<void> {
  const { a } = t;
  await setKamas(t, a, 3000);
  await tp(t, a, ZAAPI_A.map, ZAAPI_A.stand);
  await sleep(t.h, 700);
  must(a, { type: "useObject", cell: ZAAPI_A.obj, skillId: 157 });
  await until(a, (s) => s.world.zaap?.kind === "zaapi", T);
  const dest = a.state.world.zaap?.entries.find((e) => e.mapId === ZAAPI_B.map);
  expect(dest).toBeDefined();
  const cost = dest?.cost ?? 0;
  const kamasBefore = a.state.inventory.kamas;
  must(a, { type: "useZaapi", mapId: ZAAPI_B.map });
  await inMap(a, ZAAPI_B.map);
  await until(a, (s) => s.world.zaap === null, T);
  expect(a.state.map?.id).toBe(ZAAPI_B.map);
  expect(a.state.inventory.kamas).toBe(kamasBefore - cost);
}

async function harvest(t: Team): Promise<void> {
  const { a } = t;
  await tp(t, a, WHEAT.map, WHEAT.stand);
  await sleep(t.h, 800);
  const mark = a.mark();
  const wheatBefore = [...a.state.inventory.items.values()].reduce(
    (n, i) => n + i.quantity,
    0,
  );
  must(a, { type: "useObject", cell: WHEAT.obj, skillId: WHEAT.skill });
  await until(a, (s) => s.world.harvest !== null, T);
  await waitForLine(t.h.log, a.id, /^IQ/, {
    since: mark,
    timeoutMs: 15_000,
  });
  await waitForLine(t.h.log, a.id, /^JX/, {
    since: mark,
    timeoutMs: 8000,
  });
  await until(a, (s) => (s.world.harvest?.lastGain ?? 0) > 0, T);
  const gain = a.state.world.harvest?.lastGain ?? 0;
  expect(gain).toBeGreaterThan(0);
  await until(
    a,
    (s) =>
      [...s.inventory.items.values()].reduce((n, i) => n + i.quantity, 0) >
      wheatBefore,
    T,
  );
}

async function craft(t: Team): Promise<void> {
  const { a } = t;
  await tp(t, a, OVEN.map, OVEN.stand);
  await sleep(t.h, 800);
  const flour = await give(t, a, FLOUR, 12);
  const water = await give(t, a, WATER, 12);
  const breadBefore = count(a, BREAD);

  must(a, { type: "useObject", cell: OVEN.obj, skillId: OVEN.skill });
  await until(a, (s) => s.world.craft !== null, T);
  expect(a.state.world.craft?.skillId).toBe(OVEN.skill);
  // El servidor ignora los movimientos de mesa que llegan en el mismo instante de la apertura.
  await sleep(t.h, 600);

  // Una vez.
  must(a, { type: "addIngredient", guid: flour.guid, quantity: 1 });
  await until(a, (s) => s.world.craft?.ingredients.size === 1, T);
  must(a, { type: "addIngredient", guid: water.guid, quantity: 1 });
  await until(a, (s) => s.world.craft?.ingredients.size === 2, T);
  must(a, { type: "craft" });
  await until(a, (_s) => count(a, BREAD) === breadBefore + 1, T);
  expect(count(a, BREAD)).toBe(breadBefore + 1);
  await until(a, (s) => (s.world.craft?.crafted ?? 0) === 1, T);

  // En serie de 3.
  const flourLeft = a.state.inventory.items.get(flour.guid);
  const waterLeft = a.state.inventory.items.get(water.guid);
  expect(flourLeft?.quantity).toBe(flour.quantity - 1);
  expect(waterLeft?.quantity).toBe(water.quantity - 1);
  await until(a, (s) => s.world.craft?.ingredients.size === 0, T);
  must(a, { type: "addIngredient", guid: flour.guid, quantity: 1 });
  await until(a, (s) => s.world.craft?.ingredients.size === 1, T);
  must(a, { type: "addIngredient", guid: water.guid, quantity: 1 });
  await until(a, (s) => s.world.craft?.ingredients.size === 2, T);
  must(a, { type: "craftRepeat", times: 3 });
  await until(a, (_s) => count(a, BREAD) === breadBefore + 4, {
    timeoutMs: 15_000,
  });
  expect(count(a, BREAD)).toBe(breadBefore + 4);
  await until(a, (s) => s.world.craft?.repeatEnd === "done", T);

  const mark = a.mark();
  must(a, { type: "leaveExchange" });
  await waitForLine(t.h.log, a.id, /^EV/, { since: mark, ...T });
  await until(a, (s) => s.world.craft === null, T);
}

async function mounts(t: Team): Promise<void> {
  const { a } = t;
  await tp(t, a, PARK.map, -1);
  await sleep(t.h, 800);
  // Montar exige nivel 60 (`Player.java:5133`); `restoreWorld` devuelve el nivel.
  await admin(t.a, "LEVEL 60", { quietMs: 600 });
  await until(a, (s) => (s.character?.level ?? 0) >= 60, T);
  const cert = await give(t, a, CERTIFICATE, 1);

  // Cercado: certificado -> establo -> equipada.
  must(a, { type: "useObject", cell: PARK.obj, skillId: 175 });
  await until(a, (s) => s.exchange?.type === 16 && s.world.park !== null, T);
  must(a, { type: "moveStableMount", move: "fromCertificate", id: cert.guid });
  await until(a, (s) => (s.world.park?.stable.length ?? 0) === 1, T);
  const mountId = a.state.world.park?.stable[0]?.id;
  if (mountId === undefined) throw new Error("sin montura en el establo");
  must(a, { type: "moveStableMount", move: "equip", id: mountId });
  await until(a, (s) => s.world.mount.equipped?.id === mountId, T);
  expect(a.state.world.mount.equipped?.mountable).toBe(true);

  // Cercado: salir y volver a entrar con la montura equipada (paso 6).
  must(a, { type: "leaveExchange" });
  await until(
    a,
    (s) => s.exchange === null || s.exchange.phase === "closing",
    T,
  );

  // Montar y desmontar.
  must(a, { type: "toggleRide" });
  await until(a, (s) => s.world.mount.riding, T);
  must(a, { type: "toggleRide" });
  await until(a, (s) => !s.world.mount.riding, T);

  // Cercado otra vez: equipada -> establo -> cercado -> establo, y salir.
  must(a, { type: "useObject", cell: PARK.obj, skillId: 175 });
  await until(a, (s) => s.exchange?.type === 16 && s.world.park !== null, T);
  must(a, { type: "moveStableMount", move: "unequip", id: mountId });
  await until(a, (s) => s.world.mount.equipped === null, T);
  await until(
    a,
    (s) => s.world.park?.stable.some((m) => m.id === mountId) === true,
    T,
  );
  must(a, { type: "moveParkMount", move: "toPark", id: mountId });
  await until(
    a,
    (s) => s.world.park?.paddock.some((m) => m.id === mountId) === true,
    T,
  );
  must(a, { type: "moveParkMount", move: "toStable", id: mountId });
  await until(
    a,
    (s) => s.world.park?.stable.some((m) => m.id === mountId) === true,
    T,
  );
  // Vuelve a certificado para no dejar la montura (el mundo se restaura igualmente).
  must(a, { type: "moveStableMount", move: "toCertificate", id: mountId });
  await until(a, (s) => (s.world.park?.stable.length ?? 1) === 0, T);
  must(a, { type: "leaveExchange" });
  await until(
    a,
    (s) => s.exchange === null || s.exchange.phase === "closing",
    T,
  );
}

async function house(t: Team): Promise<void> {
  const { a, b } = t;
  const idB = ownId(b);
  await setKamas(t, a, HOUSE.price + 1000);

  await tp(t, a, HOUSE.doorMap, HOUSE.standA);
  await sleep(t.h, 800);
  must(a, { type: "useObject", cell: HOUSE.doorCell, skillId: 97 });
  await until(a, (s) => s.world.houseDialog !== null, T);
  expect(a.state.world.houseDialog?.price).toBe(HOUSE.price);
  must(a, { type: "buyHouse" });
  await until(a, (s) => s.inventory.kamas === 1000, T);
  await until(a, (s) => s.world.houseDialog === null, T);

  // Código nuevo (skill 81).
  must(a, { type: "useObject", cell: HOUSE.doorCell, skillId: 81 });
  await until(a, (s) => s.world.codePad?.mode === "set", T);
  must(a, { type: "submitCode", code: HOUSE.code });
  await until(a, (s) => s.world.codePad === null, T);

  // Dcdos prueba un código malo y después el bueno (skill 84), entra y sale (hQ).
  await tp(t, b, HOUSE.doorMap, HOUSE.standB);
  await sleep(t.h, 800);
  must(b, { type: "useObject", cell: HOUSE.doorCell, skillId: 84 });
  await until(b, (s) => s.world.codePad?.mode === "enter", T);
  const wrongBefore = b.state.world.codeWrongCount;
  must(b, { type: "submitCode", code: "11111111" });
  await until(b, (s) => s.world.codeWrongCount > wrongBefore, T);
  must(b, { type: "closeCode" });
  await until(b, (s) => s.world.codePad === null, T);
  must(b, { type: "useObject", cell: HOUSE.doorCell, skillId: 84 });
  await until(b, (s) => s.world.codePad?.mode === "enter", T);
  must(b, { type: "submitCode", code: HOUSE.code });
  await inMap(b, HOUSE.inside);
  expect(b.state.map?.id).toBe(HOUSE.inside);
  // El dueño entra sin código, expulsa a Dcdos (`hQ`; solo vale al dueño dentro de la casa,
  // `HouseManager.java:289-300`) y sale él mismo con su propio id.
  must(a, { type: "useObject", cell: HOUSE.doorCell, skillId: 84 });
  await inMap(a, HOUSE.inside);
  must(a, { type: "leaveHouse", id: idB });
  await inMap(b, HOUSE.doorMap);
  must(a, { type: "leaveHouse", id: ownId(a) });
  await inMap(a, HOUSE.doorMap);
  await tp(t, b, HOME_MAP, -1);

  // Venta (skill 98).
  await sleep(t.h, 600);
  must(a, { type: "useObject", cell: HOUSE.doorCell, skillId: 98 });
  await until(a, (s) => s.world.houseDialog !== null, T);
  must(a, { type: "sellHouse", price: 3_000_000 });
  await until(
    a,
    (s) => [...s.world.houses.values()].some((h) => h.owned?.forSale === true),
    T,
  );
  // El `hSK` del servidor cierra el diálogo.
  await until(a, (s) => s.world.houseDialog === null, T);
}

describe("sprint24", () => {
  it("sprint24 world systems", async () => {
    const snap: WorldSnapshot = await snapshotWorld(["Dcuno", "Dcdos"]);
    // La compra de la casa 68 exige que la cuenta no tenga otra (`Im132`); la foto devuelve las suyas.
    const freed = await freeHouses(["Dcuno"]);
    if (freed.length > 0) {
      console.log(
        `sprint24: casas ${freed.join(", ")} de Dcuno liberadas; la foto las devuelve`,
      );
    }
    const t = await openTeam({ accounts: 2, heroes: false });
    const t0 = Date.now();
    try {
      const steps: [string, (t: Team) => Promise<void>][] = [
        ["zaap", zaap],
        ["zaapi", zaapi],
        ["recolección", harvest],
        ["taller", craft],
        ["montura y cercado", mounts],
        ["casa", house],
      ];
      for (const [name, fn] of steps) {
        const s0 = Date.now();
        await fn(t);
        console.log(`sprint24: ${name} ok (${Date.now() - s0} ms)`);
      }
    } catch (err) {
      console.error(
        `sprint24: fallo; zaap=${JSON.stringify(t.a.state.world.zaap)} map=${t.a.state.map?.id} kamas=${t.a.state.inventory.kamas}`,
      );
      throw err;
    } finally {
      await closeTeam(t);
      await new Promise((r) => setTimeout(r, 4000));
      const r = await restoreWorld(snap);
      console.log(
        `sprint24: restauración cambió=${r.changed} ${r.ms} ms; total ${Date.now() - t0} ms`,
      );
    }
    expect(await worldChanged(snap)).toBe(false);
  }, 540_000);
});
