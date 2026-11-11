import { describe, expect, it } from "vitest";

import { evaluateBlocks } from "../../src/avm1/eval";
import {
  censusTree,
  convertBestiaryIndex,
  convertDrops,
  convertMonster,
  parseXml,
} from "../../src/data/demonis-xml-convert";
import {
  fillMissing,
  parseVersions,
  resolveLangSwf,
} from "../../src/data/lang";
import {
  buildMapRecord,
  classifyMapData,
  mapOutName,
  parseMapStem,
} from "../../src/data/maps-worker";

describe("data: lang versions", () => {
  it("parseVersions reads &f= entries and validates them", () => {
    const e = parseVersions("&f=items,es,1156|ttg,es,32|\n", "es");
    expect(e).toEqual([
      { family: "items", lang: "es", version: 1156 },
      { family: "ttg", lang: "es", version: 32 },
    ]);
    expect(() => parseVersions("items,es,1", "es")).toThrow(/&f=/);
    // Pack 1.8.102: versions_es.txt apunta a ficheros en inglés; la entrada se acepta tal cual.
    expect(parseVersions("&f=items,en,1154|", "es")).toEqual([
      { family: "items", lang: "en", version: 1154 },
    ]);
    expect(() => parseVersions("&f=items,es,x|", "es")).toThrow(/inválida/);
    expect(() => parseVersions("&f=items,e s,1|", "es")).toThrow(/inválida/);
  });

  it("fillMissing: adds the keys only French has, recursively, and counts them", () => {
    // Decisión del usuario (21-oct-2026): el contenido que solo trae el lang francés de Demonis
    // entra en francés en el español; se traduce con Haiku en el sprint 32.
    const es = {
      S: { "1": { n: "Golpe" }, "2": { n: "Flecha" } },
      VERSION: 1147,
    };
    const fr = {
      S: {
        "1": { n: "Coup", d: "desc" },
        "2": { n: "Flèche" },
        "3": { n: "Nouveau" },
      },
      X: [1, 2],
    };
    const n = fillMissing(es, fr);
    expect(es).toEqual({
      S: {
        "1": { n: "Golpe", d: "desc" },
        "2": { n: "Flecha" },
        "3": { n: "Nouveau" },
      },
      VERSION: 1147,
      X: [1, 2],
    });
    expect(n).toBe(3);
    // Las listas y los valores que ya existen en español no se tocan.
    const a = { L: [1] };
    expect(fillMissing(a, { L: [1, 2, 3] })).toBe(0);
    expect(a).toEqual({ L: [1] });
  });

  it("resolveLangSwf: prefers the newest file of the wanted language", () => {
    const files = [
      "items_es_1154.swf",
      "items_es_1150.swf",
      "items_en_1154.swf",
      "ttg_en_32.swf",
    ];
    // Decisión del usuario (20-oct-2026): el `*_es_*` más alto que exista.
    expect(
      resolveLangSwf(
        { family: "items", lang: "en", version: 1154 },
        "es",
        files,
      ),
    ).toEqual({
      file: "items_es_1154.swf",
      version: 1154,
    });
    // Sin fichero en español, el que dice versions_<idioma>.txt.
    expect(
      resolveLangSwf({ family: "ttg", lang: "en", version: 32 }, "es", files),
    ).toEqual({
      file: "ttg_en_32.swf",
      version: 32,
    });
    // Entrada del propio idioma: exactamente la versión pedida.
    expect(
      resolveLangSwf(
        { family: "items", lang: "es", version: 1150 },
        "es",
        files,
      ),
    ).toEqual({
      file: "items_es_1150.swf",
      version: 1150,
    });
  });
});

