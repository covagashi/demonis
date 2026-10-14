/*
Script/File: ports.ts
Description: Détection des ports en écoute et de leur processus (port de Get-DemonisPortListeners / Get-DemonisPortOwner / Wait-DemonisPort sur Linux).
*/

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface Listener {
  port: number;
  address: string | null;
  pid: number | null;
  process: string | null;
}

export interface ProcessInfo {
  pid: number;
  name: string | null;
  executable: string | null;
  startedAt: string | null;
  uptimeSeconds: number | null;
}

export const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function pad(n: number): string {
  return n < 10 ? '0' + n : String(n);
}

export function formatDate(date: Date): string {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

export function timestampCompact(date = new Date()): string {
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

/** Lecture de `ss -Hltnp` ; retourne les listeners du port demandé. */
export async function portListeners(port: number): Promise<Listener[]> {
  let stdout = '';
  try {
    ({ stdout } = await execFileAsync('ss', ['-H', '-l', '-t', '-n', '-p'], { timeout: 5000 }));
  } catch {
    // ss absent : repli sur un test de connexion (sans PID).
    return (await portOpenByConnect(port)) ? [{ port, address: null, pid: null, process: null }] : [];
  }

  const result: Listener[] = [];
  for (const line of stdout.split('\n')) {
    const fields = line.trim().split(/\s+/);
    if (fields.length < 4) continue;
    const local = fields[3]!;
    const lastColon = local.lastIndexOf(':');
    if (lastColon === -1) continue;
    const localPort = Number(local.slice(lastColon + 1));
    if (localPort !== port) continue;
    let address: string = local.slice(0, lastColon);
    if (address.startsWith('[') && address.endsWith(']')) address = address.slice(1, -1);
    const procMatch = /users:\(\("([^"]+)",pid=(\d+)/.exec(line);
    result.push({
      port,
      address: address === '*' ? '0.0.0.0' : address,
      pid: procMatch ? Number(procMatch[2]) : null,
      process: procMatch ? procMatch[1]! : null,
    });
  }
  return result;
}

function portOpenByConnect(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    const done = (value: boolean) => {
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(1500);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

export async function portOpen(port: number): Promise<boolean> {
  return (await portListeners(port)).length > 0;
}

export async function waitPort(
  port: number,
  expectedOpen: boolean,
  timeoutSeconds: number,
): Promise<boolean> {
  const deadline = Date.now() + timeoutSeconds * 1000;
  do {
    if ((await portOpen(port)) === expectedOpen) return true;
    await sleep(500);
  } while (Date.now() < deadline);
  return false;
}

/** Informations /proc sur un PID (nom, exécutable, démarrage). */
export function processInfo(pid: number): ProcessInfo | null {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    const nameStart = stat.indexOf('(');
    const nameEnd = stat.lastIndexOf(')');
    const name = stat.slice(nameStart + 1, nameEnd);
    const fields = stat.slice(nameEnd + 2).split(' ');
    const startTicks = Number(fields[19]);
    let executable: string | null = null;
    try {
      executable = fs.readlinkSync(`/proc/${pid}/exe`);
    } catch {
      executable = null;
    }
    let startedAt: string | null = null;
    let uptimeSeconds: number | null = null;
    try {
      const uptime = Number(fs.readFileSync('/proc/uptime', 'utf8').split(' ')[0]);
      const hz = 100;
      const startedSecondsAgo = uptime - startTicks / hz;
      uptimeSeconds = Math.floor(startedSecondsAgo);
      startedAt = formatDate(new Date(Date.now() - startedSecondsAgo * 1000));
    } catch {
      startedAt = null;
    }
    return { pid, name, executable, startedAt, uptimeSeconds };
  } catch {
    return null;
  }
}

export async function portOwner(port: number): Promise<ProcessInfo | null> {
  const listener = (await portListeners(port))[0];
  if (!listener || listener.pid === null) return null;
  return processInfo(listener.pid);
}

export function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}
