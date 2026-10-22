import { describe, expect, it } from "vitest";

import { reduce } from "../../src/reduce";
import { feed, worldState } from "../helpers";

const uuid = (n: number): string =>
  `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;

describe("reduce heroes.team and heroes.questTicket", () => {
  it("keeps replies FIFO at 32 and tickets FIFO at 8", () => {
    const lines: string[] = [];
    for (let i = 1; i <= 40; i++) {
      lines.push(
        `YHT|${uuid(i)}|{"character":"1","status":"confirmed","message":"Groupe rejoint"}`,
      );
    }
    for (let i = 1; i <= 10; i++) lines.push(`YHQ|1|${uuid(i)}`);
    const state = feed(reduce, worldState(), lines, 777);
    const { replies, questTickets } = state.demonis.heroTeam;
    expect(replies.size).toBe(32);
    expect(replies.has(uuid(8))).toBe(false);
    expect(replies.get(uuid(9))?.status).toBe("confirmed");
    expect(replies.get(uuid(40))?.at).toBe(777);
    expect(questTickets).toHaveLength(8);
    expect(questTickets[0]).toEqual({
      characterId: "1",
      ticket: uuid(3),
      at: 777,
    });
  });

  it("interprets a read snapshot, a grant, sets and errors", () => {
    const snapshot = `{"character":"123","name":"Mully","level":133,"observedAt":1759999999999,"hp":1176,"hpMax":1176,"energy":7466,"energyMax":10000,"pods":10235,"podsMax":11191,"kamas":"3042378","job":null,"map":{"id":7438,"x":6,"y":-24},"group":[101,102],"chief":101,"master":101,"worldManaged":true,"worldFollowing":true,"cell":284,"worldBusy":null,"fight":null,"pa":null,"pm":null}`;
    const state = feed(
      reduce,
      worldState(),
      [
        `YHT|${uuid(1)}|${snapshot}`,
        `YHT|${uuid(2)}|{"character":"123","status":"confirmed","message":"Plan autorisé pendant 30 secondes","grant":"${uuid(9)}"}`,
        `YHT|${uuid(3)}|{"error":"État temporairement indisponible"}`,
        `YHT|${uuid(4)}|{no es json`,
      ],
      5,
    );
    const replies = state.demonis.heroTeam.replies;
    expect(replies.get(uuid(1))?.snapshot).toMatchObject({
      character: "123",
      master: 101,
      group: [101, 102],
      map: { id: 7438, x: 6, y: -24 },
      worldBusy: null,
    });
    expect(replies.get(uuid(1))?.status).toBeNull();
    expect(replies.get(uuid(2))).toMatchObject({
      status: "confirmed",
      grant: uuid(9),
      snapshot: null,
    });
    expect(replies.get(uuid(3))?.error).toBe(
      "État temporairement indisponible",
    );
    expect(replies.get(uuid(4))?.json).toBeNull();
    expect(replies.get(uuid(4))?.error).not.toBeNull();
  });
});
