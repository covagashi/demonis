import { processSpellFile, type SpellFileResult, type SpellTask } from "./file";

/** Punto de entrada del pool de workers de la etapa `spells`. */
export function run(task: SpellTask): Promise<SpellFileResult> {
  return processSpellFile(task);
}
