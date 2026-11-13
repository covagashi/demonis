/**
 * Pregunta de boda del sacerdote (sprint 52, H51): con `state.world.marriage` (`GA;617`) sale el
 * `CAUTION_YESNO` «Matrimonio» con `A_ASK_MARRIAGE_B` (`GameActionsEx.as:234-246`); «Sí» manda
 * `GA618` y «No» `GA619` (`GameActions.as:805-830`). El servidor contesta con `cMK` e `Im`.
 */

import type { LangData, SessionState } from "@dc/game-core";
import { Dialog, t, useActiveSessionDo } from "@dc/ui";
import type { ReactElement } from "react";
import { withDeferredSession } from "../hud/deferredSession";

function langText(lang: LangData, key: string): string | null {
  const base = lang.lang as Record<string, unknown> | undefined;
  const v = base?.[key];
  return typeof v === "string" && v !== "" ? v : null;
}

function nameOf(state: SessionState, id: number): string {
  const actor = state.actors.get(id);
  return actor?.wire.type === "player" ? actor.wire.name : String(id);
}

function MarriageHostBody({
  lang,
  state,
}: {
  lang: LangData;
  state: SessionState | null;
}): ReactElement | null {
  const send = useActiveSessionDo();
  const asked = state?.world.marriage ?? null;
  if (state === null || asked === null) return null;
  const question = (
    langText(lang, "A_ASK_MARRIAGE_B") ?? t("marriage.question")
  )
    .replace("%1", nameOf(state, asked.askedId))
    .replace("%2", nameOf(state, asked.otherId));
  return (
    <Dialog
      open
      title={langText(lang, "MARRIAGE") ?? t("marriage.title")}
      description={question}
      confirmLabel={t("marriage.yes")}
      cancelLabel={t("marriage.no")}
      acceptOnEnter={false}
      onConfirm={() => void send({ type: "answerMarriage", accept: true })}
      onCancel={() => void send({ type: "answerMarriage", accept: false })}
      popupProps={{ "data-testid": "marriage-dialog" }}
    />
  );
}

export const MarriageHost = withDeferredSession(MarriageHostBody);
