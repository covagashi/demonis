import { describe, expect, it } from "vitest";

import { handleIntent } from "../../src/intents/index";
import { reduce } from "../../src/reduce";
import { selectQuickBar } from "../../src/selectors/hud";
import {
  QUICK_SET_PENDING_MS,
  selectQuickSets,
} from "../../src/state/quickSets";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";

/** Mundo con dos objetos: guid 0x10 en posición 2 (anillo) y 0x11 en mochila. */
function withItems(): SessionState {
  return feed(reduce, worldState(), [
    "OAKO10~1d4~1~2~~100;",
    "OAKO11~1d5~1~~~100;",
  ]);
}

describe("item.quickSet reducer", () => {
  it("creates, renames and deletes entries from xC", () => {
    let s = feed(reduce, withItems(), ["xC0|1|Prueba"]);
    expect(s.inventory.quickSets.get(0)).toEqual({
      index: 0,
      icon: 1,
      name: "Prueba",
      items: null,
    });
    s = feed(reduce, s, ["xC0|2|Renombrado"]);
    expect(s.inventory.quickSets.get(0)?.name).toBe("Renombrado");
    s = feed(reduce, s, ["xC0|0|"]);
    expect(s.inventory.quickSets.size).toBe(0);
    // Un borrado de uno inexistente no hace nada.
    expect(feed(reduce, s, ["xC4|0|"]).inventory.quickSets.size).toBe(0);
  });

  it("quick set keeps items on rename", () => {
    let s = feed(reduce, withItems(), ["xC1|3|Otro", "Os1|Otro|3|16,2;0,17*"]);
    expect(s.inventory.quickSets.get(1)?.items).toEqual([
      { guid: 16, position: 2 },
    ]);
    s = handleIntent(
      s,
      { type: "quickSetRename", index: 1, icon: 4, name: "Cambiado" },
      100,
    ).state;
    s = feed(reduce, s, ["xC1|4|Cambiado"]);
    expect(s.inventory.quickSets.get(1)).toEqual({
      index: 1,
      icon: 4,
      name: "Cambiado",
      items: [{ guid: 16, position: 2 }],
    });
  });

  it("save fills items from equipped", () => {
    let s = feed(reduce, withItems(), ["xC0|1|Prueba"]);
    expect(s.inventory.quickSets.get(0)?.items).toBeNull();
    const out = handleIntent(s, { type: "quickSetSave", index: 0 }, 10);
    expect(out.result).toEqual({ ok: true });
    s = feed(reduce, out.state, ["xC0|1|Prueba"]);
    expect(s.inventory.quickSets.get(0)?.items).toEqual([
      { guid: 16, position: 2 },
    ]);
    expect(s.inventory.quickSetPending.size).toBe(0);
  });

  it("create fills items from equipped too", () => {
    const out = handleIntent(
      withItems(),
      { type: "quickSetCreate", index: 5, icon: 2, name: "Nuevo" },
      10,
    );
    const s = feed(reduce, out.state, ["xC5|2|Nuevo"]);
    expect(s.inventory.quickSets.get(5)?.items).toEqual([
      { guid: 16, position: 2 },
    ]);
  });

  it("Os fills items and drops the soul stone entry", () => {
    const s = feed(reduce, worldState(), [
      "xC1|3|Otro",
      "Os1|Otro|3|602718,2;0,17*",
    ]);
    expect(s.inventory.quickSets.get(1)).toEqual({
      index: 1,
      icon: 3,
      name: "Otro",
      items: [{ guid: 602718, position: 2 }],
    });
    const empty = feed(reduce, worldState(), [
      "xC2|3|Vacio",
      "Os2|Vacio|3|0,17*",
    ]);
    expect(empty.inventory.quickSets.get(2)?.items).toEqual([]);
  });
});

