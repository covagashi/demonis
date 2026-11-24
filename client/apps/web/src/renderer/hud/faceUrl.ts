/**
 * Cara del retrato del HUD (sprint 63, T3). `artworks/faces/<gfx>.webp` solo existe para las doce
 * clases clásicas (`clase * 10 + sexo`) y unos pocos gfx sueltos; las clases modernas de Demonis
 * (gfx 31405 y siguientes) no tienen cara, solo su retrato completo
 * (`demonis/images/personnage/portraits/portrait-<clase>.webp`, etapa `shapes-demonis`), y un
 * disfraz o transformación tampoco. De ahí el círculo vacío: el fondo oscuro del `.face` sin imagen.
 */
import { modernClassById } from "@dc/game-core";

export interface FaceCharacter {
  classId: number;
  sex: number;
  gfx: number;
}

/** Marca de una URL de retrato completo (el `Portrait` del HUD la recorta distinto que una cara). */
export const FULL_PORTRAIT_PATH = "/portraits/";

/** URLs a probar por orden: la primera que carga es la cara. */
export function faceCandidates(
  assetsBaseUrl: string,
  character: FaceCharacter,
): string[] {
  const classic = `${assetsBaseUrl}artworks/faces/${character.classId * 10 + (character.sex === 1 ? 1 : 0)}.webp`;
  const modern = modernClassById(character.classId);
  if (modern !== undefined) {
    return [
      `${assetsBaseUrl}demonis/images/personnage/portraits/portrait-${modern.original.toLowerCase()}.webp`,
      classic,
    ];
  }
  const own = `${assetsBaseUrl}artworks/faces/${character.gfx}.webp`;
  return own === classic ? [own] : [own, classic];
}
