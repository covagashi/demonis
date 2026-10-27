# Sprint 30, T9: pestaña Atajos y traducciones

Fecha: 27-oct-2026. Ejecutor: `s30_t9` (Sonnet). Estado: HECHO.

## Qué se hizo

- Pestaña «Atajos» (`packages/ui/src/panels/options/OptionsShortcutsTab.tsx`, estilos en `OptionsWindow.module.css`): buscador de 240 (por nombre de acción o por texto del atajo), cabecera Acción / Principal / Alternativo, grupos por categoría con cabecera de 28 en `--c-parch-400`, filas de 36 con botones «Principal» y «Alternativo» de 140 que muestran `formatBinding`, candado y botones deshabilitados en las acciones fijas (`escape`, `acceptDialog`, `chatSend`).
- Grabación: un `keydown` en captura sobre `window` con `stopImmediatePropagation`. `Esc` solo cancela, `Retroceso` solo borra; un modificador suelto se ignora y se sigue esperando. La combinación se valida con `validateBindings` sobre el conjunto completo y se filtran los conflictos que afectan a la acción y a esa combinación. Con conflicto sale un aviso `role="alert"` en `--c-danger` con la acción que choca y «Reemplazar» (quita la combinación a la otra acción) y «Cancelar». «Reemplazar» solo se ofrece si la otra es una acción del registro no fija; si choca con un atajo de Héroes o con `Alt+H`, solo «Cancelar».
- Sección de solo lectura «Héroes» con `Alt+H` y los atajos de `heroes.controls` (los de fábrica si no hay `HeroesHost`) y el botón «Editar en el panel Héroes», que cierra Opciones y abre el panel. El pie de la ventana pasa a «Restablecer atajos» en esta pestaña (`resetSettings("shortcuts")`). `OptionsWindow` recibe `heroesControls` y `onEditHeroes`, y busca `navigator.keyboard.getLayoutMap()` para las etiquetas de teclas físicas.
- Suspensión durante la grabación: bandera de módulo `setShortcutRecording` / `isShortcutRecording` (`packages/ui/src/shortcuts/recording.ts`, exportada por `@dc/ui`). El despachador (`ShortcutDispatcher.ts`) no actúa mientras está activa; `HeroesHost` pasa a `useHeroShortcuts` una `suspended` que es `recording || isShortcutRecording()` (la `recording` propia del panel Héroes sigue funcionando). `useHeroesPanel()` devuelve además `controls`; `OptionsHost` los pasa a la ventana.
- Traducciones: `es.json` revisado entero (se leyeron las 2030 claves; correcciones: «Toca un objeto» pasa a «Selecciona un objeto», nota y cabecera de la pestaña Atajos, 14 claves nuevas). `fr.json` completo (de 174 a 2030 claves, mismos parámetros `{x}` que el español, comprobado por script). `lang-overrides/es.json` con 60 claves (ver Desviaciones).
- Claves nuevas `options.shortcuts.*` (buscador, grabación, fija, vacío, conflicto, reemplazar, cancelar, sección Héroes) y `options.reset.shortcuts`, en es y fr.

## Comandos y salida

- `pnpm exec vitest run packages/ui/test/options apps/desktop/test/shortcuts`: verde. Los cuatro checks nombrados en `packages/ui/test/options/ShortcutsTab.test.tsx`: `ShortcutsTab records binding and saves`, `ShortcutsTab shows clash and replaces`, `ShortcutsTab fixed action locked`, `ShortcutsTab heroes section read only`; además `Escape cancels the recording`, `clash with a heroes shortcut only offers cancel`, `search filters the list and reset restores defaults` y `dispatcher: does not act while a shortcut is being recorded`.
- `pnpm check` (tras `git merge main`, que trajo T6a): biome (solo avisos), check-tokens, `fr: 2030/2030 claves`, `check-i18n: ok`, tsc, depcruise, knip y vitest: 417 ficheros, 3444 tests en verde.
- `pnpm --filter @dc/desktop exec electron-vite build`, luego `xvfb-run -a pnpm exec playwright test --project=ui sprint30-options -g shortcuts --update-snapshots` (solo la nueva) y después sin `--update-snapshots`: 4 pasan (general, sonido, combate y atajos).
- `pnpm --filter @dc/ui test:visual`: 7 historias nuevas sin baseline (`Slider` x4, `Checkbox/Switch`, `Select/Inline`, `Tabs/Vertical`) y 8 diferencias en `hud--chat--*` (collapsed, empty, filtered, normal, offline, partial-filter, search, send-error). Solo se generaron las 7 nuevas con `-g`; las de `hud--chat` no se tocan (ver Dudas).

