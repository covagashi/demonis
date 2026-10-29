import { describe, expect, it } from "vitest";
import type { LangData } from "../../src/lang/types";
import { reduce } from "../../src/reduce";
import { selectHouseView } from "../../src/selectors/house";
import type { SessionState } from "../../src/state/types";
import { feed, worldState } from "../helpers";
import { enterWorld } from "../movement/harness";

const withSkill = (skill = 84): SessionState => {
  const s = worldState();
  return { ...s, world: { ...s.world, lastSkill: skill } };
};

describe("house state", () => {
  it("reduces hP, hL, hG and hSK into the map houses", () => {
    const s = feed(reduce, worldState(), [
      "hP12|Dcuno;0;Pippoptest;1,9y6tc,5,73",
      "hP13|;1",
      "hL+|12;1;0;0",
      "hG12;Pippoptest;1,9y6tc,5,73;29694",
    ]);
    expect([...s.world.houses.keys()]).toEqual([12, 13]);
    expect(s.world.houses.get(12)).toMatchObject({
      ownerPseudo: "Dcuno",
      forSale: false,
      owned: { access: 1, forSale: false, price: 0 },
      guild: { name: "Pippoptest" },
      guildRights: 29694,
    });
    expect(s.world.houses.get(13)).toMatchObject({
      ownerPseudo: null,
      forSale: true,
      owned: null,
    });
    // Vender: `hV` cierra el diálogo y `hSK` fija el precio.
    const sold = feed(reduce, s, ["hCK12|0", "hV", "hSK12|2500000"]);
    expect(sold.world.houseDialog).toBeNull();
    expect(sold.world.houses.get(12)).toMatchObject({
      forSale: true,
      owned: { price: 2500000 },
    });
    // Un `hP` posterior (recarga del mapa) descarta lo viejo de `hL` y `hG`.
    const reloaded = feed(reduce, sold, ["hP12|Dcuno;1"]);
    expect(reloaded.world.houses.get(12)?.owned).toBeNull();
    // Paquetes de una casa desconocida no crean nada.
    expect(feed(reduce, worldState(), ["hL+|5;1;0;0"]).world.houses.size).toBe(
      0,
    );
  });

  it("clears houses on map change", () => {
    const base = feed(reduce, withSkill(), [
      "hP12|Dcuno;0",
      "KCK0|8",
      "hCK12|100",
    ]);
    expect(base.world.houses.size).toBe(1);
    expect(base.world.houseDialog).not.toBeNull();
    expect(base.world.codePad).not.toBeNull();
    const next = feed(reduce, base, ["GDM|7411|0802221745|3a045c1f"]);
    expect(next.world.houses.size).toBe(0);
    expect(next.world.houseDialog).toBeNull();
    expect(next.world.codePad).toBeNull();
  });

  it("KCK target follows the last skill sent", () => {
    const w = enterWorld({ mapId: 7411, ownCell: 311 });
    const target = (skill: number): string | undefined => {
      w.session.do({ type: "useObject", cell: 297, skillId: skill });
      w.emit("KCK0|8");
      const pad = w.session.getState().world.codePad;
      w.emit("KV");
      return pad?.target;
    };
    expect(target(84)).toBe("house");
    expect(target(81)).toBe("house");
    expect(target(97)).toBe("house");
    expect(target(105)).toBe("trunk");
    expect(target(104)).toBe("trunk");
    expect(target(153)).toBe("trunk");
    expect(w.session.getState().world.codePad).toBeNull();
  });

  it("KCK without house or trunk skill is ignored", () => {
    const none = feed(reduce, worldState(), ["KCK0|8"]);
    expect(none.world.codePad).toBeNull();
    const w = enterWorld({ mapId: 7411, ownCell: 311 });
    w.session.do({ type: "useObject", cell: 297, skillId: 999 });
    w.emit("KCK0|8");
    expect(w.session.getState().world.codePad).toBeNull();
    // Una skill de casa la abre; otra skill posterior la invalida; el cambio de mapa también.
    w.session.do({ type: "useObject", cell: 297, skillId: 84 });
    w.emit("KCK0|8");
    expect(w.session.getState().world.codePad).not.toBeNull();
    w.emit("KV");
    w.session.do({ type: "useObject", cell: 297, skillId: 999 });
    w.emit("KCK0|8");
    expect(w.session.getState().world.codePad).toBeNull();
    w.session.do({ type: "useObject", cell: 297, skillId: 84 });
    expect(w.session.getState().world.lastSkill).toBe(84);
    w.emit("GDM|7411|0802221745|3a045c1f");
    expect(w.session.getState().world.lastSkill).toBeNull();
    w.emit("KCK0|8");
    expect(w.session.getState().world.codePad).toBeNull();
  });

  it("a late KV after KKE does not drop the skill sent again", () => {
    // Captura real del e2e (23-oct-2026): el `KV` que acompaña a `KKE` llega después de que el
    // cliente ya ha vuelto a mandar la skill 84; el `KCK` siguiente tiene que abrir el teclado.
    const w = enterWorld({ mapId: 7411, ownCell: 311 });
    w.session.do({ type: "useObject", cell: 297, skillId: 84 });
    w.emit("KCK0|8");
    w.emit("KKE");
    w.session.do({ type: "closeCode" });
    w.session.do({ type: "useObject", cell: 297, skillId: 84 });
    w.emit("KV");
    w.emit("KV");
    w.emit("KCK0|8");
    expect(w.session.getState().world.codePad).toMatchObject({
      mode: "enter",
      target: "house",
    });
    // El `KCK` consume la skill: otro `KCK` sin skill nueva no abre teclado.
    expect(w.session.getState().world.lastSkill).toBeNull();
  });

  it("KKE marks the pad wrong and counts it", () => {
    const open = feed(reduce, withSkill(), ["KCK0|8"]);
    expect(open.world.codePad).toEqual({
      mode: "enter",
      digits: 8,
      wrong: false,
      target: "house",
    });
    const wrong = feed(reduce, open, ["KKE"]);
    expect(wrong.world.codePad?.wrong).toBe(true);
    expect(wrong.world.codeWrongCount).toBe(1);
    const closed = feed(reduce, wrong, ["KV"]);
    expect(closed.world.codePad).toBeNull();
    expect(closed.world.codeWrongCount).toBe(1);
  });
});

