import { describe, expect, it } from "vitest";

import { DEFAULT_PARSE_CONTEXT, type ParseContext } from "../../src/context";
import { parseServer, type ServerPacket } from "../../src/registry";

/**
 * Parsers `GM` y `eD` (sprint 13, T2). Las líneas marcadas SINTÉTICO se construyen con los
 * formatos verificados en el Java de Demonis (no hay goldens: sprint 01 PARCIAL; el golden
 * `actor/enter.jsonl` lo graba T7).
 */

const FIGHT: ParseContext = { fighting: true };

const parse = (
  line: string,
  ctx: ParseContext = DEFAULT_PARSE_CONTEXT,
): ServerPacket => parseServer(line, ctx);

/** Entrada sin el `+`/`~` inicial (campo `raw`). */
const rawOf = (line: string): string => line.slice(4);

const gfx100 = (gfxId: number) => ({
  main: { gfxId, scaleX: 100, scaleY: 100 },
  followers: [],
  shape: "none",
  noFlip: false,
  allowGhost: true,
});

const NO_COLORS = [null, null, null];
const NO_ACC = [null, null, null, null, null];

/** Devuelve el actor de la primera entrada `add`/`alter` de un `actor.list`. */
function firstActor(packet: ServerPacket) {
  if (packet.kind !== "actor.list") {
    throw new Error(`se esperaba actor.list, llegó ${packet.kind}`);
  }
  const entry = packet.entries[0];
  if (entry === undefined || entry.op === "remove") {
    throw new Error("se esperaba una entrada de alta");
  }
  return entry.actor;
}

// SINTÉTICO (formato de client/Player.java:2618-2688), campos 0..21.
const BASE_PLAYER = [
  "250",
  "1",
  "0",
  "12345",
  "Dcuno",
  "8",
  "80^100",
  "0",
  "0,0,0,12346",
  "ff8800",
  "-1",
  "3a2b1c",
  "1f4,8a1,,,",
  "0",
  "",
  "",
  "",
  "",
  "0",
  "",
  "0",
  "",
];

function playerLine(over: Record<number, string> = {}): string {
  const fields = BASE_PLAYER.map((f, i) => over[i] ?? f);
  return `GM|+${fields.join(";")}`;
}

const PLAYER = {
  type: "player",
  cell: 250,
  dir: 1,
  id: 12345,
  raw: rawOf(playerLine()),
  name: "Dcuno",
  classId: 8,
  titleId: null,
  titleParam: null,
  gfx: gfx100(80),
  sex: 0,
  alignment: {
    index: 0,
    value: 0,
    grade: 0,
    levelPlusId: 12346,
    fallen: false,
  },
  colors: [0xff8800, null, 0x3a2b1c],
  accessories: [
    { templateId: 500, type: null, frame: null },
    { templateId: 2209, type: null, frame: null },
    null,
    null,
    null,
  ],
  aura: 0,
  emote: "",
  emoteTimer: "",
  guild: null,
  speed: 0,
  mount: null,
  dead: false,
};

const NPC_LINE = "GM|+230;3;0;-1;192;-4;61^100;1;-1;-1;-1;5fa,2bf,309,0,0;-1;0";

