import {
  processSpriteFile,
  type SpriteFileResult,
  type SpriteTask,
} from "./file";

/** Punto de entrada del pool de workers de la etapa `sprites`. */
export function run(task: SpriteTask): Promise<SpriteFileResult> {
  return processSpriteFile(task);
}
