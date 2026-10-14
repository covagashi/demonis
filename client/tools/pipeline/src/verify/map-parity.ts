/**
 * Test 9.7 (red) del sprint 10, T4: paridad del `mapData` de disco con el de red (`GD`).
 *
 * La comparación la hace el e2e `tools/bot/e2e/map-parity.e2e.ts` (usa el bot del sprint 04 y
 * `decryptMapData` del sprint 11; el pipeline no puede importar paquetes del proyecto). Este módulo
 * solo comprueba que la muestra de 20 mapas es coherente con las salidas y decide si el e2e se puede
 * ejecutar: sin Demonis en `127.0.0.1:1135` (login) y `127.0.0.1:15555` (game) devuelve `PENDIENTE`
 * con el comando exacto, y no falla.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";

import { PIPELINE_DIR, type PipelinePaths, ROOT } from "../config";

export interface MapsSample {
  schema: 1;
  note?: string;
  maps: { id: number; group: string; disk: string[] }[];
}

export const MAPS_SAMPLE_PATH = path.join(
  PIPELINE_DIR,
  "verify",
  "maps-sample.json",
);

export function loadMapsSample(file = MAPS_SAMPLE_PATH): MapsSample {
  return JSON.parse(fs.readFileSync(file, "utf8")) as MapsSample;
}

/** Comprueba que la muestra tiene 20 mapas distintos, todos con JSON en `assets-out/maps/`. */
export function validateMapsSample(
  paths: PipelinePaths,
  sample: MapsSample = loadMapsSample(),
): string[] {
  const problems: string[] = [];
  const ids = sample.maps.map((m) => m.id);
  if (sample.maps.length !== 20) {
    problems.push(`la muestra tiene ${sample.maps.length} mapas, no 20`);
  }
  if (new Set(ids).size !== ids.length) problems.push("hay ids repetidos");
  for (const must of [10000, 7411, 21000]) {
    if (!ids.includes(must)) problems.push(`falta el mapa fijo ${must}`);
  }
  for (const m of sample.maps) {
    if (m.id > 32767) {
      problems.push(`${m.id}: TP solo acepta ids de tipo short (<= 32767)`);
    }
    if (m.disk.length === 0) problems.push(`${m.id}: sin ficheros de disco`);
    for (const f of m.disk) {
      if (!fs.existsSync(path.join(paths.out, "maps", `${f}.json`))) {
        problems.push(`${m.id}: falta maps/${f}.json`);
      }
    }
  }
  const hasX = sample.maps.some((m) => m.disk.some((f) => f.endsWith("X")));
  const hasPlain = sample.maps.some((m) =>
    m.disk.some((f) => !f.endsWith("X")),
  );
  if (!hasX || !hasPlain)
    problems.push("la muestra debe cubrir mapas con y sin X");
  if (!sample.maps.some((m) => m.group === "frigost")) {
    problems.push("la muestra debe cubrir mapas de Frigost");
  }
  return problems;
}

export interface Probe {
  login: boolean;
  game: boolean;
}

function canConnect(
  host: string,
  port: number,
  timeoutMs: number,
): Promise<boolean> {
  return new Promise((resolve) => {
    const s = net.connect({ host, port });
    let done = false;
    const finish = (ok: boolean): void => {
      if (done) return;
      done = true;
      clearTimeout(t);
      s.destroy();
      resolve(ok);
    };
    const t = setTimeout(() => finish(false), timeoutMs);
    s.once("connect", () => finish(true));
    s.once("error", () => finish(false));
  });
}

/** ¿Responde Demonis? (conexión TCP sin enviar nada, como `globalSetup` del e2e). */
export async function probeServer(timeoutMs = 2000): Promise<Probe> {
  return {
    login: await canConnect("127.0.0.1", 1135, timeoutMs),
    game: await canConnect("127.0.0.1", 15555, timeoutMs),
  };
}

export const MAP_PARITY_COMMAND =
  "cd ../Demonis && docker compose -p demonis up -d && cd ../demonis-cliente && pnpm bot setup && pnpm test:e2e -- map-parity";

export interface MapParityResult {
  status: "OK" | "FALLO" | "PENDIENTE";
  reason: string;
  /** comando exacto para ejecutarla cuando haya servidor */
  command: string;
  problems: string[];
}

/** Ejecuta `pnpm test:e2e -- map-parity` (solo si hay servidor) y devuelve su veredicto. */
function runE2e(): Promise<{ code: number; output: string }> {
  return new Promise((resolve) => {
    const p = spawn("pnpm", ["test:e2e", "--", "map-parity"], {
      cwd: ROOT,
      shell: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    p.stdout.on("data", (d) => {
      out += String(d);
    });
    p.stderr.on("data", (d) => {
      out += String(d);
    });
    p.on("close", (code) => resolve({ code: code ?? 1, output: out }));
  });
}

/**
 * `PENDIENTE` (no falla) si la muestra está bien pero no hay servidor; `FALLO` si la muestra es
 * incoherente o el e2e falla; `OK` si el e2e pasa. `run: false` solo comprueba la muestra y el servidor.
 */
export async function runMapParity(
  paths: PipelinePaths,
  opts: { run?: boolean } = {},
): Promise<MapParityResult> {
  const problems = validateMapsSample(paths);
  if (problems.length > 0) {
    return {
      status: "FALLO",
      reason: "la muestra de mapas no es coherente con las salidas",
      command: MAP_PARITY_COMMAND,
      problems,
    };
  }
  const probe = await probeServer();
  if (!probe.login || !probe.game) {
    const down = [
      ...(probe.login ? [] : ["login 127.0.0.1:1135"]),
      ...(probe.game ? [] : ["game 127.0.0.1:15555"]),
    ].join(", ");
    return {
      status: "PENDIENTE",
      reason: `Demonis no responde (${down}); el e2e necesita el servidor y el bot del sprint 04 (PARCIAL)`,
      command: MAP_PARITY_COMMAND,
      problems: [],
    };
  }
  if (opts.run === false) {
    return {
      status: "PENDIENTE",
      reason: "servidor disponible; el e2e no se ha lanzado (--no-e2e)",
      command: MAP_PARITY_COMMAND,
      problems: [],
    };
  }
  const r = await runE2e();
  return {
    status: r.code === 0 ? "OK" : "FALLO",
    reason:
      r.code === 0
        ? "GD mapData equals decrypted disk mapData for 20 maps"
        : r.output.split("\n").slice(-12).join("\n"),
    command: MAP_PARITY_COMMAND,
    problems: [],
  };
}
