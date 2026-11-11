import { describe, expect, it } from "vitest";

import { reduce } from "../../src/reduce";
import { selectBuffItems, selectEquipped } from "../../src/selectors/inventory";
import { feed, worldState } from "../helpers";

describe("selectBuffItems (sprint 53, H76)", () => {
  it("keeps positions 20 to 27 and 66 to 74, ordered by position, and nothing else", () => {
    const state = feed(reduce, worldState(), [
      // guid~plantilla~cantidad~posición~efectos~precio; los guids van en hexadecimal.
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(
        (guid) => `OAKO${guid.toString(16)}~${guid + 9}~1~~~100`,
      ),
      // `OM<guid>|<posición>`: 7 (sombrero) y 19, 28 y 65, 75 quedan fuera.
      "OM1|-1",
      "OM2|7",
      "OM3|25",
      "OM4|20",
      "OM5|66",
      "OM6|74",
      "OM7|28",
      "OM8|19",
      "OM9|65",
      "OM10|75",
    ]);
    expect(selectBuffItems(state).map((i) => i.position)).toEqual([
      20, 25, 66, 74,
    ]);
    expect(selectBuffItems(state).map((i) => i.guid)).toEqual([4, 3, 5, 6]);
    // Siguen en `selectEquipped` (el muñeco los ignora por su posición).
    expect(selectEquipped(state).get(25)?.guid).toBe(3);
  });

  it("is empty without bonus objects", () => {
    expect(selectBuffItems(worldState())).toEqual([]);
  });
});
