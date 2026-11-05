/**
 * Último jugador que te susurró (atajo `replyLastWhisper`, sprint 30 T6b): la conversación
 * privada cuya última línea entrante (`whisperFrom`) es la más reciente.
 */

import type { SessionState } from "@dc/game-core";

export function lastWhisperFrom(state: SessionState): string | null {
  let best: { name: string; at: number; id: number } | null = null;
  for (const [name, lines] of state.chat.privates) {
    for (const line of lines) {
      if (line.kind !== "whisperFrom") continue;
      if (
        best === null ||
        line.at > best.at ||
        (line.at === best.at && line.id > best.id)
      ) {
        best = { name, at: line.at, id: line.id };
      }
    }
  }
  return best === null ? null : best.name;
}
