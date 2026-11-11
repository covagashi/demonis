/**
 * Pruebas reales del sprint 53 (T5, regla 9 de `client/AGENTS.md`): cada captura de `fixtures/golden/`
 * la grabó `tools/bot/scripts/record-sprint53-gold.ts` contra el Docker de `server/`. Aquí se comprueba
 * que cada captura lleva los prefijos que cubre (entrantes y salientes), que las entrantes se
 * interpretan con el `kind` esperado y que lo que el cliente manda con sus emisores es lo grabado.
 */

import {
  DEFAULT_PARSE_CONTEXT,
  type FixtureRecord,
  out,
  parseRecord,
  parseServer,
} from "@dc/protocol";
import { describe, expect, it } from "vitest";

import { reduce } from "../../src/reduce";
import { feed, worldState } from "../helpers";

const raw = import.meta.glob("../../../../fixtures/golden/**/*.jsonl", {
  query: "?raw",
  import: "default",
  eager: true,
});

function capture(name: string): FixtureRecord[] {
  const entry = Object.entries(raw).find(([path]) =>
    path.endsWith(`/golden/${name}`),
  );
  expect(entry, `falta golden/${name}`).toBeDefined();
  return String((entry as [string, unknown])[1])
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => parseRecord(l));
}

const lines = (records: FixtureRecord[], dir: "in" | "out"): string[] =>
  records.filter((r) => r.dir === dir).map((r) => r.line);

interface Case {
  file: string;
  /** Prefijos de líneas entrantes que la captura debe llevar. */
  ins: string[];
  /** Prefijos de líneas salientes que la captura debe llevar. */
  outs: string[];
}

const CASES: Case[] = [
  {
    file: "account/charpick.jsonl",
    ins: ["HSSW", "Ag1", "AG"],
    outs: ["HS", "ALf", "rpong", "AG289|", "AR"],
  },
  {
    file: "fight/duel-options.jsonl",
    ins: ["Go", "GR1", "fL", "fD", "GDZ-", "GDC"],
    outs: [
      "GA902",
      "GA901",
      "fN",
      "fP",
      "fH",
      "fS",
      "fL",
      "fD",
      "Gm",
      "GR1",
      "GR0",
      "GA303",
    ],
  },
  {
    file: "char/progress.jsonl",
    ins: ["AN31", "OAEL", "OdE", "SB"],
    outs: ["Apk", "Apc", "SD141", "Odx"],
  },
  { file: "item/class-set.jsonl", ins: ["SB28"], outs: ["OM"] },
  {
    file: "friends/marriage.jsonl",
    ins: ["FS", "Im048"],
    outs: ["GA618", "GA619", "FJS", "FJC+", "FJC-"],
  },
  {
    file: "exchange/merchant-mode.jsonl",
    ins: ["Eq"],
    outs: ["Eq", "EQ"],
  },
  { file: "heroes/enable.jsonl", ins: [], outs: ["YHQE1"] },
  { file: "house/close-dialog.jsonl", ins: ["hCK"], outs: ["hV"] },
  { file: "mount/sell-park.jsonl", ins: ["Im194"], outs: ["Rs"] },
  { file: "basic/admin-console.jsonl", ins: ["BAT2"], outs: ["BA"] },
  { file: "guild/open-tab.jsonl", ins: ["gUT"], outs: ["DR"] },
  { file: "basic/free-soul.jsonl", ins: ["AR"], outs: ["GF"] },
  { file: "document/sign-open.jsonl", ins: ["dCK"], outs: ["GA001"] },
  { file: "mount/park-move.jsonl", ins: ["GDE"], outs: ["eU", "Rp"] },
  {
    file: "fight/cooldown-list.jsonl",
    ins: ["SLA", "AI", "SL"],
    outs: ["Gt", "GA300"],
  },
  {
    file: "guild/collector-place.jsonl",
    ins: ["gTS", "gTR"],
    outs: ["gH", "gF"],
  },
];

