/**
 * `parseFightAction` de `@dc/protocol` (T2). T5 se escribió en paralelo y la función aún no
 * existía al fusionar: este módulo la toma del paquete si está y, si no, degrada a `unknown`
 * (la acción solo deja un evento). Se borra al fusionar T2 (línea en `docs/backlog.md`).
 */

import type { FightAction } from "@dc/protocol";
import * as protocol from "@dc/protocol";

type Parse = (type: number, params: string) => FightAction;

const real = (protocol as { parseFightAction?: Parse }).parseFightAction;

export const parseFightActionOf: Parse =
  real ?? ((type, params) => ({ t: "unknown", type, params, error: null }));