## Captura

`apps/desktop/e2e/visual/sprint30-options.spec.ts-snapshots/sprint30-options-shortcuts-ui-linux.png`. Ventana Opciones con «Atajos» activa (madera) y el título de sección; arriba el campo de búsqueda con la nota a su derecha, la cabecera de columnas y el grupo «Otros» con filas alternas: «Cerrar la ventana o cancelar» y «Aceptar el diálogo» con candado y botones atenuados («Esc», «Intro»), «A», «Z», «E», «Mayús+D» y «Ctrl+F» en botones blancos, «Sin atajo» en gris en la columna Alternativo; empieza el grupo «Chat» y hay scroll interno. El pie dice «Restablecer atajos». La maqueta `30-opciones.webp` solo enseña la pestaña General, así que la comparación es de estilo: mismas filas de pergamino, navegación de madera y pie. Diferencias: la maqueta no tiene pestaña Atajos con buscador; el campo de búsqueda sale más alto que el resto de controles (el `TextField` por defecto).

## Desviaciones y decisiones

- `lang-overrides/es.json`: en `assets-out/lang/es/lang.json` no queda ninguna clave `INFOS_*` ni `ERROR_*` en francés salvo `ERROR_265` e `INFOS_206` (ya cubiertas), y las 29 claves de `sprint-30-t5-freq.md` ya están en español. Las 60 claves son las 29 frecuentes, las 6 que ya había (`ERROR_265`, `ERROR_ACTION_IMPOSSIBLE_SPELL_NOT_OWNED`, `ERROR_BUY_VIP`, `ERROR_BUY_WITH_OGRINES`, `ERROR_NO_PORT_AVAILABLE_BEYOND_1024`, `INFOS_206`) y 25 `INFOS_*` / `ERROR_*` de uso frecuente (ganancias y pérdidas de puntos, oficios, inventario lleno, mercante), con erratas y registro corregidos y `%1`, `%2`, `<b>` y `{~ps}` intactos. Se quitó la clave `ERROR_1` del ejemplo de T5: en el lang es un fragmento («No cumples los requisitos para») que se completa con otro texto, y sustituirlo por una frase entera lo habría roto. `INFOS_8` conserva la macro `{~ps}` en vez del plural fijo.
- Tres cadenas del español con `...` (`panels.shop.loading`, `panels.storage.loading`, `panels.storage.loadingChest`) siguen así porque sus tests las comprueban con tres puntos.
- El conflicto con una acción fija no puede darse por teclado: `Esc` sola cancela la grabación y `Enter` no solapa de contexto con las acciones del mundo; el caso se prueba con un atajo de Héroes (`Alt+2`).
- `useHeroesPanel()` ampliado con `controls` (cambio mínimo en `HeroesHost.tsx`).

## Dudas

- Las 8 historias `hud--chat--*` del catálogo difieren de su baseline tras el merge con T6a (cambia la opacidad del chat). Hay que decidir si T6a regenera esas baselines.
- Mientras se graba, `Esc` cancela la grabación pero la ventana Opciones sigue abierta (la pulsación no llega al `WindowManager`); una segunda `Esc` la cierra.