describe("data: maps", () => {
  it("buildMapRecord: the 1.8.102 maps without optional fields default like the Flash", () => {
    // 22000_131026m87.swf: solo id, width, height, backgroundNum y mapData.
    const { record } = buildMapRecord(
      {
        id: 22000,
        width: 2,
        height: 2,
        backgroundNum: 0,
        mapData: "a".repeat(10 * 7),
      },
      "22000_131026m87",
    );
    expect([
      record.outdoor,
      record.ambianceId,
      record.musicId,
      record.capabilities,
    ]).toEqual([false, 0, 0, 0]);
    expect(() =>
      buildMapRecord(
        {
          id: 22000,
          width: 2,
          height: 2,
          backgroundNum: 0,
          mapData: "",
          bOutdoor: 1,
        },
        "22000_131026m87",
      ),
    ).toThrow(/bOutdoor/);
  });

  it("buildMapRecord: the 1.14.8 maps write the can* flags as 0 and 1", () => {
    // 10131_2109291738X.swf de la 1.14.8: canUseObject = 1.
    const base = {
      id: 10131,
      width: 2,
      height: 2,
      backgroundNum: 0,
      mapData: "a".repeat(10 * 7),
    };
    const on = buildMapRecord(
      { ...base, canUseObject: 1 },
      "10131_2109291738X",
    );
    const off = buildMapRecord(
      { ...base, canUseObject: 0 },
      "10131_2109291738X",
    );
    expect([on.record.canUseObject, off.record.canUseObject]).toEqual([
      true,
      false,
    ]);
    expect(() =>
      buildMapRecord({ ...base, canUseObject: 2 }, "10131_2109291738X"),
    ).toThrow(/canUseObject/);
  });

  it("parseMapStem keeps the opaque date and detects the final X", () => {
    expect(parseMapStem("10000_0706131721X")).toEqual({
      id: 10000,
      date: "0706131721",
      keyed: true,
    });
    expect(parseMapStem("14000_Serre du Royalmouth - Salle finale")).toEqual({
      id: 14000,
      date: "Serre du Royalmouth - Salle finale",
      keyed: false,
    });
    expect(() => parseMapStem("sinid")).toThrow(/inesperado/);
    expect(mapOutName("1_a/b\\cX")).toBe("1_a_b_cX");
  });

  it("classifyMapData tells encrypted from clear by alphabet and length", () => {
    // 3x2: 6 + 2 = 8 celdas
    expect(classifyMapData("ab".repeat(80), 3, 2)).toEqual({ encrypted: true });
    expect(classifyMapData("Hh_-".repeat(20), 3, 2)).toEqual({
      encrypted: false,
    });
    // longitud distinta pero coherente: se acepta con aviso
    const w = classifyMapData("ab".repeat(90), 3, 2);
    expect(w.encrypted).toBe(true);
    expect(w.warning).toMatch(/no encaja con 8 celdas/);
    // basura: ni hex ni alfabeto de celda, o longitud imposible
    expect(() => classifyMapData("!".repeat(80), 3, 2)).toThrow();
    expect(() => classifyMapData("abc", 3, 2)).toThrow();
    expect(() => classifyMapData("", 3, 2)).toThrow();
  });
});

describe("data: avm1 string literals", () => {
  it("push literals are utf-8 by default and latin1 on request", () => {
    const body = Buffer.concat([
      Buffer.from([0x96, 0, 0]),
      Buffer.from([0]),
      Buffer.from("N°", "utf8"),
      Buffer.from([0]),
    ]);
    body.writeUInt16LE(body.length - 3, 1);
    const code = Buffer.concat([
      body,
      Buffer.from([0x96, 0x03, 0x00, 0, 0x61, 0]), // "a"
      Buffer.from([0x1d, 0]),
    ]);
    // SetVariable saca valor ("a"), luego el nombre ("N°")
    const r = evaluateBlocks([code]);
    expect(r.globals["N°"]).toBe("a");
    const l = evaluateBlocks([code], "latin1");
    expect(l.globals["NÂ°"]).toBe("a");
  });
});

