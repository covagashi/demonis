# Sprint 30, T5: motor i18n, francés y comprobador

Fecha: 27-oct-2026. Ejecutor: `s30_t5` (Sonnet). Estado: HECHO.

## Qué se hizo

- Motor (`packages/ui/src/i18n/index.ts`): `t(key, params)` con plurales `_one`/`_other` elegidos con `Intl.PluralRules` del idioma activo y `params.count`; respaldo idioma activo, `es`, la propia clave (`console.warn` solo en desarrollo, una vez por clave). `setLanguage`, `getLanguage`, `useLanguage()` (`useSyncExternalStore`) y `LANGUAGES`.
- `i18n/format.ts`: `formatNumber` (U+202F; movida desde `src/format.ts`, que la reexporta junto con `NUMBER_LOCALE`, sin duplicar) y `formatDate` (`Intl.DateTimeFormat(lang)`). Todo exportado por `@dc/ui`; ampliación de C8 documentada en `docs/CONTRACTS.md` («Ampliaciones (sprint 30, T5: i18n)»).
- `fr.json`: 72 claves traducidas (botones, login, personajes, menú del HUD, inventario, pestañas de Opciones, superposición del mundo). T9 completa el 100 %.
- Carga de `LangData` (`apps/desktop/src/renderer/session/lang.ts`): una familia que falta en el idioma pedido se toma de `fr`; si tampoco está, aviso y se omite. `lang-overrides/<idioma>.json` se fusiona sobre la familia `lang` (`getLangOverrides` de `@dc/ui`, o un parámetro `overrides` para tests). `lang-overrides/es.json` trae 10 claves de ejemplo (`ERROR_*`, `INFOS_*`).
- `packages/ui/scripts/check-i18n.ts`, añadido a `pnpm check` tras `check-tokens` (también como `pnpm --filter @dc/ui check-i18n`): comprobaciones (a) a (e) del spec. Claves dinámicas: la cabecera de cualquier plantilla `a.b.${x}` se toma como prefijo; otras construcciones con `// i18n-dynamic: <prefijo>` o en la lista `DYNAMIC_PREFIXES` del script. Se ignoran `*.test.*`, `*.stories.tsx` y `.d.ts`.
- `i18n:freq` (`packages/ui/scripts/i18n-freq.ts`): salida en `sprints/reports/sprint-30-t5-freq.md`.

## Resultados

- `pnpm check` en verde. Línea del comprobador: `fr: 72/1914 claves`, `i18n-ignore: 1; ficheros con literales JSX: 0 (umbral 0)`, `check-i18n: ok`. Vitest: 392 ficheros, 3310 tests.
- Tests nuevos con los nombres exactos: `t: plural one and other in es`, `t: falls back to es when fr misses`, `formatNumber: thin space thousands`, `lang loader falls back to fr family`, `lang overrides replace lang keys`, `check-i18n: flags literal JSX text` (más otros del mismo comprobador). En `packages/ui/test/i18n/` y `apps/desktop/test/renderer/lang.test.ts`.
- Literales JSX corregidos: 12 nodos de texto en 3 ficheros (`WorldOverlay.tsx`: 4 textos movidos a `t()` con claves `world.overlay.*`; `PerfBadge.tsx`: insignia de depuración pasada a plantillas, sin traducir; `MountPanel.tsx`: «OK» con `{/* i18n-ignore */}`). Quedan 0. No hizo falta `--max-literals` (queda disponible, umbral por defecto 0).
- `i18n:freq`: los goldens y escenarios (166 ficheros) solo traen 29 claves `Im` distintas (118 mensajes), no 60. El informe lista las 29.

## Desviaciones y decisiones

- Al activar (b) aparecieron 17 claves de `es.json` sin uso en ninguna parte (`shell.noAssets`, `servers.level`, `servers.select`, `create.noAssets`, `fight.result.table`, `fight.options.{button,creatures,compactResult}`, `inventory.loading`, `mount.rename.cancel`, `park.action.fromCertificate`, `park.close`, `panels.spells.downgradeRefund`, `panels.storage.hint`, `panels.achievements.{loading,level,rewards.select}`). Se eliminaron de `es.json` (siguen en el historial de git). Si T6 a T8 necesitan alguna (p. ej. `fight.options.*` para la pestaña Combate), hay que recuperarla.
- Las claves `options.title` y `options.tab.{general,display,combat,chat,audio,shortcuts,language}` se añadieron a `es.json` y `fr.json` sin uso aún (las montará T6). Para que (b) no falle, `options.` está en `DYNAMIC_PREFIXES`; T6 debe quitarlo cuando use las claves con `t()` y ajustar los nombres si cambia el esquema. Las pestañas pedidas «Graphismes» y «Son» corresponden a `display` y `audio`.
- Los tests del cargador de lang están en `apps/desktop/test/renderer/lang.test.ts` y no en `packages/ui/test/i18n/`: `@dc/ui` no puede importar de `apps/desktop` (dependency-cruiser).
- Un literal de texto del código que coincida exactamente con una clave cuenta como uso (tablas de claves pasadas luego a `t(variable)`), y `<clave>_one`/`<clave>_other` cuentan como usadas si lo está `<clave>`.
- (d) solo mira nodos de texto JSX y `{"literal"}` hijos de elementos, no atributos (`aria-label`, `title`), como pide el spec.

## Para T6/T7 (montaje)

- La raíz de la app (`AppShell`) debe llamar a `useLanguage()` para que todo se repinte al cambiar de idioma; los componentes no necesitan cambios.
- Al cambiar de idioma hay que volver a llamar a `loadLang(assetsBaseUrl, idioma, familias)` y pasar el nuevo `LangData` a las sesiones (no está cableado: `main.tsx` sigue cargando `es`).
- T9: entrada en `sprints/reports/sprint-30-t5-freq.md`; completar `fr.json` hasta `fr: M/M claves` y ampliar `lang-overrides/es.json`.

## Comandos

```
cd client
pnpm exec vitest run packages/ui/test/i18n apps/desktop/test/renderer/lang.test.ts   # 9 tests en verde (antes de añadir los del comprobador)
pnpm --filter @dc/ui i18n:freq     # i18n:freq: 29 claves
pnpm check                         # fr: 72/1914 claves; check-i18n: ok; 392 ficheros, 3310 tests
```