describe("cs of quick sets", () => {
  it("stores the last rejection and cancels pending", () => {
    let s = feed(reduce, worldState(), ["xC0|1|Prueba"]);
    s = handleIntent(s, { type: "quickSetEquip", index: 0 }, 5).state;
    expect(s.inventory.quickSetPending.get(0)).toEqual({
      action: "equip",
      at: 5,
    });
    s = feed(reduce, s, [
      "cs<font color='#B9121B'>Este conjunto está vacío.</font>",
    ]);
    expect(s.inventory.quickSetError).toBe("Este conjunto está vacío.");
    expect(s.inventory.quickSetPending.size).toBe(0);
    // El texto sigue yendo al chat.
    expect(s.chat.lines.length).toBeGreaterThan(0);
    for (const text of [
      "Nombra primero este conjunto.",
      "Conjunto inválido : emplazamiento, icono o nombre incorrecto.",
      "Equipamiento rápido : Personnage en combat",
    ]) {
      const next = feed(reduce, s, [`cs<font color='#B9121B'>${text}</font>`]);
      expect(next.inventory.quickSetError).toBe(text);
    }
  });

  it("clears pending on the equipped message and the error on a new xC", () => {
    let s = feed(reduce, worldState(), ["xC0|1|Prueba"]);
    s = handleIntent(s, { type: "quickSetEquip", index: 0 }, 5).state;
    s = feed(reduce, s, [
      "cs<font color='#B9121B'>Tu equipo rápido 'Prueba' ha sido equipado</font>",
    ]);
    expect(s.inventory.quickSetPending.size).toBe(0);
    expect(s.inventory.quickSetError).toBeNull();
    s = feed(reduce, s, [
      "cs<font color='#B9121B'>Este conjunto está vacío.</font>",
      "xC0|1|Prueba",
    ]);
    expect(s.inventory.quickSetError).toBeNull();
  });

  it("ignores unrelated server texts", () => {
    const s = feed(reduce, worldState(), [
      "cs<font color='#000000'>Hola</font>",
    ]);
    expect(s.inventory.quickSetError).toBeNull();
  });
});

describe("selectQuickSets", () => {
  it("returns 10 slots with inUse and a pending that expires after 3 s", () => {
    let s = feed(reduce, withItems(), [
      "xC0|1|Prueba",
      "Os0|Prueba|1|16,2;0,17*",
      "xC1|1|Mochila",
      "Os1|Mochila|1|17,2;0,17*",
      "xC2|1|Sin",
    ]);
    s = handleIntent(s, { type: "quickSetEquip", index: 1 }, 1000).state;
    const slots = selectQuickSets(s, 1000 + QUICK_SET_PENDING_MS - 1);
    expect(slots).toHaveLength(10);
    expect(slots.map((x) => x.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(slots[0]).toMatchObject({ inUse: true, pending: null });
    expect(slots[0]?.set?.name).toBe("Prueba");
    expect(slots[1]).toMatchObject({ inUse: false, pending: "equip" });
    expect(slots[2]).toMatchObject({ inUse: false, set: { items: null } });
    expect(slots[3]).toEqual({
      index: 3,
      set: null,
      inUse: false,
      pending: null,
    });
    expect(
      selectQuickSets(s, 1000 + QUICK_SET_PENDING_MS)[1]?.pending,
    ).toBeNull();
  });

  it("an empty known set is never in use", () => {
    const s = feed(reduce, worldState(), ["xC0|1|Vac", "Os0|Vac|1|0,17*"]);
    expect(selectQuickSets(s)[0]?.inUse).toBe(false);
  });
});

describe("quick bar shortcut", () => {
  it("resolves a quickSet shortcut against the map with index minus one", () => {
    const s = feed(reduce, worldState(), [
      "xC2|7|Tres",
      "OrA5;-3;QS",
      "OrA6;-4;QS",
    ]);
    const slots = selectQuickBar(s, "items", 1);
    expect(slots[4]?.content).toMatchObject({
      kind: "quickSet",
      index: 3,
      set: { index: 2, name: "Tres", icon: 7 },
    });
    // Sin conjunto conocido queda el acceso tal cual.
    expect(slots[5]?.content).toEqual({ kind: "quickSet", index: 4 });
  });
});
