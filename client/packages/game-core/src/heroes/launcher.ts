/**
 * Lanzador escalonado (sprint 19, T5): `opener` del gestor (login con el secreto del perfil,
 * autoselección de servidor y personaje, `heroesEnable` tras `ASK`) y `connectTeam`. Nunca abre
 * conexiones fuera de la cola de `Transport.open` (C1) ni reintenta (I4). Firma congelada por T1
 * (`docs/heroes.md`).
 */

import type { HeroLauncher, HeroLauncherDeps } from "./types";

export function createHeroLauncher(_deps: HeroLauncherDeps): HeroLauncher {
  throw new Error("not implemented");
}