/** Línea entrante -> `kind` que el cliente le da. */
const KINDS: [string, string, string][] = [
  ["account/charpick.jsonl", "HSSW", "basic.switchTicket"],
  ["fight/duel-options.jsonl", "Go", "fight.option"],
  ["fight/duel-options.jsonl", "GR1", "fight.ready"],
  ["fight/duel-options.jsonl", "fL", "fight.list"],
  ["fight/duel-options.jsonl", "fD", "fight.details"],
  ["fight/duel-options.jsonl", "GDZ", "fight.zone"],
  ["fight/duel-options.jsonl", "GDC", "map.cellOverride"],
  ["char/progress.jsonl", "AN31", "stats.levelUp"],
  ["char/progress.jsonl", "OAEL", "item.addError"],
  ["char/progress.jsonl", "OdE", "item.deleteError"],
  ["item/class-set.jsonl", "SB", "spell.boost"],
  ["friends/marriage.jsonl", "FS", "friends.spouse"],
  ["exchange/merchant-mode.jsonl", "Eq", "exchange.merchantTax"],
  ["basic/admin-console.jsonl", "BAT2", "basic.console"],
  ["guild/open-tab.jsonl", "gUT", "guild.openTab"],
  ["document/sign-open.jsonl", "dCK", "document.open"],
  ["mount/park-move.jsonl", "GDE", "map.externalFrames"],
  ["fight/cooldown-list.jsonl", "SLA", "spell.launchedCooldown"],
];

describe("sprint 53 T5: pruebas reales de los prefijos sin captura", () => {
  for (const c of CASES) {
    it(`${c.file} lleva ${[...c.ins, ...c.outs].join(" ")}`, () => {
      const records = capture(c.file);
      for (const p of c.ins) {
        expect(
          lines(records, "in").some((l) => l.startsWith(p)),
          `in ${p}`,
        ).toBe(true);
      }
      for (const p of c.outs) {
        expect(
          lines(records, "out").some((l) => l.startsWith(p)),
          `out ${p}`,
        ).toBe(true);
      }
    });
  }

  for (const [file, prefix, kind] of KINDS) {
    it(`${file}: ${prefix} es ${kind}`, () => {
      const line = lines(capture(file), "in").find((l) => l.startsWith(prefix));
      expect(line).toBeDefined();
      const parsed = parseServer(line as string, {
        ...DEFAULT_PARSE_CONTEXT,
        fighting: file.startsWith("fight/"),
      });
      expect(parsed.kind).toBe(kind);
    });
  }

  it("los emisores del cliente dan las líneas grabadas", () => {
    const duel = lines(capture("fight/duel-options.jsonl"), "out");
    expect(duel).toContain(out.fight.toggleOption("lock"));
    expect(duel).toContain(out.fight.toggleOption("partyOnly"));
    expect(duel).toContain(out.fight.toggleOption("help"));
    expect(duel).toContain(out.fight.toggleOption("spectators"));
    expect(duel).toContain(out.fight.listFights());
    expect(duel).toContain(out.fight.ready(false));
    const progress = lines(capture("char/progress.jsonl"), "out");
    expect(progress).toContain(out.game.resetStats(true));
    expect(progress).toContain(out.game.resetStats(false));
    expect(progress).toContain(out.hud.downgradeSpell(141));
    expect(lines(capture("basic/free-soul.jsonl"), "out")).toContain(
      out.basic.freeSoul(),
    );
    expect(lines(capture("house/close-dialog.jsonl"), "out")).toContain(
      out.house.closeDialog(),
    );
    const collector = lines(capture("guild/collector-place.jsonl"), "out");
    expect(collector).toContain(out.guild.placeCollector());
    expect(collector).toContain(out.guild.removeCollector(-10000));
    expect(lines(capture("exchange/merchant-mode.jsonl"), "out")).toEqual(
      expect.arrayContaining([
        out.exchange.askMerchantMode(),
        out.exchange.confirmMerchantMode(),
      ]),
    );
    expect(lines(capture("friends/marriage.jsonl"), "out")).toEqual(
      expect.arrayContaining([
        out.friends.joinSpouse(),
        out.friends.followSpouse(true),
        out.friends.followSpouse(false),
      ]),
    );
  });

  it("AN31 sube el nivel del personaje en el reductor", () => {
    const s = feed(reduce, worldState(), ["AN31"]);
    expect(s.character?.level).toBe(31);
  });
});
