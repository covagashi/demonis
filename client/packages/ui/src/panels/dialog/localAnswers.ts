import { t } from "../../i18n";

/**
 * Respuestas de diálogo que añade el servidor y que no están en `lang.dialog` (sprint 29, T5):
 * las de Gladiatrool, `GladiaDialogs.java:11` (53000 ver, 53001/53002 Maratón, 53003/53004 Los
 * Doce, 53005 Karnage, 53006/53007 Sacheur). Los textos salen de `es.json`
 * (`dialog.answer.<id>`); `selectDialogView` los usa cuando el id no está en el lang.
 */
export const LOCAL_DIALOG_ANSWER_IDS: readonly number[] = [
  53000, 53001, 53002, 53003, 53004, 53005, 53006, 53007,
];

export function dialogLocalAnswers(): Readonly<Record<number, string>> {
  const out: Record<number, string> = {};
  for (const id of LOCAL_DIALOG_ANSWER_IDS) out[id] = t(`dialog.answer.${id}`);
  return out;
}
