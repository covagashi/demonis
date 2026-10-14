/**
 * Cambio de configuracion del Flash para capturar por el proxy (sprint 01 T4).
 * Edita SOLO `login.port` y `server.ports` de config.json mediante reemplazo
 * textual (nada mas del fichero se toca). Siempre deja copia en
 * `config.json.oracle-backup`; `--disable` la restaura byte a byte.
 * Sin --apply solo simula: imprime lo que haria.
 */
import {
  copyFileSync,
  existsSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";

export interface FlashConfigOptions {
  file: string;
  mode: "enable" | "disable";
  loginListenPort?: number;
  gameListenPort?: number;
  apply?: boolean;
}

export interface FlashConfigResult {
  ok: boolean;
  actions: string[];
}

const LOGIN_PORT_RE = /"login\.port"\s*:\s*\d+/;
const SERVER_PORTS_RE = /"server\.ports"\s*:\s*\[[^\]]*\]/;

export function backupPath(file: string): string {
  return `${file}.oracle-backup`;
}

export function flashConfig(opts: FlashConfigOptions): FlashConfigResult {
  const loginPort = opts.loginListenPort ?? 11135;
  const gamePort = opts.gameListenPort ?? 25555;
  const backup = backupPath(opts.file);
  const actions: string[] = [];

  if (opts.mode === "disable") {
    if (!existsSync(backup)) {
      return {
        ok: false,
        actions: [`no existe ${backup}; nada que restaurar`],
      };
    }
    actions.push(`${opts.file}: restaurar desde ${backup} y borrar la copia`);
    if (opts.apply) {
      copyFileSync(backup, opts.file);
      unlinkSync(backup);
      actions.push("restaurado");
    } else {
      actions.push("(simulacion: falta --apply, no se escribe)");
    }
    return { ok: true, actions };
  }

  if (!existsSync(opts.file)) {
    return { ok: false, actions: [`no existe ${opts.file}`] };
  }
  const original = readFileSync(opts.file, "utf8");
  const loginMatch = LOGIN_PORT_RE.exec(original);
  const portsMatch = SERVER_PORTS_RE.exec(original);
  if (!loginMatch || !portsMatch) {
    return {
      ok: false,
      actions: [`${opts.file}: no se encuentran "login.port" o "server.ports"`],
    };
  }
  const next = original
    .replace(LOGIN_PORT_RE, `"login.port": ${loginPort}`)
    .replace(SERVER_PORTS_RE, `"server.ports": [${gamePort}]`);
  actions.push(`login.port: ${loginMatch[0]} -> "login.port": ${loginPort}`);
  actions.push(
    `server.ports: ${portsMatch[0]} -> "server.ports": [${gamePort}]`,
  );
  if (next === original) {
    actions.push("sin cambios (ya apuntaba al proxy)");
  }
  if (opts.apply) {
    if (!existsSync(backup)) {
      copyFileSync(opts.file, backup);
      actions.push(`copia en ${backup}`);
    } else {
      actions.push(`copia ${backup} ya existe; se conserva`);
    }
    writeFileSync(opts.file, next, "utf8");
    actions.push("escrito");
  } else {
    actions.push("(simulacion: falta --apply, no se escribe)");
  }
  return { ok: true, actions };
}
