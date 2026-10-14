import { describe, expect, it } from "vitest";

import type { Actor } from "../../src/actors/types";
import { reduce } from "../../src/reduce";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";
import { add, alter, gm, npc, player, remove } from "./wires";

/** Personaje local de `worldState()`: id 38. */
const OWN = 38;

function apply(state: SessionState, ...entries: Parameters<typeof gm>) {
  return reduce(state, gm(...entries), 0);
}

function actor(state: SessionState, id: number): Actor {
  const found = state.actors.get(id);
  if (found === undefined) throw new Error(`falta el actor ${id}`);
  return found;
}

describe("actors (sprint 13 T3)", () => {
  it("actors: GM entries applied last to first", () => {
    const base = worldState();
    // `GM|-5|+5;...`: se procesa primero el alta y después la baja, así que desaparece.
    const gone = apply(base, remove(5), add(player({ id: 5 })));
    expect(gone.actors.has(5)).toBe(false);
    // Al revés (`GM|+5|-5`): primero la baja (sin efecto) y después el alta.
    const kept = apply(base, add(player({ id: 5 })), remove(5));
    expect(kept.actors.has(5)).toBe(true);
    // El último paquete recibe el primer `addedSeq`: el primero de la lista queda delante.
    const both = apply(
      base,
      add(player({ id: 6 })),
      add(player({ id: 7 })),
      add(npc({ id: 8 })),
    );
    expect(actor(both, 8).addedSeq).toBe(1);
    expect(actor(both, 7).addedSeq).toBe(2);
    expect(actor(both, 6).addedSeq).toBe(3);
    expect(actor(both, 6)).toMatchObject({ kind: "player", dir: 1, cell: 100 });
    expect(actor(both, 8).kind).toBe("npc");
    // Sin cambios, mismo estado (también con `entries []`) y sin mutar el Map anterior.
    expect(apply(both)).toBe(both);
    expect(apply(both, remove(999))).toBe(both);
    expect(base.actors.size).toBe(0);
    expect(both.actors.size).toBe(3);
  });

  it("actors: cell -1 resolves to own cell", () => {
    const base = worldState();
    // El propio personaje aún no ha llegado: se guarda -1.
    const waiting = apply(base, add(player({ id: 9, cell: -1 })));
    expect(actor(waiting, 9).cell).toBe(-1);
    // Llega el propio personaje (id 38): los de celda -1 pasan a su celda.
    const arrived = apply(waiting, add(player({ id: OWN, cell: 212 })));
    expect(actor(arrived, 9).cell).toBe(212);
    expect(actor(arrived, OWN).cell).toBe(212);
    // Con el propio personaje ya presente, un -1 se resuelve al entrar.
    const direct = apply(arrived, add(player({ id: 10, cell: -1 })));
    expect(actor(direct, 10).cell).toBe(212);
    // En una misma ráfaga: el último se procesa antes (el propio personaje va al final del `GM`).
    const burst = apply(
      base,
      add(player({ id: 11, cell: -1 })),
      add(player({ id: OWN, cell: 300 })),
    );
    expect(actor(burst, 11).cell).toBe(300);
    expect(actor(burst, OWN).cell).toBe(300);
    // El propio personaje con celda -1 no resuelve a nadie.
    const lost = apply(
      apply(base, add(player({ id: 12, cell: -1 }))),
      add(player({ id: OWN, cell: -1 })),
    );
    expect(actor(lost, 12).cell).toBe(-1);
  });

  it("actors: alter replaces and bumps addedSeq", () => {
    const base = apply(
      worldState(),
      add(player({ id: 20 })),
      add(player({ id: 21 })),
    );
    // 21 recibió 1 y 20 recibió 2.
    expect(actor(base, 20).addedSeq).toBe(2);
    const old = actor(base, 21);
    const altered = apply(base, alter(player({ id: 21, cell: 150, dir: 5 })));
    expect(actor(altered, 21)).not.toBe(old);
    expect(actor(altered, 21)).toMatchObject({
      cell: 150,
      dir: 5,
      addedSeq: 3,
    });
    expect(actor(altered, 20)).toBe(actor(base, 20));
    // Una alta sobre un id existente es como una re-creación.
    const again = apply(altered, add(npc({ id: 21 })));
    expect(actor(again, 21)).toMatchObject({ kind: "npc", addedSeq: 4 });
    // Un `~` de un id desconocido lo crea.
    const created = apply(base, alter(player({ id: 22 })));
    expect(actor(created, 22).addedSeq).toBe(3);
  });

  it("actors: remove own actor", () => {
    const base = apply(
      worldState(),
      add(player({ id: OWN, cell: 77 })),
      add(player({ id: 30 })),
    );
    expect(base.actors.has(OWN)).toBe(true);
    const removed = apply(base, remove(OWN));
    expect(removed.actors.has(OWN)).toBe(false);
    expect(removed.actors.has(30)).toBe(true);
    // Id desconocido: mismo estado.
    expect(apply(removed, remove(OWN))).toBe(removed);
  });

  it("actors: cleared on new map", () => {
    const base = apply(worldState(), add(player({ id: 40 })));
    expect(base.actors.size).toBe(1);
    const next = feed(reduce, base, ["GDM|10299|0802221745|3a045c1f"]);
    expect(next.actors.size).toBe(0);
  });

  it("actors: kept on same map", () => {
    const base = apply(worldState(), add(player({ id: 41 })));
    const next = feed(reduce, base, ["GDM|10298|0802221745|3a045c1f"]);
    expect(next.actors.size).toBe(1);
    expect(next.actors.get(41)).toBe(base.actors.get(41));
  });

  it("actors: eD updates dir", () => {
    const base = apply(worldState(), add(player({ id: 50, dir: 1 })));
    const turned = reduce(base, { kind: "actor.direction", id: 50, dir: 6 }, 0);
    expect(actor(turned, 50).dir).toBe(6);
    expect(actor(turned, 50).wire.dir).toBe(1);
    expect(base.actors.get(50)?.dir).toBe(1);
    // Misma dirección o actor desconocido: mismo estado.
    expect(reduce(turned, { kind: "actor.direction", id: 50, dir: 6 }, 0)).toBe(
      turned,
    );
    expect(reduce(turned, { kind: "actor.direction", id: 51, dir: 2 }, 0)).toBe(
      turned,
    );
  });
});
