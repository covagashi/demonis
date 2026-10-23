/**
 * Eventos de pelea para `HeroesManager` y aviso en la ventana (sprint 20, T5). Firmas congeladas
 * por T1 (`docs/heroes.md` §11 y §12). Se encadena tras `deriveHeroEvents` con el mismo `seq`:
 * `turn-end` antes que `turn-start` y `fight-end` siempre el último.
 */

import { selectHeroFightView } from "../selectors/heroFight";
import type { SessionState } from "../state/types";
import {
  type HeroEvent,
  type HeroFightView,
  type TurnAttention,
  type TurnAttentionInput,
  WINDOW_TITLE,
} from "./types";

function isControllable(view: HeroFightView, actorId: number): boolean {
  return (
    !view.spectator &&
    (actorId === view.ownFighterId || actorId === view.controlledId)
  );
}

/**
 * Pura, por sesión; `seq()` se llama una vez por evento devuelto (orden de salida: `fight-start`,
 * `turn-end`, `turn-start`, `fight-end`).
 *
 * - `fight-start`: la vista pasa de `null` a no `null` (`GJK`).
 * - `turn-end`: había turno abierto y llega `GTF` (`actorId` pasa a `null`), cambia `turnSerial`
 *   (nuevo `GTS`) o la pelea termina; lleva el actor del turno anterior.
 * - `turn-start`: cambia `turnSerial` con actor (aunque repita). `controllable` = no espectador y
 *   actor propio o controlado (`AI`). Si `AI`/`Aa` llega después del `GTS` y deja controlado al
 *   actor del turno abierto (invocación, `controlinvo.jsonl`), se repite `turn-start` ya con
 *   `controllable: true`.
 * - `fight-end`: la vista pasa a `null` o a `phase: "ended"` (`GE`).
 */
export function deriveHeroFightEvents(
  prev: SessionState,
  next: SessionState,
  seq: () => number,
): HeroEvent[] {
  const before = selectHeroFightView(prev);
  const after = selectHeroFightView(next);
  const events: HeroEvent[] = [];

  if (after !== null && before === null) {
    events.push({ type: "fight-start", sequence: seq() });
  }

  const ending =
    before !== null &&
    before.phase !== "ended" &&
    (after === null || after.phase === "ended");
  const newTurn =
    after !== null &&
    after.actorId !== null &&
    (before === null || after.turnSerial !== before.turnSerial);

  if (before !== null && before.actorId !== null) {
    const closed =
      after === null ||
      after.actorId === null ||
      after.turnSerial !== before.turnSerial ||
      ending;
    if (closed && before.phase !== "ended") {
      events.push({
        type: "turn-end",
        sequence: seq(),
        actorId: String(before.actorId),
      });
    }
  }

  if (after !== null && after.actorId !== null && !ending) {
    const lateControl =
      before !== null &&
      !newTurn &&
      before.actorId === after.actorId &&
      isControllable(after, after.actorId) &&
      !isControllable(before, after.actorId);
    if (newTurn || lateControl) {
      events.push({
        type: "turn-start",
        sequence: seq(),
        actorId: String(after.actorId),
        controllable: isControllable(after, after.actorId),
      });
    }
  }

  if (ending) events.push({ type: "fight-end", sequence: seq() });
  return events;
}

/**
 * `turn-active` con la ventana sin foco: título «Te toca: <nombre> · Demonis» y parpadeo; al
 * recuperar el foco o con `turn-end`: «Demonis» sin parpadeo. Sin aviso no toca el título.
 */
export function turnAttention(input: TurnAttentionInput): TurnAttention {
  if (input.notice === null) return { title: null, flash: false };
  if (input.notice === "turn-active" && !input.focused) {
    return { title: `Te toca: ${input.name} · ${WINDOW_TITLE}`, flash: true };
  }
  return { title: WINDOW_TITLE, flash: false };
}
