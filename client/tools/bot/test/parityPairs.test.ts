/** parity-pairs (sprint 33 T1): lectura y escritura de pairs.json sin perder entradas ni campos, y regeneración de pares. */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  type ComposeFn,
  EXTRA_SCREENS,
  main,
  type PairsFile,
  readPairs,
  updatePairs,
  writePairs,
} from "../scripts/parity/pairs";

const touch = (root: string, rel: string) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), "x");
};

function fixture(): { root: string; file: string; data: PairsFile } {
  const root = mkdtempSync(join(tmpdir(), "parity-pairs-"));
  const data: PairsFile = {
    schema: 1,
    note: "n",
    extraTop: { a: 1 },
    screens: [
      {
        id: "login",
        flashClasses: ["Login"],
        ours: ["ours/login.png"],
        flash: null,
        flashPending: "fixtures/visual/flash/panels/login.png",
        pair: null,
        custom: "keep",
      },
      {
        id: "hdv",
        flashClasses: ["Hdv"],
        ours: ["ours/hdv.png"],
        flash: "Demonis/docs/screenshots/hdv-moderne.png",
        flashPending: null,
        pair: "fixtures/visual/parity/hdv.jpg",
      },
      {
        id: "queue",
        flashClasses: ["WaitingQueue"],
        ours: [],
        flash: null,
        flashPending: "fixtures/visual/flash/panels/queue.png",
        pair: null,
      },
      {
        id: "dual-class",
        flashClasses: ["DualClass"],
        ours: ["ours/dual.png"],
        flash: "Demonis/docs/screenshots/classes-secondaires.png",
        flashPending: null,
        pair: "fixtures/visual/parity/dual-class.jpg",
      },
      {
        id: "guild",
        flashClasses: ["Guild"],
        ours: ["ours/guild.png"],
        flash: null,
        flashPending: "fixtures/visual/flash/panels/guild.png",
        pair: null,
      },
    ],
  };
  const file = join(root, "fixtures/visual/parity/pairs.json");
  mkdirSync(dirname(file), { recursive: true });
  writePairs(file, data);
  for (const p of [
    "ours/login.png",
    "ours/hdv.png",
    "ours/dual.png",
    "ours/guild.png",
    "fixtures/visual/flash/panels/login.png",
    "fixtures/visual/flash/panels/dual-class.png",
    "fixtures/visual/flash/panels/guild.png",
    "fixtures/visual/flash/panels/guild-invite.png",
    "fixtures/visual/flash/panels/conquest.png",
  ])
    touch(root, p);
  return { root, file, data };
}

const noop: ComposeFn = (_f, _o, out) => {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, "jpg");
};

describe("parity pairs", () => {
  it("parity pairs: reading and writing pairs.json loses no entry or field", () => {
    const { file, data } = fixture();
    const read = readPairs(file);
    expect(read).toEqual(data);
    writePairs(file, read);
    expect(readPairs(file)).toEqual(data);
    expect(readFileSync(file, "utf8").endsWith("}\n")).toBe(true);
  });

  it("parity pairs: every flash file exists and every pair is regenerated", () => {
    const { root, file } = fixture();
    const calls: string[] = [];
    const compose: ComposeFn = (f, o, out) => {
      calls.push(`${f.slice(root.length)}|${o.slice(root.length)}`);
      noop(f, o, out);
    };
    const data = readPairs(file);
    const r = updatePairs(root, data, compose);
    expect(r.generated.sort()).toEqual(
      ["dual-class", "guild", "guild-invite", "login"].sort(),
    );
    expect(r.missingOurs).toEqual(["conquest"]);
    expect(r.untouched.sort()).toEqual(["hdv", "queue"]);
    const by = Object.fromEntries(data.screens.map((s) => [s.id, s]));
    expect(by.login?.flash).toBe("fixtures/visual/flash/panels/login.png");
    expect(by.login?.flashPending).toBeNull();
    expect(by.login?.custom).toBe("keep");
    expect(by.login?.pair).toBe("fixtures/visual/parity/login.jpg");
    expect(by["dual-class"]?.flash).toBe(
      "fixtures/visual/flash/panels/dual-class.png",
    );
    // Las demás con referencia de Demonis/docs no se tocan.
    expect(by.hdv?.flash).toBe("Demonis/docs/screenshots/hdv-moderne.png");
    expect(by.queue?.flashPending).toBe(
      "fixtures/visual/flash/panels/queue.png",
    );
    // Extras que existen en panels/ y solo ellas.
    expect(by["guild-invite"]?.ours).toEqual(["ours/guild.png"]);
    expect(by["guild-rights"]).toBeUndefined();
    expect(by.conquest?.pair).toBeNull();
    expect(calls).toContain(
      "/fixtures/visual/flash/panels/login.png|/ours/login.png",
    );
  });

  it("parity pairs: uses the live capture when it exists and is idempotent", () => {
    const { root, file } = fixture();
    touch(root, "fixtures/visual/parity/live/login.png");
    const calls: string[] = [];
    const compose: ComposeFn = (f, o, out) => {
      calls.push(o.slice(root.length));
      noop(f, o, out);
    };
    const first = readPairs(file);
    updatePairs(root, first, compose);
    expect(calls).toContain("/fixtures/visual/parity/live/login.png");
    expect(first.screens.find((s) => s.id === "login")?.live).toBe(
      "fixtures/visual/parity/live/login.png",
    );
    const second = JSON.parse(JSON.stringify(first)) as PairsFile;
    updatePairs(root, second, noop);
    expect(second).toEqual(first);
    expect(second.screens.length).toBe(first.screens.length);
  });

  it("parity pairs: main returns 0 and leaves no pair when an own capture is missing", () => {
    const { root, file } = fixture();
    expect(main(root, noop)).toBe(0);
    expect(readPairs(file).screens.some((s) => s.id === "conquest")).toBe(true);
    expect(EXTRA_SCREENS.length).toBe(6);
  });
});
