/**
 * measure-processes (sprint 32, T6, paso 4; lo lanza el usuario): muestrea cada segundo la CPU y la
 * memoria de los procesos cuyo nombre o línea de órdenes casan con `--match` (por defecto
 * `/heroes|dofus|flash|pepper|demonis/i`, el Héroes Flash y su cliente), durante `--seconds` (por
 * defecto 300, cinco minutos) con las 8 cuentas ya conectadas. Escribe la tabla comparativa en
 * Markdown (media y pico de CPU, memoria media y pico, procesos vistos) por la salida estándar y el
 * detalle por segundo en `--out` (por defecto `measure-processes.json` en el directorio actual).
 * La tabla va a `docs/parity/performance.md`, sección «Referencia del Flash».
 *
 *   pnpm exec tsx tools/bot/scripts/measure-processes.ts --match "heroes" --seconds 300
 *
 * Multiplataforma: Linux (`/proc`), macOS (`ps`) y Windows (PowerShell `Get-Process`). La CPU es el
 * tanto por ciento de un núcleo (como `percentCPUUsage` de Electron en el antiguo `pnpm perf`); la memoria es
 * el conjunto de trabajo (RSS), que cuenta dos veces las páginas compartidas entre procesos.
 */

import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

export interface ProcSample {
  readonly pid: number;
  readonly name: string;
  /** Segundos de CPU acumulados del proceso. */
  readonly cpuSeconds: number;
  readonly rssKb: number;
}

export interface Tick {
  /** Segundo desde el inicio. */
  readonly second: number;
  readonly cpuPct: number;
  readonly memMb: number;
  readonly processes: number;
}

export interface Summary {
  readonly seconds: number;
  readonly cpuAvgPct: number;
  readonly cpuPeakPct: number;
  readonly memAvgMb: number;
  readonly memPeakMb: number;
  readonly processesPeak: number;
}

/** CPU del intervalo (tanto por ciento de un núcleo) a partir de dos muestras de la misma lista. */
export function intervalCpu(
  before: readonly ProcSample[],
  after: readonly ProcSample[],
  elapsedSeconds: number,
): number {
  const previous = new Map(before.map((p) => [p.pid, p.cpuSeconds]));
  let seconds = 0;
  for (const p of after) {
    const was = previous.get(p.pid);
    if (was !== undefined && p.cpuSeconds >= was) seconds += p.cpuSeconds - was;
  }
  return elapsedSeconds <= 0 ? 0 : (seconds / elapsedSeconds) * 100;
}

export function summarize(ticks: readonly Tick[]): Summary {
  const mean = (xs: readonly number[]): number =>
    xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length;
  const r1 = (n: number): number => Math.round(n * 10) / 10;
  return {
    seconds: ticks.length,
    cpuAvgPct: r1(mean(ticks.map((t) => t.cpuPct))),
    cpuPeakPct: r1(Math.max(0, ...ticks.map((t) => t.cpuPct))),
    memAvgMb: Math.round(mean(ticks.map((t) => t.memMb))),
    memPeakMb: Math.round(Math.max(0, ...ticks.map((t) => t.memMb))),
    processesPeak: Math.max(0, ...ticks.map((t) => t.processes)),
  };
}

export function markdownTable(label: string, s: Summary): string {
  return [
    "| Cliente | Segundos | CPU media | CPU pico | Memoria media | Memoria pico | Procesos (pico) |",
    "|---|---|---|---|---|---|---|",
    `| ${label} | ${s.seconds} | ${s.cpuAvgPct} % | ${s.cpuPeakPct} % | ${s.memAvgMb} MB | ${s.memPeakMb} MB | ${s.processesPeak} |`,
  ].join("\n");
}

// ---------------------------------------------------------------------------- muestreo

function linuxProcesses(): Array<ProcSample & { cmd: string }> {
  const ticksPerSecond = 100;
  const out: Array<ProcSample & { cmd: string }> = [];
  for (const entry of readdirSync("/proc")) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const stat = readFileSync(`/proc/${entry}/stat`, "utf8");
      // El nombre va entre paréntesis y puede llevar espacios: se corta por el último `)`.
      const close = stat.lastIndexOf(")");
      const name = stat.slice(stat.indexOf("(") + 1, close);
      const fields = stat.slice(close + 2).split(" ");
      const utime = Number(fields[11]);
      const stime = Number(fields[12]);
      const rssPages = Number(fields[21]);
      const cmd = readFileSync(`/proc/${entry}/cmdline`, "utf8").replaceAll(
        "\0",
        " ",
      );
      out.push({
        pid: Number(entry),
        name,
        cmd,
        cpuSeconds: (utime + stime) / ticksPerSecond,
        rssKb: rssPages * 4,
      });
    } catch {
      // el proceso terminó entre `readdir` y la lectura
    }
  }
  return out;
}

