import { type SessionState, selectCharacterList } from "@dc/game-core";
import { Button, t, useActiveSession, useActiveSessionDo } from "@dc/ui";
import { type ReactElement, useMemo, useState } from "react";

import styles from "./CharacterSelectScreen.module.css";
import { PreGameFrame } from "./PreGameFrame";
import shared from "./preGame.module.css";

const selectState = (s: SessionState | null): SessionState | null => s;

/**
 * Provisional hasta T7 del sprint 15 (selección, creación y borrado con vista previa): lista los
 * personajes de `ALK` y deja entrar con «Jugar» o doble clic, para que el flujo llegue al mundo.
 */
export function CharacterSelectScreen(): ReactElement {
  const send = useActiveSessionDo();
  const state = useActiveSession(selectState);
  const characters = state?.account?.characters ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: deriva de la lista de ALK
  const list = useMemo(
    () => (state === null ? [] : selectCharacterList(state)),
    [characters],
  );
  const [selected, setSelected] = useState<number | null>(null);
  const current = list.find((c) => c.id === selected) ?? list[0] ?? null;
  const play = (id: number | undefined): void => {
    if (id !== undefined) send({ type: "selectCharacter", characterId: id });
  };
  return (
    <PreGameFrame title={t("characters.title")} state="characters">
      <div
        className={styles.row}
        role="radiogroup"
        aria-label={t("characters.title")}
      >
        {list.map((c) => (
          // biome-ignore lint/a11y/useSemanticElements: ranura de personaje; el papel de radio va en ARIA
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={c.id === current?.id}
            className={styles.slot}
            onClick={() => setSelected(c.id)}
            onDoubleClick={() => play(c.id)}
          >
            <b>{c.name}</b>
            <span>{t("servers.level", { level: c.level })}</span>
          </button>
        ))}
      </div>
      <div className={shared.foot}>
        <div className={shared.hint}>{t("characters.hint")}</div>
        <Button
          className={shared.primary}
          disabled={current === null || current.dead}
          onClick={() => play(current?.id)}
        >
          {t("servers.play")}
        </Button>
      </div>
    </PreGameFrame>
  );
}
