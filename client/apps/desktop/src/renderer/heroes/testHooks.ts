/**
 * `window.__dcHeroes` (sprint 19, T7): lo mínimo para que `e2e/sprint19.spec.ts` active el modo
 * Héroes y añada y conecte una cuenta sin el panel (T8). Solo existe en modo de pruebas
 * (`NODE_ENV=test`, `test=1` en la query), como `window.__dcTest`. Va aparte de `__dcTest` porque
 * aquel nace y muere con la vista del mundo y este hace falta ya en la pantalla de login.
 *
 * Las contraseñas que recibe `addAccount` van a la memoria de `heroSecrets.ts` (`setFixed`), que el
 * lanzador consulta antes que `window.dc.secrets`; nunca se escriben en disco ni en registros.
 */

import type { HeroesSnapshot, SessionId } from "@dc/game-core";

import { showSessionStats } from "../world/showStats";
import type { HeroesController } from "./controller";
import type { HeroSecrets } from "./heroSecrets";

export interface DcHeroesTestApi {
  snapshot(): HeroesSnapshot;
  /** `manager.enable()` y `YHQE1` a las sesiones ya en el mundo. */
  enable(): void;
  /** Añade una fila con la etiqueta `account` y guarda su secreto en memoria; devuelve el id. */
  addAccount(account: string, password: string): SessionId;
  /** `manager.connect(id, { background })`; `"ok"` o el mensaje del error síncrono. */
  connect(id: SessionId, background?: boolean): Promise<string>;
  /** Líneas mandadas por sesión desde que arrancó la app (`Transport.send`). */
  sendCounts(): Record<SessionId, number>;
  /** Llamadas a `WorldView.showSession` y tiempos de la última. */
  showSession(): ReturnType<typeof showSessionStats>;
}

declare global {
  interface Window {
    __dcHeroes?: DcHeroesTestApi;
  }
}

export function installHeroesTestHooks(input: {
  controller: HeroesController;
  /** Secretos en memoria por `profileKey` (los lee el lanzador antes que `window.dc.secrets`). */
  secrets: Pick<HeroSecrets, "setFixed">;
  sendCounts: () => Record<SessionId, number>;
}): () => void {
  const { controller, secrets } = input;
  const { manager } = controller;
  const api: DcHeroesTestApi = {
    snapshot: () => manager.snapshot(),
    enable: () => controller.enable(),
    addAccount(account, password) {
      const id = manager.add(account);
      const row = manager.snapshot().sessions.find((r) => r.id === id);
      if (row !== undefined) {
        secrets.setFixed(
          row.profileKey,
          JSON.stringify({ v: 1, account, password }),
        );
      }
      return id;
    },
    async connect(id, background = true) {
      try {
        await manager.connect(id, { background });
        return "ok";
      } catch (err) {
        return err instanceof Error ? err.message : "error";
      }
    },
    sendCounts: input.sendCounts,
    showSession: showSessionStats,
  };
  window.__dcHeroes = api;
  return () => {
    if (window.__dcHeroes === api) delete window.__dcHeroes;
  };
}