describe("actor packets", () => {
  it("parses GM player out of fight", () => {
    expect(parse(playerLine())).toEqual({
      kind: "actor.list",
      entries: [{ op: "add", actor: PLAYER }],
    });
  });

  it("parses GM dead player speed prefix", () => {
    // Muerto: el servidor antepone "-1" a la velocidad 0 (client/Player.java:2680-2684).
    const dead = firstActor(parse(playerLine({ 18: "-10", 20: "1" })));
    expect(dead).toMatchObject({ type: "player", speed: 0, dead: true });
    // Fantasma: velocidad -40 sin prefijo y campo 20 a 0.
    const ghost = firstActor(parse(playerLine({ 18: "-40", 20: "0" })));
    expect(ghost).toMatchObject({ type: "player", speed: -40, dead: false });
    // Prefijo "-1" sin nada detrás vale 0.
    const bare = firstActor(parse(playerLine({ 18: "-1", 20: "1" })));
    expect(bare).toMatchObject({ speed: 0, dead: true });
    // Sin la marca de muerte no se quita nada.
    const plain = firstActor(parse(playerLine({ 18: "-10", 20: "0" })));
    expect(plain).toMatchObject({ speed: -10, dead: false });
  });

  it("parses GM title and circle followers", () => {
    const actor = firstActor(
      parse(playerLine({ 5: "8,12", 6: "80^100,7029^100" })),
    );
    expect(actor).toMatchObject({
      type: "player",
      classId: 8,
      titleId: 12,
      titleParam: null,
      gfx: {
        main: { gfxId: 80, scaleX: 100, scaleY: 100 },
        followers: [{ gfxId: 7029, scaleX: 100, scaleY: 100 }],
        shape: "circle",
        noFlip: false,
        allowGhost: true,
      },
    });
    const withParam = firstActor(parse(playerLine({ 5: "8,12*3" })));
    expect(withParam).toMatchObject({ titleId: 12, titleParam: "3" });
  });

  it("parses GM line followers and gfx flags", () => {
    const actor = firstActor(
      parse(playerLine({ 6: "*80^100:7029^100:7030^90*" })),
    );
    expect(actor).toMatchObject({
      type: "player",
      gfx: {
        main: { gfxId: 80, scaleX: 100, scaleY: 100 },
        followers: [
          { gfxId: 7029, scaleX: 100, scaleY: 100 },
          { gfxId: 7030, scaleX: 90, scaleY: 90 },
        ],
        shape: "line",
        noFlip: true,
        allowGhost: false,
      },
    });
  });

  it("parses GM chameleon mount", () => {
    const cham = firstActor(parse(playerLine({ 19: "12,ff0000,,00ff00" })));
    expect(cham).toMatchObject({
      mount: { modelId: 12, customColors: [0xff0000, null, 0x00ff00] },
    });
    const plain = firstActor(parse(playerLine({ 19: "12" })));
    expect(plain).toMatchObject({
      mount: { modelId: 12, customColors: null },
    });
  });

  it("parses GM obvijevan accessory", () => {
    const actor = firstActor(parse(playerLine({ 12: ",2ad~16~3,,," })));
    expect(actor).toMatchObject({
      accessories: [
        null,
        { templateId: 685, type: 16, frame: 2 },
        null,
        null,
        null,
      ],
    });
    // look 0 no da un frame negativo.
    const zero = firstActor(parse(playerLine({ 12: ",,2ad~17~0,," })));
    expect(zero).toMatchObject({
      accessories: [
        null,
        null,
        { templateId: 685, type: 17, frame: 0 },
        null,
        null,
      ],
    });
  });

  it("parses GM guild and emblem", () => {
    const actor = firstActor(
      parse(playerLine({ 16: "Los Tofus", 17: "1,a,2,b" })),
    );
    expect(actor).toMatchObject({
      guild: {
        name: "Los Tofus",
        emblem: {
          background: 1,
          backgroundColor: 10,
          symbol: 2,
          symbolColor: 11,
        },
      },
    });
    const bad = firstActor(parse(playerLine({ 16: "Los Tofus", 17: "x" })));
    expect(bad).toMatchObject({ guild: { name: "Los Tofus", emblem: null } });
  });

  it("parses GM npc with accessories", () => {
    expect(parse(NPC_LINE)).toEqual({
      kind: "actor.list",
      entries: [
        {
          op: "add",
          actor: {
            type: "npc",
            cell: 230,
            dir: 3,
            id: -1,
            raw: rawOf(NPC_LINE),
            templateId: 192,
            gfx: gfx100(61),
            sex: 1,
            colors: NO_COLORS,
            accessories: [
              { templateId: 1530, type: null, frame: null },
              { templateId: 703, type: null, frame: null },
              { templateId: 777, type: null, frame: null },
              null,
              null,
            ],
            extraClip: -1,
            customArtwork: 0,
          },
        },
      ],
    });
  });

  it("parses GM npc xy scale", () => {
    const line = "GM|+230;3;0;-1;192;-4;9013^90x110;1;-1;-1;-1;0,0,0,0,0;4;";
    expect(firstActor(parse(line))).toMatchObject({
      type: "npc",
      gfx: { main: { gfxId: 9013, scaleX: 90, scaleY: 110 } },
      extraClip: 4,
      customArtwork: null,
    });
  });

  it("parses GM monster group members", () => {
    const line =
      "GM|+254;3;0;-3;171,200;-3;1108^100,1108^120;5,8;ffebcd,-1,ffebcd;0,0,0,0;ff8c00,-1,ff8c00;0,0,0,0";
    expect(parse(line)).toEqual({
      kind: "actor.list",
      entries: [
        {
          op: "add",
          actor: {
            type: "monsterGroup",
            cell: 254,
            dir: 3,
            id: -3,
            raw: rawOf(line),
            bonus: 0,
            noFlip: false,
            members: [
              {
                templateId: 171,
                gfx: { gfxId: 1108, scaleX: 100, scaleY: 100 },
                level: 5,
                colors: [0xffebcd, null, 0xffebcd],
                accessories: NO_ACC,
              },
              {
                templateId: 200,
                gfx: { gfxId: 1108, scaleX: 120, scaleY: 120 },
                level: 8,
                colors: [0xff8c00, null, 0xff8c00],
                accessories: NO_ACC,
              },
            ],
          },
        },
      ],
    });
    // Estrellas y `*` final del gfx.
    const star = firstActor(
      parse("GM|+254;3;40;-3;171;-3;1108^100*;5;ffebcd,-1,ffebcd;0,0,0,0"),
    );
    expect(star).toMatchObject({
      type: "monsterGroup",
      bonus: 40,
      noFlip: true,
    });
    // Colores y accesorios ausentes: todo `null`.
    const bare = firstActor(parse("GM|+254;3;0;-3;171;-3;1108^100;5"));
    expect(bare).toMatchObject({
      members: [{ templateId: 171, colors: NO_COLORS, accessories: NO_ACC }],
    });
    // Falta el gfx o el nivel de algún miembro: malformed.
    expect(parse("GM|+254;3;0;-3;171,200;-3;1108^100;5,8;;")).toMatchObject({
      kind: "malformed",
      prefix: "GM",
    });
    expect(
      parse("GM|+254;3;0;-3;171,200;-3;1108^100,1108^100;5;;"),
    ).toMatchObject({ kind: "malformed", prefix: "GM" });
  });

  it("parses GM merchant collector parkMount prism", () => {
    // SINTÉTICO.
    const mLine = "GM|~300;3;0;77;Vendedor;-5;80^100;ff0000;-1;-1;,,,,;;;0";
    expect(parse(mLine)).toMatchObject({ entries: [{ op: "alter" }] });
    expect(firstActor(parse(mLine))).toMatchObject({
      type: "merchant",
      cell: 300,
      id: 77,
      name: "Vendedor",
      gfx: gfx100(80),
      colors: [0xff0000, null, null],
      accessories: NO_ACC,
      guild: null,
      offlineType: 0,
    });

    const collector = firstActor(
      parse("GM|+310;1;0;-5;1,1;-6;6000^100;12;Los Tofus;1,a,2,b"),
    );
    expect(collector).toMatchObject({
      type: "collector",
      id: -5,
      nameIds: [1, 1],
      gfx: gfx100(6000),
      guildLevel: 12,
      guild: {
        name: "Los Tofus",
        emblem: {
          background: 1,
          backgroundColor: 10,
          symbol: 2,
          symbolColor: 11,
        },
      },
    });
    // Los ids de nombre van en base 36 (Collector.java:98).
    const base36 = firstActor(
      parse("GM|+310;1;0;-5;z,10;-6;6000^100;12;Los Tofus;1,a,2,b"),
    );
    expect(base36).toMatchObject({ nameIds: [35, 36] });

    const park = firstActor(
      parse("GM|+320;1;0;-7;;-9;7002^100;Sans Maitre;5;1"),
    );
    expect(park).toMatchObject({
      type: "parkMount",
      id: -7,
      name: "",
      gfx: gfx100(7002),
      ownerName: "Sans Maitre",
      level: 5,
      modelId: 1,
    });

    const prism = firstActor(parse("GM|+330;1;0;-8;1111;-10;8101^100;3;2;1"));
    expect(prism).toMatchObject({
      type: "prism",
      id: -8,
      name: "1111",
      gfx: gfx100(8101),
      level: 3,
      grade: 2,
      alignment: 1,
    });

    // Mutantes: solo lo común.
    const mutant = firstActor(parse("GM|+340;1;0;-9;Mut;-7;50^100;1"));
    expect(mutant).toMatchObject({
      type: "mutant",
      variant: -7,
      name: "Mut",
      gfx: gfx100(50),
    });
  });

  it("parses GM fighter player team at 24", () => {
    // SINTÉTICO (fight/Fighter.java:1705-1752): 27 campos.
    const line =
      "GM|+200;1;0;12345;Dcuno;8;80^100;0;12;0,0,0,12357;ff8800;-1;3a2b1c;1f4,,,,;150;6;3;0;5;-5;10;0;2;3;0;;";
    expect(parse(line, FIGHT)).toEqual({
      kind: "actor.list",
      entries: [
        {
          op: "add",
          actor: {
            type: "fighterPlayer",
            cell: 200,
            dir: 1,
            id: 12345,
            raw: rawOf(line),
            name: "Dcuno",
            classId: 8,
            gfx: gfx100(80),
            sex: 0,
            level: 12,
            alignment: {
              index: 0,
              value: 0,
              grade: 0,
              levelPlusId: 12357,
              fallen: false,
            },
            colors: [0xff8800, null, 0x3a2b1c],
            accessories: [
              { templateId: 500, type: null, frame: null },
              null,
              null,
              null,
              null,
            ],
            lp: 150,
            ap: 6,
            mp: 3,
            resistances: [0, 5, -5, 10, 0, 2, 3],
            team: 0,
            mount: null,
            lpMax: null,
          },
        },
      ],
    });
    // Con montura en el campo 25.
    const mounted = line.replace(/;;$/, ";12,ff0000,,00ff00;");
    expect(firstActor(parse(mounted, FIGHT))).toMatchObject({
      type: "fighterPlayer",
      team: 0,
      mount: { modelId: 12, customColors: [0xff0000, null, 0x00ff00] },
    });
  });

  it("parses GM fighter monster team at 22", () => {
    const line =
      "GM|+150;1;0;-1;31;-2;1563^100;2;-1;-1;-1;0,0,0,0;30;4;3;5;5;5;5;5;3;3;1";
    expect(parse(line, FIGHT)).toEqual({
      kind: "actor.list",
      entries: [
        {
          op: "add",
          actor: {
            type: "fighterMonster",
            cell: 150,
            dir: 1,
            id: -1,
            raw: rawOf(line),
            templateId: 31,
            gfx: gfx100(1563),
            grade: 2,
            colors: NO_COLORS,
            accessories: NO_ACC,
            lp: 30,
            ap: 4,
            mp: 3,
            resistances: [5, 5, 5, 5, 5, 3, 3],
            team: 1,
            lpMax: null,
          },
        },
      ],
    });
    // Forma corta (18 campos o menos): equipo en el campo 15 y sin resistencias.
    const short = firstActor(
      parse("GM|+150;1;0;-1;31;-2;1563^100;2;-1;-1;-1;0,0,0,0;30;4;3;1", FIGHT),
    );
    expect(short).toMatchObject({
      type: "fighterMonster",
      team: 1,
      resistances: [],
      lpMax: null,
    });
  });

  it("parses GM fighter monster with the Roublard bomb marker after the team", () => {
    // SINTÉTICO: `feature/modernclass/combat/RoublardBombManager.java:126-127` añade
    // `;DM1857=PASSIVE_BOMB` al GM de la bomba (`fight/Fighter.java:1761-1778`, tipo 2).
    const line =
      "GM|+55;1;0;-2;21001;-2;31562^100;1;-1;-1;-1;0,0,0,0;30;0;0;0;0;0;0;0;0;0;0;DM1857=PASSIVE_BOMB";
    expect(firstActor(parse(line, FIGHT))).toMatchObject({
      type: "fighterMonster",
      id: -2,
      templateId: 21001,
      gfx: gfx100(31562),
      lp: 30,
      team: 0,
      lpMax: null,
    });
  });

  it("parses GM fighter collector", () => {
    const line = "GM|+160;1;0;-5;1,1;-6;6000^100;12;1;2;4;6;6;6;6;6;6;6;1";
    expect(parse(line, FIGHT)).toEqual({
      kind: "actor.list",
      entries: [
        {
          op: "add",
          actor: {
            type: "fighterCollector",
            cell: 160,
            dir: 1,
            id: -5,
            raw: rawOf(line),
            nameIds: [1, 1],
            gfx: gfx100(6000),
            level: 12,
            lp: 1,
            ap: 2,
            mp: 4,
            resistances: [6, 6, 6, 6, 6, 6, 6],
            team: 1,
          },
        },
      ],
    });
    // Los tipos que no luchan no cambian de formato en pelea.
    expect(firstActor(parse(NPC_LINE, FIGHT))).toMatchObject({ type: "npc" });
  });

  it("parses GM envelope entries", () => {
    const npc = rawOf(NPC_LINE);
    const alter = `~${npc.replace(";-1;192;", ";-2;192;")}`;
    const packet = parse(`GM|+${npc}|${alter}|-12`);
    expect(packet).toMatchObject({
      kind: "actor.list",
      entries: [
        { op: "add", actor: { type: "npc", id: -1 } },
        { op: "alter", actor: { type: "npc", id: -2 } },
        { op: "remove", id: 12 },
      ],
    });
    if (packet.kind === "actor.list") expect(packet.entries).toHaveLength(3);

    expect(parse("GM|-12")).toEqual({
      kind: "actor.list",
      entries: [{ op: "remove", id: 12 }],
    });
    // Los ids negativos (recaudadores) se borran con `GM|--5`.
    expect(parse("GM|--5")).toEqual({
      kind: "actor.list",
      entries: [{ op: "remove", id: -5 }],
    });
    for (const line of ["GM|", "GM", "GM||", "GM|*x"]) {
      expect(parse(line)).toEqual({ kind: "actor.list", entries: [] });
    }
    expect(parse("GM|+1;2;3")).toMatchObject({
      kind: "malformed",
      prefix: "GM",
    });
    expect(parse("GM|-x")).toMatchObject({ kind: "malformed", prefix: "GM" });
    // Una entrada mala invalida el paquete entero.
    expect(parse(`GM|+${npc}|+1;2;3`)).toMatchObject({ kind: "malformed" });
  });

  it("parses GM mandatory fields and bad numbers as malformed", () => {
    expect(parse(playerLine({ 0: "" }))).toMatchObject({ kind: "malformed" });
    expect(parse(playerLine({ 1: "x" }))).toMatchObject({ kind: "malformed" });
    expect(parse(playerLine({ 3: "" }))).toMatchObject({ kind: "malformed" });
    expect(parse(playerLine({ 5: "" }))).toMatchObject({ kind: "malformed" });
    expect(parse(playerLine({ 6: "" }))).toMatchObject({ kind: "malformed" });
    expect(parse(playerLine({ 12: "zz,,,," }))).toMatchObject({
      kind: "malformed",
    });
    // Los números opcionales vacíos valen 0; la celda -1 se conserva.
    const local = firstActor(parse(playerLine({ 0: "-1", 7: "", 13: "" })));
    expect(local).toMatchObject({ cell: -1, sex: 0, aura: 0 });
    // Campos que faltan al final: vacíos, no error.
    const shortLine = "GM|+250;1;0;12345;Dcuno;8;80^100";
    expect(firstActor(parse(shortLine))).toMatchObject({
      type: "player",
      sex: 0,
      speed: 0,
      dead: false,
      mount: null,
      guild: null,
      accessories: NO_ACC,
    });
    // Los luchadores exigen PV, PA, PM y equipo.
    expect(
      parse("GM|+150;1;0;-1;31;-2;1563^100;2;-1;-1;-1;0,0,0,0;30;4", FIGHT),
    ).toMatchObject({ kind: "malformed" });
  });

  it("parses eD", () => {
    expect(parse("eD123|5")).toEqual({
      kind: "actor.direction",
      id: 123,
      dir: 5,
    });
    expect(parse("eD-2|3")).toEqual({
      kind: "actor.direction",
      id: -2,
      dir: 3,
    });
    expect(parse("eD123")).toMatchObject({ kind: "malformed", prefix: "eD" });
    expect(parse("eDx|3")).toMatchObject({ kind: "malformed" });
  });
});
