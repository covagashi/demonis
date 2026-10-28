# Sprint 32, T5: importador del Héroes Flash

Fecha: 28-oct-2026. Ejecutor: `s32_t5` (Sonnet). Estado: HECHO, salvo «importador probado con los ficheros reales del usuario» (PENDIENTE).

## Qué se hizo

- Carpeta de datos del Héroes Flash (paso 1): el Héroes Flash no usa `app.getPath`; guarda sus ficheros junto a su código, `path.join(__dirname, ...)`
  en `Demonis/03-retro/heroes/app-main.cjs:36` (`shared-preferences.json`, `saved-team.json`), `:38` (`heroes-controls.json`) y `:151`
  (`team-preferences.json`). No hay copia con datos reales en esta máquina (ni en `~/.config` ni en `03-retro/heroes`, que solo trae código). Por eso el
  `main` abre un selector de carpeta y el usuario elige la del Héroes Flash.
- `packages/game-core/src/import/heroesFlash.ts` (puro): `importHeroesFlash(files)` y `mergeRosters`, `flashKeyCodeToKey`, `HEROES_FLASH_FILES`.
  Exportados desde `@dc/game-core`.
  - Composiciones: una a una con `putComposition` (sin principal, repetidas o con más de 8 miembros se saltan con el motivo del validador; máximo 20).
    `character` numérico se pasa a texto como hace el Flash.
  - Preferencias: se recortan `selected` (8), `groups` (16) y `follow.members` (64) con aviso y pasan por `parsePreferences`; atajos de Héroes por `cleanControls`.
    Si un fichero entero no valida, se salta entero con el motivo.
  - Opciones nativas: 13 con equivalente claro (`DemonisHideFightResult`, `DemonisHideLevelPopup`, `DemonisFightCreatures`, `FightAnimations`,
    `UseLightEndFightUI`, `AdvancedLineOfSight`, `StartTurnSound`, `TimestampInChat`, `CensorshipFilter`, `ConfirmDropItem`, `AskForWrongCraft`, `Grid`,
    `Transparency`), validadas con `SCALAR_CHECKS`. El resto de la lista blanca va como «sin equivalente en este cliente» y lo que no está en la lista como
    «opción desconocida».
  - Atajos `<ACCIÓN>_(MAIN|ALT)`: se busca la acción por `flashId`, `k` se traduce con la tabla de keyCodes de EE. UU. (letras, dígitos, teclado numérico,
    F1 a F12, flechas, puntuación) y `c` con bits 1 Ctrl, 2 Mayús, 4 Alt. `k = -1` vacía el atajo. Acción fija, `flashId` sin acción, keyCode o modificador
    sin traducción y choque con otra acción o con los atajos de Héroes (`validateBindings`) se saltan con motivo y queda el atajo por defecto.
  - Nunca lee ni devuelve credenciales: solo se miran claves de la lista blanca; `rememberedAccount`, `password`, `token`, etc. se saltan.
- `apps/desktop/src/main/import/heroesFlash.ts` y `importHandlers.ts`: selector de carpeta, lectura de hasta 4 ficheros de como mucho 1 MB (solo lectura),
  resultado pendiente en memoria; `apply(mode)` es lo único que escribe en el `store`. «Reemplazar» sustituye; «Combinar» mezcla roster (nombre existente gana,
  máximo 20, huecos por clave de perfil) y solo rellena preferencias, atajos de Héroes y ajustes que no existan. `settings` se mezcla sobre el blob crudo y
  conserva `heroes`, `rememberedAccount` y demás claves. Canales `dc:import:heroesFlashPreview` y `dc:import:heroesFlashApply` en `shared/ipc.ts`,
  `window.dc.importer` en el preload y filas en `docs/ipc.md`.
- UI: botón «Importar desde el Héroes anterior» en `CompositionsSection` (`HeroesFlashImport.tsx`) con `Dialog` de informe, selector Combinar/Reemplazar si
  ya hay datos y aviso final. Se cablea en `HeroesPanelView` con `renderer/heroes/heroesFlashImportFlow.ts`. Textos con `t()` en `es.json` y `fr.json`.

## Comandos ejecutados

- `npx vitest run test/import` (game-core): 8 tests en verde, incluidos los seis nombrados: `import keeps compositions within limits`,
  `import refuses composition without primary`, `import maps native shortcut by flashId`, `import skips unknown option with reason`,
  `import never touches secrets`, `import merge keeps existing names`.
- `npx vitest run test/main/import` (desktop): 4 tests en verde (no escribe hasta `apply`, combinar/reemplazar, mezcla de `settings`, rechazos).
- `packages/ui/test/heroes/HeroesFlashImport.test.tsx`: 2 tests en verde.
- `pnpm check` (desde `client`): biome (solo avisos previos), check-tokens, check-i18n (fr 100 %), tsc, dependency-cruiser, knip y vitest:
  445 ficheros, 3612 tests, todo en verde.

## Desviaciones y decisiones

- **Selector de carpeta** en lugar de ruta fija (la carpeta de datos es la de instalación del Héroes Flash, sin ruta estándar).
- **Combinar solo mezcla el roster**; preferencias, atajos de Héroes y ajustes existentes se respetan y solo se rellenan los huecos. Decisión conservadora.
- **Ajustes y atajos nativos se ven al reiniciar** el cliente (el renderer no tiene un canal para recargar `settings` en caliente); el roster, las preferencias y
  los atajos de Héroes se copian a la memoria del panel al instante. El diálogo final lo avisa.
- **Bit 4 de `c` = Alt** es INFERIDO (SSK solo documenta 1 Ctrl y 2 Mayús; la máscara llega a 15 en el validador del Flash). Bits superiores se saltan.
- **`DemonisFightCreatures`** booleano se traduce a `creaturesMode` 1 (true) o 0 (false), como la migración del sprint 30.
- Los motivos del informe salen del núcleo en español y no se traducen al francés (son datos de diagnóstico); los textos de la interfaz sí.
- Pregunta nueva para `Preguntas abiertas` (impacto Bajo): forma exacta de `c` y de las composiciones del Héroes Flash real; se confirma con el primer fichero real.

## Dudas / pendiente

- PENDIENTE: «importador probado con los ficheros reales del usuario». Los tests usan ficheros sintéticos con la forma deducida de `roster-store.cjs`,
  `team-preferences.cjs` y `shared-preferences.cjs`. Falta la captura del diálogo con datos reales.
- Maquetación del diálogo mínima (`PENDIENTE-UI` en el sentido de la tarea): sin captura.

## Para las tareas siguientes

- `importHeroesFlash(files: Record<string, unknown>) -> { roster, preferences, controls, settingsPatch, report }` y `mergeRosters(existing, incoming)` en `@dc/game-core`.
- `window.dc.importer?.previewHeroesFlash()` y `applyHeroesFlash("replace"|"merge")` (opcional en dobles de test).
- `CompositionsSection` acepta `importFlow?: HeroesFlashImportFlow`; `HeroesFlashImportFlow` y `HeroesFlashImportReportEntry` salen de `@dc/ui`.
