/**
 * Conecta «Importar desde el Héroes anterior» (`@dc/ui`) con `window.dc.importer` (sprint 32, T5).
 * El `main` ya escribió en el almacén; aquí solo se copian los valores a la memoria del panel
 * para que se vean sin reiniciar.
 */

import type { HeroesFlashImportFlow } from "@dc/ui";

import type { DcBridge } from "../../preload/api";
import type { HeroesPanelApi } from "./HeroesHost";

type Importer = NonNullable<DcBridge["importer"]>;
type SyncApi = Pick<
  HeroesPanelApi,
  "saveRoster" | "savePreferences" | "saveControls"
>;

export function createHeroesFlashImportFlow(
  importer: Importer,
  api: SyncApi,
): HeroesFlashImportFlow {
  return {
    preview: () => importer.previewHeroesFlash(),
    async apply(mode) {
      const applied = await importer.applyHeroesFlash(mode);
      // Los validadores de `api.save*` rechazan lo que no encaje; el almacén ya tiene lo bueno.
      if (applied.roster !== null) {
        await api.saveRoster(
          applied.roster as Parameters<SyncApi["saveRoster"]>[0],
        );
      }
      if (applied.preferences !== null) {
        await api.savePreferences(
          applied.preferences as Parameters<SyncApi["savePreferences"]>[0],
        );
      }
      if (applied.controls !== null) {
        await api.saveControls(
          applied.controls as Parameters<SyncApi["saveControls"]>[0],
        );
      }
      return { settingsChanged: applied.settingsChanged };
    },
  };
}