const MONSTER = `<?xml version="1.0" encoding="UTF-8"?><monster id="7" name="L&apos;Ogre" gfx="12" type="Boss" family="x" portrait=""><locations><location kind="area" name="Amakna"></location></locations><context enabled="true" multiplier="2" prospecting="false" pity="10"></context><grade index="1" level="20"><stat name="Vie" value="200" icon="pv"></stat><stat name="Init" value="" icon="ii"></stat><resistance name="Feu" value="-100" icon="rfp"></resistance><drop id="39" name="Pan" source="s" rate="0.5" pp="100" quantity="1-2"></drop><drop id="40" name="Pa" source="s" rate="" pp="0" quantity="1"></drop></grade><grade index="2" level=""></grade></monster>`;

describe("data: demonis xml", () => {
  it("converts a monster with typed attributes and empty numbers as null", () => {
    const m = convertMonster(parseXml(MONSTER, "7.xml"), "7.xml");
    expect(m.id).toBe(7);
    expect(m.name).toBe("L'Ogre");
    expect(m.portrait).toBe("");
    expect(m.locations).toEqual([{ kind: "area", name: "Amakna" }]);
    expect(m.context).toEqual({
      enabled: true,
      multiplier: 2,
      prospecting: false,
      pity: 10,
    });
    expect(m.grades[0]?.stats).toEqual([
      { name: "Vie", value: 200, icon: "pv" },
      { name: "Init", value: null, icon: "ii" },
    ]);
    expect(m.grades[0]?.resistances[0]?.value).toBe(-100);
    expect(m.grades[0]?.drops.map((d) => d.rate)).toEqual([0.5, null]);
    expect(m.grades[1]?.level).toBeNull();
  });

  it("a tag or attribute outside the census fails naming the file", () => {
    const extraTag = MONSTER.replace("</monster>", "<extra></extra></monster>");
    expect(() => convertMonster(parseXml(extraTag, "9.xml"), "9.xml")).toThrow(
      /9\.xml: etiqueta no censada \/monster\/extra/,
    );
    const extraAttr = MONSTER.replace('gfx="12"', 'gfx="12" nuevo="1"');
    expect(() =>
      convertMonster(parseXml(extraAttr, "10.xml"), "10.xml"),
    ).toThrow(/10\.xml: atributo no censado \/monster@nuevo/);
    const missing = MONSTER.replace(' gfx="12"', "");
    expect(() => convertMonster(parseXml(missing, "11.xml"), "11.xml")).toThrow(
      /11\.xml: falta el atributo \/monster@gfx/,
    );
    const badType = MONSTER.replace('multiplier="2"', 'multiplier="dos"');
    expect(() => convertMonster(parseXml(badType, "12.xml"), "12.xml")).toThrow(
      /12\.xml: \/monster\/context@multiplier: valor "dos" no es int/,
    );
  });

  it("index is sorted by id and its count is checked; drops are sorted", () => {
    const idx = `<?xml version="1.0"?><bestiary schema="1" generated="x" count="2"><monster id="9" name="B" min="1" max="2" type="t" family="f" areas="" zones=""></monster><monster id="3" name="A" min="1" max="2" type="t" family="f" areas="a" zones="z"></monster></bestiary>`;
    expect(
      convertBestiaryIndex(parseXml(idx, "i.xml"), "i.xml").map((e) => e.id),
    ).toEqual([3, 9]);
    expect(() =>
      convertBestiaryIndex(
        parseXml(idx.replace('count="2"', 'count="3"'), "i.xml"),
        "i.xml",
      ),
    ).toThrow(/count=3/);
    const drops = `<?xml version="1.0"?>\n<drops>\n  <item id="40" />\n  <item id="39" />\n</drops>`;
    expect(convertDrops(parseXml(drops, "d.xml"), "d.xml")).toEqual([39, 40]);
  });

  it("census counts tags and observed attribute types", () => {
    const c = censusTree(parseXml(MONSTER, "7.xml"));
    expect(c["/monster/grade/stat"]?.count).toBe(2);
    expect(c["/monster/grade/stat"]?.attributes.value).toEqual({
      int: 1,
      empty: 1,
    });
    expect(c["/monster/grade/drop"]?.attributes.rate).toEqual({
      number: 1,
      empty: 1,
    });
    expect(c["/monster/context"]?.attributes.enabled).toEqual({ bool: 1 });
  });
});