describe("selectHouseView", () => {
  const LANG = {
    houses: {
      H: {
        h: { "74": { n: "Casa pequeña de Piedra", d: "..." } },
        m: { "10298": 74 },
      },
    },
  } as unknown as LangData;

  it("own house is matched by the account nickname, not the character name", () => {
    const base = worldState();
    const state = feed(
      reduce,
      {
        ...base,
        account: base.account && { ...base.account, nickname: "Dctest1" },
      } as SessionState,
      ["hP12|Dctest1;0", "hP13|Dcotro;0", "hP14|Dcotro;1"],
    );
    expect(state.character?.name).not.toBe("Dctest1");
    const rows = selectHouseView(state, LANG)?.houses;
    expect(rows?.map((r) => r.own)).toEqual([true, false, false]);
  });

  it("selectHouseView: name from houses lang", () => {
    const state = feed(reduce, worldState(), [
      "hP12|Dcuno;0;Pippoptest;1,9y6tc,5,73",
      "hP13|;1",
      "hL+|12;1;0;0",
      "hCK13|2500000",
    ]);
    const view = selectHouseView(state, LANG);
    expect(view?.houses.map((h) => h.name)).toEqual([
      "Casa pequeña de Piedra",
      "Casa pequeña de Piedra",
    ]);
    expect(view?.houses[0]).toMatchObject({
      ownerPseudo: "Dcuno",
      own: true,
      guildName: "Pippoptest",
      forSale: false,
    });
    expect(view?.houses[1]).toMatchObject({ ownerPseudo: null, forSale: true });
    expect(view?.dialog).toMatchObject({ price: 2500000, mode: "buy" });
    expect(selectHouseView(state, {} as LangData)?.houses[0]?.name).toBeNull();
    expect(selectHouseView(worldState(), LANG)).toBeNull();
  });

  it("dialog uses the house name from H.h outside the house", () => {
    // Desde la puerta el mapa es el exterior (7289), que no está en `H.m`: manda el id de `hCK`.
    const lang = {
      houses: {
        H: {
          h: { "662": { n: "Casa pequeña de Astrub", d: "" } },
          m: { "10298": 74 },
        },
      },
    } as unknown as LangData;
    const state = feed(reduce, worldState(), ["hP662|;1", "hCK662|4000000"]);
    const view = selectHouseView(
      {
        ...state,
        map: state.map && { ...state.map, id: 7289 },
      } as SessionState,
      lang,
    );
    expect(view?.dialog).toMatchObject({
      houseId: 662,
      name: "Casa pequeña de Astrub",
    });
    expect(view?.houses[0]?.name).toBe("Casa pequeña de Astrub");
  });
});
