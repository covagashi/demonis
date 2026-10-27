# Sprint 30, T7: ventana «Opciones»

Fecha: 27-oct-2026. Ejecutor: `s30_t7` (Sonnet). Estado: HECHO.

## Qué se hizo

- `packages/ui/src/panels/options/`: `OptionsWindow` (ventana 720×560, navegación vertical General, Gráficos, Sonido, Chat, Combate, Atajos; pie con «Restablecer esta sección», nota y «Cerrar»), `rows.tsx` (filas de interruptor, desplegable, número y deslizador sobre `useSetting`/`setSetting`) y `OptionsShortcutsTab` (lista de solo lectura con `formatBinding`; T9 la completa). Se llama `OptionsShortcutsTab` porque `ShortcutsTab` ya existe en `src/heroes`.
- Componentes del sistema de diseño: nuevo `Slider` (Base UI, con historias y test); `Checkbox size="switch"`, `Select inline`, `NumberInput inline` y `Tabs orientation="vertical"` (con historias nuevas). `resetSettings(section)` añadido a los hooks de T3 y exportado.
- Estados: fichero corrupto (franja `--c-danger` en General, `role="alert"`), sin audio («No hay salida de audio» y «Probar sonido» deshabilitado), opción oculta (`hidden` en `RowDef`, ninguna) y deshabilitada en pelea (`lockedInFight` más prop `inFight`, ninguna en v1). `chat.generalWarned` no se pinta.
- i18n: claves `options.*` en `es.json` y `fr.json` (pestañas, filas, atajos con 44 acciones y 8 categorías); se quitó `options.` de `DYNAMIC_PREFIXES` y las pestañas antiguas `display`, `audio` y `language`.
- Cableado (`apps/desktop/src/renderer`): `shell/settingsRuntime.ts` (`bootSettings`: crea, instala y carga el almacén y fija el idioma; `useSettingsRuntime`: `useLanguage`, sincroniza `general.language` y monta `attachShortcutDispatcher` con `store.get().shortcuts` y contexto `world`), `Root` en `main.tsx` que reconstruye el árbol en cada render para que el cambio de idioma lo repinte entero sin desmontar, `panels/OptionsHost.tsx` (`useWindowOpen("options")`, `useShortcut("openOptions")`), `"options"` en `AppWindowId` y botón «Opciones» del menú en `ActiveHud.tsx`.

## Comandos y salida

- `pnpm exec vitest run packages/ui/test/options packages/ui/test/Slider.test.tsx`: 13 tests en verde (los cuatro checks nombrados: `OptionsWindow toggles setting immediately`, `OptionsWindow audio slider updates bus`, `OptionsWindow reset section restores defaults`, `OptionsWindow corrupt banner`, más idioma, sin audio, atajos y Esc).
- `pnpm check`: biome (solo avisos `noDescendingSpecificity`), check-tokens, `fr: 175/2017 claves`, `check-i18n: ok`, tsc, depcruise, knip y vitest: 410 ficheros, 3399 tests en verde.
- `pnpm --filter @dc/desktop exec electron-vite build` y `xvfb-run -a pnpm exec playwright test --project=ui sprint30-options` (primera vez con `--update-snapshots`, después sin él): 3 tests en verde.

## Capturas

En `apps/desktop/e2e/visual/sprint30-options.spec.ts-snapshots/` (`sprint30-options-{general,sound,combat}-ui-linux.png`, umbral 1 %).

- General: ventana centrada con la navegación a la izquierda (General activa en madera), franja sin aviso y cuatro filas de pergamino (Idioma con desplegable «Español» y tres interruptores naranjas).
- Sonido: cinco deslizadores con valor (80, 60, 80, 60, 70) y tres interruptores de silencio; el scroll interno oculta «Probar sonido» y la nota de audio.
- Combate: interruptores, fila numérica con `NumberInput` (0) y scroll; el texto de «criaturas» ocupa dos líneas.
- Diferencias con la maqueta: el botón «Restablecer» es más pequeño y plano; la maqueta tiene secciones Interfaz y opciones propias que el esquema `SettingsV1` no tiene; la ventana sale arriba y centrada, no en la posición de la maqueta.

## Desviaciones y decisiones

- Navegación y secciones de la maqueta aprobada en lugar de las pestañas del texto de T7 (decisión del orquestador); capturas `general`, `sound`, `combat`.
- El botón del menú usa `windowStore` (`toggleWindow("options")`); el resto de paneles siguen en `panelStore`.
- Sin `AudioManager` en la app (T6 lo crea): `OptionsHost` pasa `audio = null`.
- `options.nav` se eliminó por no tener dónde usarse (`Tabs` no admite `aria-label`).
- Sin baselines de las historias nuevas del catálogo (`pnpm --filter @dc/ui test:visual` pedirá `--update-snapshots` para Slider, `Checkbox/Switch`, `Select/Inline` y `Tabs/Vertical`).

## Dudas

- `loadLang` con el idioma nuevo y su reparto a las sesiones no está cableado (T5 no dejó cómo): anotado para T6.

## Para T6 y T9

- T6: sustituir `hydrateChatSettings` y `hydrateFightSettings` por el almacén (conviven con él en `main.tsx`), crear el `AudioManager` y pasarlo a `OptionsHost`, refinar `getContext` del despachador (`dialog`, `chatInput`, `codePad`, `fm`, pelea) y recargar `LangData` al cambiar `general.language`. El `Root` ya repinta el árbol, salvo componentes con `React.memo`.
- T9: `OptionsShortcutsTab` es de solo lectura; añadir grabación, conflictos (`validateBindings`) y restablecer. Las etiquetas `options.shortcuts.action.*` y `category.*` ya existen en es y fr.
