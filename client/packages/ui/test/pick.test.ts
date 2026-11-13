import { describe, expect, it } from "vitest";

import { type Pick, resolveTap } from "../src/components/ItemSlot/pick";

const T = "application/x-dc-item";
const picked: Pick = { type: T, data: "1f", peek: false };

describe("elegir y soltar: resolveTap (sprint 55, T4)", () => {
  it("sin nada elegido, tocar un objeto lo elige", () => {
    expect(
      resolveTap(null, { dragData: "1f", type: T, accepts: false }),
    ).toEqual({ action: "pick", pick: picked });
  });

  it("sin nada elegido, tocar una casilla vacía no hace nada", () => {
    expect(resolveTap(null, { type: T, accepts: true })).toEqual({
      action: "none",
    });
  });

  it("volver a tocar el objeto elegido lo suelta", () => {
    expect(
      resolveTap(picked, { dragData: "1f", type: T, accepts: true }),
    ).toEqual({ action: "clear" });
  });

  it("tocar un destino que acepta soltados suelta ahí, aunque tenga objeto", () => {
    expect(resolveTap(picked, { type: T, accepts: true })).toEqual({
      action: "drop",
      pick: picked,
    });
    expect(
      resolveTap(picked, { dragData: "2a", type: T, accepts: true }),
    ).toEqual({ action: "drop", pick: picked });
  });

  it("tocar otro objeto que no acepta cambia la elección", () => {
    expect(
      resolveTap(picked, { dragData: "2a", type: T, accepts: false }),
    ).toEqual({ action: "pick", pick: { type: T, data: "2a", peek: false } });
  });

  it("tocar una casilla vacía que no acepta mantiene la elección", () => {
    expect(resolveTap(picked, { type: T, accepts: false })).toEqual({
      action: "none",
    });
  });
});
