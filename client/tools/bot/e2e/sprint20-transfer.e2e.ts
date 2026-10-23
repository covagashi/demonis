/**
 * E2E del sprint 20 (T13), transferencia de objetos entre héroes contra Demonis REAL en docker: dos
 * pilas (`ITEM 468 5` y `ITEM 289 7`) para `dctest2`, que las pasa a `dctest3` con el
 * `InventoryTransfer` real (`inviter: "source"`, intercambio nativo `ER1`/`EA`/`EMO+`/`EK`/`EK`).
 * Caso negativo: con `dctest3` en otro mapa la transferencia se rechaza en local, sin `ER1`.
 * Al terminar borra las pilas (`Od`) y restaura el mundo (`restoreWorld`).
 */

import { afterEach, describe, expect, it } from "vitest";

import { restoreWorld, snapshotWorld } from "../src/flows/worldSnapshot";
import {
  CHARACTERS,
  cleanTeam,
  deleteStack,
  giveItem,
  type HeroTeam,
  lines,
  openHeroTeam,
  sleep,
  tp,
} from "./sprint20-support";

let open: HeroTeam | null = null;

afterEach(async () => {
  if (open !== null) {
    const team = open;
    open = null;
    await cleanTeam(team);
  }
});

const PILES = [
  { template: 468, quantity: 5 },
  { template: 289, quantity: 7 },
] as const;

describe("sprint20 transfer", () => {
  it("sprint20 transfer: two stacks from dctest2 to dctest3", async () => {
    const world = await snapshotWorld(CHARACTERS);
    try {
      const team = await openHeroTeam();
      open = team;
      const gm = team.bot("h1");
      const donor = team.bot("h2");
      const receiver = team.bot("h3");
      const guids: number[] = [];
      for (const pile of PILES) {
        guids.push(await giveItem(gm, donor, pile.template, pile.quantity));
      }
      const items = guids.map((guid, i) => ({
        guid,
        quantity: PILES[i]?.quantity ?? 0,
      }));
      try {
        // Negativo: `dctest3` en otro mapa; rechazo local y ni un `ER1`.
        await tp(gm, receiver, 10305, -1);
        const mark = team.harness.log.mark();
        const refused = await team.transfer.run({
          from: "h2",
          to: "h3",
          items,
          inviter: "source",
        });
        console.log(
          `sprint20 transfer: mapa distinto -> ${JSON.stringify(refused)}`,
        );
        expect(refused.ok).toBe(false);
        for (const bs of [donor, receiver]) {
          expect(
            lines(team.harness, bs, mark, "out").filter((e) =>
              /^(ER|EA|EMO|EK)/.test(e.line),
            ),
          ).toEqual([]);
        }
        expect(donor.state.exchange).toBeNull();
        for (const g of guids) {
          expect(donor.state.inventory.items.has(g)).toBe(true);
        }

        // Positivo: los dos de vuelta en el mismo mapa.
        await tp(gm, receiver, donor.state.map?.id ?? 10298, -1);
        await sleep(team.harness, 500);
        const t0 = team.harness.clock.now();
        const result = await team.transfer.run({
          from: "h2",
          to: "h3",
          items,
          inviter: "source",
        });
        console.log(
          `sprint20 transfer: ${JSON.stringify(result)} en ${team.harness.clock.now() - t0} ms`,
        );
        expect(result).toEqual({ ok: true, moved: 2 });
        await receiver.waitForState(
          (s) => guids.every((g) => s.inventory.items.has(g)),
          { timeoutMs: 5000 },
        );
        items.forEach((it, i) => {
          expect(receiver.state.inventory.items.get(it.guid)).toMatchObject({
            templateId: PILES[i]?.template,
            quantity: it.quantity,
          });
          expect(donor.state.inventory.items.has(it.guid)).toBe(false);
        });
        // Cerrado con éxito: `EVa` deja `phase: "closing"` y `result: "done"` hasta el siguiente paquete.
        for (const bs of [donor, receiver]) {
          expect(bs.state.exchange?.phase ?? "closing").toBe("closing");
          expect(bs.state.exchange?.result ?? "done").toBe("done");
        }
      } finally {
        for (const g of guids) {
          await deleteStack(receiver, g);
          await deleteStack(donor, g);
        }
      }
    } finally {
      if (open !== null) {
        const team = open;
        open = null;
        await cleanTeam(team);
      }
      await restoreWorld(world);
    }
  }, 180_000);
});
