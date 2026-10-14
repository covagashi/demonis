/**
 * `globalSetup` del proyecto Vitest `e2e` (`vitest.workspace.ts`): comprueba que Demonis
 * responde antes de lanzar ningún e2e. Abre y cierra una conexión TCP al login y otra al game
 * sin enviar nada (cuentan para el antiflood: son 2 conexiones, 1 por puerto) y, si alguna no
 * acepta en 2 s, falla con el comando para levantarlo.
 */

import net from "node:net";

export interface DemonisTarget {
  name: string;
  host: string;
  port: number;
}

export const DEMONIS_TARGETS: readonly DemonisTarget[] = [
  { name: "login", host: "127.0.0.1", port: 1135 },
  { name: "game", host: "127.0.0.1", port: 15555 },
];

export const DEMONIS_DOWN_MESSAGE =
  "Demonis no responde: cd ../Demonis && docker compose -p demonis up -d";

/** `true` si `host:port` acepta una conexión en `timeoutMs`; la cierra sin enviar nada. */
export function canConnect(
  host: string,
  port: number,
  timeoutMs = 2000,
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const socket = net.connect({ host, port });
    let done = false;
    const finish = (ok: boolean): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
  });
}

/** Lanza `Error(DEMONIS_DOWN_MESSAGE)` si algún destino no responde. */
export async function checkDemonis(
  targets: readonly DemonisTarget[] = DEMONIS_TARGETS,
  timeoutMs = 2000,
): Promise<void> {
  const down: string[] = [];
  // En serie: dos conexiones a puertos distintos, sin ráfaga.
  for (const target of targets) {
    if (!(await canConnect(target.host, target.port, timeoutMs))) {
      down.push(`${target.name} ${target.host}:${target.port}`);
    }
  }
  if (down.length > 0) {
    throw new Error(
      `${DEMONIS_DOWN_MESSAGE} (sin respuesta: ${down.join(", ")})`,
    );
  }
}

export default async function setup(): Promise<void> {
  await checkDemonis();
}
