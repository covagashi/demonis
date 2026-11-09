/**
 * Ventana de subida de nivel (sprint 47, H41; la del Flash). Sale cuando sube el nivel del personaje
 * activo (`AN<nivel>`, `reduceLevelUp`) y no en el primer dato de la sesión; cada nivel da 5 puntos
 * de características y 1 de hechizo (`client/Player.java` `levelUp`). La opción «Ocultar la
 * ventana de subida de nivel» (`combat.hideLevelPopup`) la desactiva.
 */

import type { SessionState } from "@dc/game-core";
import { Dialog, t, useActiveSession, useSetting } from "@dc/ui";
import { type ReactElement, useEffect, useRef, useState } from "react";

const selectLevel = (s: SessionState | null): string | null =>
  s?.character == null
    ? null
    : `${s.sessionId}:${s.character.id}:${s.character.level}`;

export function LevelUpHost(): ReactElement | null {
  const key = useActiveSession(selectLevel);
  const hidden = useSetting("combat.hideLevelPopup");
  const last = useRef<{ who: string; level: number } | null>(null);
  const [shown, setShown] = useState<{ from: number; to: number } | null>(null);
  useEffect(() => {
    if (key === null) return;
    const cut = key.lastIndexOf(":");
    const who = key.slice(0, cut);
    const level = Number(key.slice(cut + 1));
    const prev = last.current;
    last.current = { who, level };
    if (prev !== null && prev.who === who && level > prev.level && !hidden) {
      setShown({ from: prev.level, to: level });
    }
  }, [key, hidden]);
  if (shown === null) return null;
  // `Player.levelUp` (server/game/src/client/PlayerStats.kt:448-460): 5 de capital y 1 de hechizo
  // por nivel, 1 PA al llegar al 100 y 1 PM al 200.
  const n = shown.to - shown.from;
  const extras = [
    shown.from < 100 && shown.to >= 100 ? t("levelUp.ap") : null,
    shown.from < 200 && shown.to >= 200 ? t("levelUp.mp") : null,
  ].filter((x) => x !== null);
  return (
    <Dialog
      open
      title={t("levelUp.title", { level: shown.to })}
      description={[
        t("levelUp.text", { capital: 5 * n, spells: n }),
        ...extras,
      ].join(" ")}
      confirmLabel={t("levelUp.ok")}
      cancelLabel={t("levelUp.close")}
      onConfirm={() => setShown(null)}
      onCancel={() => setShown(null)}
    />
  );
}
