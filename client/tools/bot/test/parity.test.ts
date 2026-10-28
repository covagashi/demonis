/**
 * Inventario de protocolo y tabla de paridad (sprint 32, T1). Los catálogos de prueba son
 * pequeños y a mano; el último bloque lee los documentos reales.
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  buildCatalog,
  normalizeToken,
  prefixesOfCell,
  splitRow,
} from "../scripts/parity/catalog";
import {
  type CaptureLine,
  computeParity,
  type ParityInputs,
  runParity,
} from "../scripts/parity/protocol";

const P_DOC = `
## 4. Catálogo cliente

| Prefijo | Formato | Java | Respuesta |
|---|---|---|---|
| \`AB\` | \`AB<id>\\|<n>\` | \`boostStats\` :1961 | \`As\` |
| \`Gc+\` / \`Gc-\` | x | :10 | y |

## 5. Catálogo servidor

| Paquete | Formato | Fuente |
|---|---|---|
| \`ZS / ZC / al\` | alineación | \`SocketManager.java:281-297\` |
| \`am\` / \`aM\` | subáreas | \`SocketManager.java:2741-2803\` |

## 6. Dialecto
`;

const D_DOC = `
## 1. Mapa

| Prefijo | Sentido | Función | Handler (VERIFICADO) |
|---|---|---|---|
| \`YEQ\` / \`YEM\\|…\` | C→S / S→C | salidas | \`:463-466\` |

## 2. Héroes
`;

describe("catalog", () => {
  it("catalog splits slash separated prefixes", () => {
    const catalog = buildCatalog(P_DOC, D_DOC);
    const server = catalog.server.map((r) => r.prefix);
    // `ZS / ZC / al` dentro de un solo par de comillas: tres filas.
    expect(server).toEqual(
      expect.arrayContaining(["ZS", "ZC", "al", "am", "aM"]),
    );
    expect(prefixesOfCell("`ZS / ZC / al`")).toEqual(["ZS", "ZC", "al"]);
    expect(prefixesOfCell("`am` / `aM`")).toEqual(["am", "aM"]);
    // Signos finales y parámetros se quitan; `Gc+` / `Gc-` es una sola fila.
    expect(catalog.client.filter((r) => r.prefix === "Gc")).toHaveLength(1);
    expect(normalizeToken("AB<id>\\|<n>")).toBe("AB");
    // La barra escapada no parte la casilla.
    expect(splitRow("| `a\\|b` | c |")).toEqual(["`a\\|b`", "c"]);
  });

  it("catalog keeps source and direction", () => {
    const catalog = buildCatalog(P_DOC, D_DOC);
    expect(catalog.client.find((r) => r.prefix === "AB")?.java).toBe(
      "game/GameClient.java:1961",
    );
    expect(catalog.server.find((r) => r.prefix === "ZS")?.java).toBe(
      "common/SocketManager.java:281-297",
    );
    // D fija el sentido real de los prefijos agrupados.
    expect(catalog.client.map((r) => r.prefix)).toContain("YEQ");
    expect(catalog.server.map((r) => r.prefix)).toContain("YEM");
    expect(catalog.client.map((r) => r.prefix)).not.toContain("YEM");
  });

  it("real documents give a sorted catalog without odd prefixes", () => {
    const root = join(import.meta.dirname, "..", "..", "..");
    const catalog = buildCatalog(
      readFileSync(join(root, "docs/research/01-protocolo.md"), "utf8"),
      readFileSync(join(root, "docs/research/02-funciones-demonis.md"), "utf8"),
    );
    expect(catalog.skipped).toEqual([]);
    for (const list of [catalog.server, catalog.client]) {
      const prefixes = list.map((r) => r.prefix);
      expect(prefixes).toEqual([...prefixes].sort());
      expect(new Set(prefixes).size).toBe(prefixes.length);
    }
    expect(catalog.server.map((r) => r.prefix)).toEqual(
      expect.arrayContaining(["ZS", "ZC", "al", "GDM", "As", "YHT"]),
    );
    expect(catalog.client.map((r) => r.prefix)).toEqual(
      expect.arrayContaining(["GA001", "GA300", "AA", "YAC", "xE"]),
    );
  });
});

const row = (prefix: string, dir: "in" | "out" = "in") => ({
  prefix,
  dir,
  family: "info",
  java: "",
  note: "",
});

const cap = (
  dir: "in" | "out",
  line: string,
  kind: string | null,
  source: "golden" | "scenario" = "golden",
): CaptureLine => ({ dir, line, file: "x.jsonl", source, kind });

function inputs(over: Partial<ParityInputs> = {}): ParityInputs {
  return {
    server: [row("Aa"), row("Bb"), row("Cc")],
    client: [row("Xx", "out")],
    exclusions: [],
    entries: [
      { prefix: "Aa", kind: "info.a" },
      { prefix: "Bb", kind: "info.b" },
    ],
    emitters: [{ path: "game.xx", prefix: "Xx" }],
    captures: [cap("in", "Aa1", "info.a"), cap("out", "Xx1", null)],
    ...over,
  };
}

describe("parity", () => {
  it("parity exits 1 on unexcluded falta", () => {
    const result = computeParity(inputs());
    const states = Object.fromEntries(
      result.rows.map((r) => [`${r.dir}:${r.prefix}`, r.state]),
    );
    expect(states).toEqual({
      "in:Aa": "ok",
      "in:Bb": "sinGolden",
      "in:Cc": "falta",
      "out:Xx": "ok",
    });
    expect(result.exitCode).toBe(1);
  });

  it("parity exits 0 when falta is excluded with a reason", () => {
    const result = computeParity(
      inputs({
        exclusions: [
          { prefix: "Cc", dir: "in", reason: "no-op", signedBy: null },
        ],
      }),
    );
    expect(result.rows.find((r) => r.prefix === "Cc")?.state).toBe("excluido");
    expect(result.exitCode).toBe(0);
  });

  it("parity exits 1 when an exclusion has no reason", () => {
    const result = computeParity(
      inputs({
        exclusions: [{ prefix: "Cc", dir: "in", reason: " ", signedBy: null }],
      }),
    );
    expect(result.exitCode).toBe(1);
    expect(result.errors.join("\n")).toContain("sin motivo");
  });

  it("parity marks unknown lines as desconocido and strays as errors", () => {
    const result = computeParity(
      inputs({
        captures: [
          cap("in", "Aa1", "info.a"),
          cap("in", "Aa9", "unknown", "scenario"),
          cap("in", "Qq1", "unknown", "scenario"),
        ],
      }),
    );
    expect(result.rows.find((r) => r.prefix === "Aa")?.state).toBe(
      "desconocido",
    );
    expect(result.strayUnknown).toEqual([
      { prefix: "Qq1", dir: "in", count: 1 },
    ]);
    expect(result.exitCode).toBe(1);
  });

  it("parity assigns each golden line to the longest prefix", () => {
    const result = computeParity(
      inputs({
        server: [row("GA"), row("GAS")],
        client: [],
        entries: [
          { prefix: "GA", kind: "move.action" },
          { prefix: "GAS", kind: "fight.seqStart" },
        ],
        captures: [
          cap("in", "GAS1", "fight.seqStart"),
          cap("in", "GA0", "move.action"),
        ],
      }),
    );
    expect(result.rows.map((r) => [r.prefix, r.goldens])).toEqual([
      ["GA", 1],
      ["GAS", 1],
    ]);
  });

  it("parity table is deterministic", () => {
    const dirs = [0, 1].map(() => mkdtempSync(join(tmpdir(), "parity-")));
    try {
      const results = dirs.map((outDir) => runParity({ outDir }));
      for (const file of [
        "protocol.md",
        "server-packets.json",
        "client-packets.json",
      ]) {
        expect(readFileSync(join(dirs[0] as string, file), "utf8")).toBe(
          readFileSync(join(dirs[1] as string, file), "utf8"),
        );
      }
      expect(results[0]?.markdown).toBe(results[1]?.markdown);
      expect(results[0]?.markdown).toContain("## Resumen");
    } finally {
      for (const d of dirs) rmSync(d, { recursive: true, force: true });
    }
  });
});
