/**
 * Vista del diálogo con PNJ (sprint 22 T2): nombre del PNJ (`N.d[plantilla].n`), pregunta
 * (`dialog.D.q[id]`) y respuestas (`dialog.D.a[id]`) con `#n` sustituidos por los argumentos del
 * `DQ` (`formatEffect`). Los ids que el lang no conoce se muestran como `Pregunta <id>` y
 * `Respuesta <id>` (`docs/backlog.md`). Si el id no está en `dialog.D.a` y `localAnswers` lo trae
 * (respuestas que añade el servidor, como las de Gladiatrool 53000..53007, sprint 29 T5), se
 * muestra ese texto.
 */

import { formatEffect } from "../items/effectText";
import type { LangData } from "../lang/types";
import type { SessionState } from "../state/types";

export interface DialogView {
  npcName: string;
  question: string;
  answers: Array<{ id: number; text: string }>;
}

function dig(root: unknown, ...path: (string | number)[]): unknown {
  let cur: unknown = root;
  for (const key of path) {
    if (typeof cur !== "object" || cur === null) return null;
    cur = (cur as Record<string, unknown>)[String(key)];
  }
  return cur ?? null;
}

function text(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

export function selectDialogView(
  state: SessionState,
  lang: LangData,
  localAnswers: Readonly<Record<number, string>> = {},
): DialogView | null {
  const dialog = state.dialog;
  if (dialog === null || dialog.questionId === null) return null;
  const npcName =
    dialog.npcTemplateId === null
      ? ""
      : (text(dig(lang, "npc", "N", "d", dialog.npcTemplateId, "n")) ??
        String(dialog.npcTemplateId));
  const question = text(dig(lang, "dialog", "D", "q", dialog.questionId));
  return {
    npcName,
    question:
      question === null
        ? `Pregunta ${dialog.questionId}`
        : formatEffect(question, dialog.args),
    answers: dialog.answers.map((id) => {
      const raw = text(dig(lang, "dialog", "D", "a", id));
      if (raw === null) {
        return { id, text: localAnswers[id] ?? `Respuesta ${id}` };
      }
      return { id, text: formatEffect(raw, dialog.args) };
    }),
  };
}