/** `cputime` de `ps` (`[[dd-]hh:]mm:ss[.cc]`) a segundos. */
export function parseCpuTime(text: string): number {
  const [days, rest] = text.includes("-")
    ? (text.split("-") as [string, string])
    : ["0", text];
  const parts = rest.split(":").map(Number);
  let seconds = 0;
  for (const part of parts) seconds = seconds * 60 + part;
  return seconds + Number(days) * 86400;
}

function psProcesses(): Array<ProcSample & { cmd: string }> {
  const text = execFileSync(
    "ps",
    ["-axo", "pid=,rss=,cputime=,comm=,command="],
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  const out: Array<ProcSample & { cmd: string }> = [];
  for (const line of text.split("\n")) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\S+)\s*(.*)$/.exec(line);
    if (m === null) continue;
    out.push({
      pid: Number(m[1]),
      rssKb: Number(m[2]),
      cpuSeconds: parseCpuTime(m[3] as string),
      name: m[4] as string,
      cmd: m[5] as string,
    });
  }
  return out;
}

function windowsProcesses(): Array<ProcSample & { cmd: string }> {
  const script =
    "Get-CimInstance Win32_Process | ForEach-Object { $p = Get-Process -Id $_.ProcessId -ErrorAction SilentlyContinue; if ($p) { '{0}|{1}|{2}|{3}|{4}' -f $_.ProcessId, $_.Name, [double]$p.CPU, [long]($p.WorkingSet64/1KB), $_.CommandLine } }";
  const text = execFileSync("powershell", ["-NoProfile", "-Command", script], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  const out: Array<ProcSample & { cmd: string }> = [];
  for (const line of text.split(/\r?\n/)) {
    const parts = line.split("|");
    if (parts.length < 4) continue;
    out.push({
      pid: Number(parts[0]),
      name: parts[1] as string,
      cpuSeconds: Number(parts[2]),
      rssKb: Number(parts[3]),
      cmd: parts.slice(4).join("|"),
    });
  }
  return out;
}

export function listProcesses(): Array<ProcSample & { cmd: string }> {
  if (process.platform === "linux") return linuxProcesses();
  if (process.platform === "win32") return windowsProcesses();
  return psProcesses();
}

function selected(match: RegExp): ProcSample[] {
  return listProcesses()
    .filter(
      (p) => p.pid !== process.pid && (match.test(p.name) || match.test(p.cmd)),
    )
    .map(({ pid, name, cpuSeconds, rssKb }) => ({
      pid,
      name,
      cpuSeconds,
      rssKb,
    }));
}

function flag(argv: readonly string[], name: string): string | undefined {
  const at = argv.indexOf(name);
  return at === -1 ? undefined : argv[at + 1];
}

async function main(argv: string[]): Promise<number> {
  const flags = argv.filter((a) => a !== "--");
  const match = new RegExp(
    flag(flags, "--match") ?? "heroes|dofus|flash|pepper|demonis",
    "i",
  );
  const seconds = Number(flag(flags, "--seconds") ?? "300");
  const label = flag(flags, "--label") ?? "Héroes Flash (8 cuentas)";
  const outFile = resolve(flag(flags, "--out") ?? "measure-processes.json");
  if (!Number.isFinite(seconds) || seconds < 1) {
    process.stderr.write("measure-processes: --seconds tiene que ser >= 1\n");
    return 2;
  }
  let before = selected(match);
  if (before.length === 0) {
    process.stderr.write(
      `measure-processes: ningún proceso casa con ${match}; abre antes el cliente con las 8 cuentas\n`,
    );
    return 1;
  }
  let at = Date.now();
  const ticks: Tick[] = [];
  for (let s = 1; s <= seconds; s++) {
    await sleep(1000);
    const after = selected(match);
    const now = Date.now();
    ticks.push({
      second: s,
      cpuPct: intervalCpu(before, after, (now - at) / 1000),
      memMb: after.reduce((a, p) => a + p.rssKb, 0) / 1024,
      processes: after.length,
    });
    before = after;
    at = now;
  }
  const summary = summarize(ticks);
  writeFileSync(
    outFile,
    `${JSON.stringify({ match: String(match), platform: process.platform, summary, ticks }, null, 2)}\n`,
  );
  process.stdout.write(`${markdownTable(label, summary)}\n`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => process.exit(code));
}
