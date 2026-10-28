import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { PipelinePaths } from "../../src/config";
import {
  buildUiInventory,
  listUiClasses,
  stageUiInventory,
  UI_CLASS_DIR,
} from "../../src/ui/inventory";
import {
  buildPanelsMap,
  listOurPanels,
  panelTotals,
  renderPanelsMd,
  stagePanelsMap,
} from "../../src/ui/panels-map";

let tmp: string;
let scripts: string;
let ourRoot: string;

function touch(file: string, text = ""): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

beforeAll(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ui-inv-"));
  scripts = path.join(tmp, "cache", "loader_as", "scripts");
  const ui = path.join(scripts, ...UI_CLASS_DIR.split("/"));
  for (const f of [
    "Inventory.as",
    "Mount.as",
    "MountStorage.as",
    "Debug.as",
    "BigStoreBuy.as",
    "inventory/ContainerBackground.as",
    "orphan/Thing.as",
  ]) {
    touch(path.join(ui, f), "class x {}");
  }
  ourRoot = path.join(tmp, "repo");
  touch(
    path.join(ourRoot, "packages/ui/src/panels/inventory/InventoryPanel.tsx"),
    "// sprint 21, T7\nexport {};\n",
  );
  touch(
    path.join(ourRoot, "packages/ui/src/panels/hdv/HdvWindow.tsx"),
    "export {};\n",
  );
  touch(
    path.join(ourRoot, "packages/ui/src/panels/mount/MountPanel.tsx"),
    "export {};\n",
  );
});

afterAll(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

const EXPORTS = [
  "UI_Inventory",
  "UI_Inventory_TripleFramerate",
  "UI_InventoryGridBackground",
  "UI_MountStorage",
  "UI_Mount",
  "UI_Misc",
];

function paths(): PipelinePaths {
  return {
    rc: path.join(tmp, "rc"),
    out: path.join(tmp, "out"),
    build: path.join(tmp, "out", "_build"),
    cache: path.join(tmp, "cache"),
    vendor: "",
    php: "",
    vendorLock: "",
  };
}

describe("ui-inventory", () => {
  it("ui-inventory: same output twice", () => {
    const run = () =>
      JSON.stringify(
        buildUiInventory(listUiClasses(scripts), [...EXPORTS].reverse()),
      );
    expect(run()).toBe(run());
    // el orden de los exports de entrada no cambia la salida
    expect(run()).toBe(
      JSON.stringify(buildUiInventory(listUiClasses(scripts), EXPORTS)),
    );
  });

  it("ui-inventory: attributes exports by exact name, then by longest prefix", () => {
    const inv = buildUiInventory(listUiClasses(scripts), EXPORTS);
    const ex = (c: string) => inv.classes.find((x) => x.class === c)?.exports;
    expect(ex("Inventory")).toEqual([
      "UI_Inventory",
      "UI_InventoryGridBackground",
      "UI_Inventory_TripleFramerate",
    ]);
    expect(ex("MountStorage")).toEqual(["UI_MountStorage"]);
    expect(ex("Mount")).toEqual(["UI_Mount"]);
    expect(inv.unmatchedExports).toEqual(["UI_Misc"]);
    expect(inv.classes.map((c) => c.class)).toContain(
      "inventory.ContainerBackground",
    );
  });

  it("ui-inventory: fails with a hint when the decompiled loader is missing", () => {
    expect(() => listUiClasses(path.join(tmp, "nada"))).toThrow(/vendor/);
  });
});

describe("panels-map", () => {
  const inv = () => buildUiInventory(listUiClasses(scripts), EXPORTS);

  it("panels-map has one row per Flash ui class", () => {
    const i = inv();
    const rows = buildPanelsMap(i, listOurPanels(ourRoot));
    expect(rows.map((r) => r.class)).toEqual(
      i.classes.map((c) => c.class).sort(),
    );
    const byClass = new Map(rows.map((r) => [r.class, r]));
    expect(byClass.get("Inventory")).toMatchObject({
      ours: "panels/inventory",
      status: "parcial",
      sprint: 21,
    });
    expect(byClass.get("BigStoreBuy")?.ours).toBe("panels/hdv");
    expect(byClass.get("Debug")).toMatchObject({ ours: null, status: "falta" });
    expect(byClass.get("inventory.ContainerBackground")).toMatchObject({
      ours: "panels/inventory",
      note: "subcomponente de Inventory",
    });
  });

  it("panels-map keeps manual edits when regenerated", () => {
    const first = buildPanelsMap(inv(), listOurPanels(ourRoot));
    const edited = first.map((r) =>
      r.class === "Inventory"
        ? { ...r, status: "hecho" as const, note: "revisado" }
        : r,
    );
    const again = buildPanelsMap(inv(), listOurPanels(ourRoot), edited);
    expect(again.find((r) => r.class === "Inventory")).toMatchObject({
      status: "hecho",
      note: "revisado",
    });
  });

  it("panels.md totals match map", async () => {
    const p = paths();
    fs.mkdirSync(p.build, { recursive: true });
    fs.mkdirSync(p.rc, { recursive: true });
    fs.writeFileSync(
      path.join(p.build, "ui-inventory.json"),
      JSON.stringify(buildUiInventory(listUiClasses(scripts), EXPORTS)),
    );
    const docs = path.join(tmp, "docs");
    const res = await stagePanelsMap(p, { root: ourRoot, docs });
    const map = JSON.parse(
      fs.readFileSync(path.join(docs, "panels-map.json"), "utf8"),
    );
    const md = fs.readFileSync(path.join(docs, "panels.md"), "utf8");
    const totals = panelTotals(map);
    expect(res.totals).toEqual(totals);
    for (const [status, n] of Object.entries(totals)) {
      expect(md).toContain(`| ${status} | ${n} |`);
    }
    expect(md).toContain(`| total | ${map.length} |`);
    expect(md).toBe(renderPanelsMd(map));
    // una segunda pasada deja el mismo fichero
    const before = fs.readFileSync(path.join(docs, "panels-map.json"), "utf8");
    await stagePanelsMap(p, { root: ourRoot, docs });
    expect(fs.readFileSync(path.join(docs, "panels-map.json"), "utf8")).toBe(
      before,
    );
  });
});

describe("ui-inventory stage", () => {
  it("fails clearly without loader.swf", async () => {
    await expect(stageUiInventory(paths())).rejects.toThrow(/RC no encontrado/);
  });
});
