import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT } from "../../src/context";
import { out } from "../../src/emit/index";
import { parseServer, type ServerPacket } from "../../src/registry";

const parse = (line: string): ServerPacket =>
  parseServer(line, DEFAULT_PARSE_CONTEXT);

const UUID = "1b4e28ba-2fa1-11d2-883f-0016d3cca427";

// Ejemplos literales del Java y del sprint 20 (regla 9); el orquestador conecta los goldens
// reales de `fixtures/golden/heroes/` después.
describe("heroes packets", () => {
  // `HeroTeamProtocol.java:29`: `"YHT|"+args[1]+"|"+JSON`, y el JSON puede llevar `|` en un
  // mensaje (p. ej. el nombre de un personaje o un texto del servidor).
  it("parses YHT with json containing pipes", () => {
    const snapshot = `{"character":"123","name":"Mully","level":133,"observedAt":1759999999999,"hp":1176,"hpMax":1176,"energy":7466,"energyMax":10000,"pods":10235,"podsMax":11191,"kamas":"3042378","job":null,"map":{"id":7438,"x":6,"y":-24},"group":[101,102],"chief":101,"master":101,"worldManaged":true,"worldFollowing":true,"cell":284,"worldBusy":null,"fight":null,"pa":null,"pm":null}`;
    const packet = parse(`YHT|${UUID}|${snapshot}`);
    expect(packet.kind).toBe("heroes.team");
    if (packet.kind !== "heroes.team") return;
    expect(packet.uuid).toBe(UUID);
    expect(packet.raw).toBe(snapshot);
    expect(packet.json).toEqual(JSON.parse(snapshot));

    const withPipes = `{"character":"7","status":"refused","message":"Maître : a|b|c"}`;
    expect(parse(`YHT|${UUID}|${withPipes}`)).toEqual({
      kind: "heroes.team",
      uuid: UUID,
      json: { character: "7", status: "refused", message: "Maître : a|b|c" },
      raw: withPipes,
    });

    // JSON roto o gigante: json = null, raw intacto.
    expect(parse(`YHT|${UUID}|{no`)).toEqual({
      kind: "heroes.team",
      uuid: UUID,
      json: null,
      raw: "{no",
    });
    const big = `"${"a".repeat(65_536)}"`;
    const bigPacket = parse(`YHT|${UUID}|${big}`);
    expect(bigPacket.kind).toBe("heroes.team");
    if (bigPacket.kind === "heroes.team") expect(bigPacket.json).toBeNull();

    expect(parse("YHT|no-es-uuid|{}").kind).toBe("malformed");
    expect(parse(`YHT|${UUID}`).kind).toBe("malformed");
  });

  // `HeroTeamProtocol.java:30` y `:37`
  it("parses YHT error json", () => {
    const fr = `{"error":"Réponse indisponible ; ne pas répéter automatiquement"}`;
    expect(parse(`YHT|${UUID}|${fr}`)).toEqual({
      kind: "heroes.team",
      uuid: UUID,
      json: { error: "Réponse indisponible ; ne pas répéter automatiquement" },
      raw: fr,
    });
    const busy = `{"error":"État temporairement indisponible"}`;
    const packet = parse(`YHT|${UUID}|${busy}`);
    expect(packet.kind).toBe("heroes.team");
    if (packet.kind === "heroes.team") {
      expect(packet.json).toEqual({
        error: "État temporairement indisponible",
      });
    }
  });

  // `HeroQuestSync.java:61` (`YHQ|<id>|<token UUID>`)
  it("rejects YHQ with bad ticket", () => {
    expect(parse(`YHQ|123|${UUID}`)).toEqual({
      kind: "heroes.questTicket",
      characterId: "123",
      ticket: UUID,
    });
    expect(parse("YHQ|123|nada").kind).toBe("malformed");
    expect(parse(`YHQ|123|${UUID.toUpperCase()}`).kind).toBe("malformed");
    expect(parse(`YHQ|${UUID}`).kind).toBe("malformed");
    expect(parse(`YHQ|12x|${UUID}`).kind).toBe("malformed");
    expect(parse(`YHQ|123|${UUID}|x`).kind).toBe("malformed");
  });

  it("teamAction encodes args and caps 2048", () => {
    expect(out.heroes.teamRead(UUID)).toBe(`YHT|${UUID}|read`);
    expect(out.heroes.teamSets(UUID)).toBe(`YHT|${UUID}|sets`);
    expect(out.heroes.teamConsumables(UUID)).toBe(`YHT|${UUID}|consumables`);
    expect(out.heroes.teamQuests(UUID, "", 0)).toBe(`YHT|${UUID}|quests||0`);
    expect(out.heroes.teamQuests(UUID, UUID, 2)).toBe(
      `YHT|${UUID}|quests|${UUID}|2`,
    );
    // Maestro: grant con la lista de ids (la coma va codificada; el servidor la decodifica).
    expect(out.heroes.teamAction(UUID, "grant", 1, ["group", "101,102"])).toBe(
      `YHT|${UUID}|grant|1|group|101%2C102`,
    );
    expect(out.heroes.teamAction(UUID, "travel", 7, [UUID])).toBe(
      `YHT|${UUID}|travel|7|${UUID}`,
    );
    expect(out.heroes.teamAction(UUID, "world-follow", 3, ["legacy"])).toBe(
      `YHT|${UUID}|world-follow|3|legacy`,
    );
    expect(out.heroes.teamAction(UUID, "unfollow", 4, ["a|b ñ"])).toBe(
      `YHT|${UUID}|unfollow|4|a%7Cb%20%C3%B1`,
    );
    expect(out.heroes.questReplay("123", UUID)).toBe(`YHQ|123|${UUID}`);

    const fits = "a".repeat(2048 - `YHT|${UUID}|grant|1|`.length);
    expect(out.heroes.teamAction(UUID, "grant", 1, [fits]).length).toBe(2048);
    expect(() => out.heroes.teamAction(UUID, "grant", 1, [`${fits}a`])).toThrow(
      RangeError,
    );
    expect(() => out.heroes.teamRead("x")).toThrow(RangeError);
    expect(() => out.heroes.teamAction(UUID, "grant", 0, [])).toThrow(
      RangeError,
    );
    expect(() => out.heroes.questReplay("1", "x")).toThrow(RangeError);
  });
});
