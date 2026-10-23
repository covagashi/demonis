/**
 * Reducer del inventario (sprint 21 T3): `OAKO`, `OR`, `OQ`, `OM`, `OAE`, `OdE`, `OT`, `OS`.
 * La captura real `fixtures/golden/item/inventory-basic.jsonl` (sesión h4 = personaje 39) trae el
 * inventario de `ASK`, `OQ`, `OAKO`, `OR`, `OT` y los `Ow`.
 */

import { type FixtureRecord, parseRecord } from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { reduce } from "../../src/reduce";
import { selectBag, selectEquipped } from "../../src/selectors/inventory";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

const raw = import.meta.glob("../../../../fixtures/golden/item/*.jsonl", {
  query: "?raw",
  import: "default",
  eager: true,
});

function inLines(file: string, session: string): string[] {
  const entry = Object.entries(raw).find(([path]) => path.endsWith(file));
  expect(entry, `falta item/${file}`).toBeDefined();
  return String((entry as [string, unknown])[1])
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l): FixtureRecord => parseRecord(l))
    .filter((r) => r.dir === "in" && r.s === session && r.ch === "game")
    .map((r) => r.line);
}

function hero39(): SessionState {
  const base = worldState();
  if (base.character === null) throw new Error("sin personaje");
  return { ...base, character: { ...base.character, id: 39, name: "Dcdos" } };
}

describe("inventory reducer", () => {
  it("reduces OAKO OR OQ OM sequence from golden", () => {
    // Parte real: el `ASK`, los `OQ`, el `OAKO`, el `OR` y el `OT` de la captura.
    const real = inLines("inventory-basic.jsonl", "h4");
    const afterGolden = feed(reduce, hero39(), real);
    const items = afterGolden.inventory.items;
    // 539148 (0x83a0c) sube a 8 con `OQ`; 539150 llegó con `OAKO83a10`; 539149 se borró con `OR`.
    expect(items.get(539148)?.quantity).toBe(8);
    expect(items.get(539152)).toMatchObject({ templateId: 0x76a, quantity: 2 });
    expect(items.has(539149)).toBe(false);
    expect(afterGolden.inventory.tool).toBeNull();
    expect(afterGolden.inventory.pods).toEqual({ used: 75, max: 10099 });

    // El servidor actual no contesta `OM` al equipar (bug de conversión en `GameClient.kt`,
    // `sprint-21-t1.md`), así que no hay golden de respuesta. Líneas literales del Java:
    // `SocketManager.java:1541-1548` (`OM<guid>|<pos>`; vacío = mochila).
    const equipped = feed(reduce, afterGolden, ["OM539150|0"]);
    expect(equipped.inventory.items.get(539150)?.position).toBe(0);
    expect(selectEquipped(equipped).get(0)?.guid).toBe(539150);
    expect(selectBag(equipped).some((item) => item.guid === 539150)).toBe(
      false,
    );

    const unequipped = feed(reduce, equipped, ["OM539150|"]);
    expect(unequipped.inventory.items.get(539150)?.position).toBe(-1);
    expect(selectEquipped(unequipped).size).toBe(0);
    expect(selectBag(unequipped).some((item) => item.guid === 539150)).toBe(
      true,
    );
  });

  it("applies several objects of one OAKO and clears the error on OM", () => {
    const base = feed(reduce, worldState(), [
      "OAKO1~10~1~~~100;2~11~3~~~100;*O3~12~2~~~101;",
      "OAEL",
    ]);
    expect([...base.inventory.items.keys()].sort()).toEqual([1, 2, 3]);
    expect(base.inventory.lastError).toBe("equip:L");
    const moved = feed(reduce, base, ["OM1|2"]);
    expect(moved.inventory.lastError).toBeNull();
    expect(feed(reduce, base, ["OdE"]).inventory.lastError).toBe("delete");
  });

  it("tracks the tool and the active sets", () => {
    const state = feed(reduce, worldState(), [
      "OT24",
      "OS+6|26;27|76#2#0#0#0d0+2",
    ]);
    expect(state.inventory.tool).toBe(24);
    expect(state.inventory.setBonuses.get(6)).toBe("26;27|76#2#0#0#0d0+2");
    const after = feed(reduce, state, ["OT", "OS-6"]);
    expect(after.inventory.tool).toBeNull();
    expect(after.inventory.setBonuses.size).toBe(0);
  });

  it("keeps kamas from stats.full", () => {
    const state = feed(reduce, worldState(), [
      `As5000,4200,6000|1520|5|2|0~0,0,0,0,0,0|245,245|10000,10000|300|100|6,0,0,0,6|3,0,0,0,3|${"0,0,0,0,0|".repeat(40)}`,
    ]);
    expect(state.inventory.kamas).toBe(1520);
  });
});
