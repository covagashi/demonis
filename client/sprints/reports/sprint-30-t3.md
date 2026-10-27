# Sprint 30, T3: almacén de ajustes y hooks

Fecha: 27-oct-2026. Ejecutor: `s30_t3` (Sonnet). Estado: HECHO.

## Qué se hizo

- `packages/game-core/src/settings/`: `schema.ts` (`SettingsV1`, `DEFAULT_SETTINGS`, `SCALAR_CHECKS`, `SettingPath`, `SettingValue`), `parse.ts` (`parseSettings`) e
  `index.ts`. Exportado desde `@dc/game-core`.
- `packages/ui/src/settings/`: `store.ts` (`createSettingsStore`) y `useSettings.ts` (`installSettingsStore`, `useSettings`, `useSetting`, `useSettingsStatus`,
  `setSetting`). Exportado desde `@dc/ui`.
- `docs/CONTRACTS.md`: «Ampliaciones (sprint 30, T3: ajustes)» en C2, C4 y C8, y una fila en el registro de ampliaciones.
- Tests: `packages/game-core/test/settings/parse.test.ts`, `packages/ui/test/settings/{store,useSettings,global}.test.ts(x)`. Los seis checks nombrados existen con su nombre
  exacto (`parseSettings: migrates sprint 16 and 18 keys` también).

## Comandos y salida

- `pnpm exec vitest run packages/game-core/test/settings packages/ui/test/settings`: 4 ficheros, 21 tests en verde.
- `pnpm check` desde `client`: biome, tsc, depcruise, knip y vitest en verde (402 ficheros, 3357 tests). Una primera pasada dio 3 timeouts de 5 s en tests ajenos (HdvWindow, AchievementsWindow) por carga de la máquina; sueltos y en la segunda pasada pasan.

## Desviaciones y decisiones

- `SettingsV1` es el blob entero: incluye `rememberedAccount: string | null` (defecto `null`), `chat.generalWarned`, `chat.opacity` (20 a 100, defecto 70) y
  `combat.selfCastKey`. La migración de las claves de los sprints 16 y 18 solo rellena claves nuevas ausentes, así que un `fight` o `chat.showTime` viejo que siga en el
  fichero no pisa nunca un valor ya guardado en el esquema nuevo.
- `SelfCastKey` se reutiliza de `fight/settings.ts` (misma unión).
- El fichero corrupto no se ve en `get` (devuelve `undefined`, igual que un fichero vacío), solo en `set` (`"corrupt"`). Por eso `corrupt` se activa al primer intento de
  escritura (o si `get` lanza `"corrupt"`). Hasta entonces los cambios quedan en memoria; después no se escribe nada más.
- Escritura: relee el blob, hace `{ ...blob, ...ajustes }` y conserva el `rememberedAccount` que haya en disco. Se deja el `fight` antiguo en el fichero (inofensivo).
- `set` antes de `load` se rechaza con `"not loaded"` (evita escribir defectos sobre un fichero aún sin leer). Una ruta desconocida da `"unknown path"`.
  Las rutas válidas son `seccion.clave`, `shortcuts`, `shortcuts.<acción>` y `rememberedAccount`.
- Un valor igual al actual no emite ni programa escritura.
- Añadido `useSettingsStatus()` (no pedido) para el aviso de fichero corrupto de la pestaña General (T7) y `flush()` en el almacén para el cierre de la app y los tests.
- `parseSettings` no informa de las claves desconocidas; un conflicto entre atajos no es error.

## Dudas

- Nadie monta aún `installSettingsStore` ni llama a `load()`: lo hará T6 (o T7) en el arranque del renderer con `createSettingsStore(window.dc, systemClock)`.
  El despachador de atajos de T4 puede tomar `getShortcuts: () => store.get().shortcuts`.

## Para T6

- `apps/desktop/src/renderer/hud/chatSettings.ts` y `apps/desktop/src/renderer/hud/fightSettings.ts` (con `packages/game-core/src/fight/settings.ts`) siguen sin tocar y
  escriben `settings.chat = { generalWarned, showTime }` y `settings.fight` directamente. Hay que sustituirlos por `useSetting("chat.timestamps")`,
  `useSetting("chat.generalWarned")`, `useSetting("combat.*")` y `setSetting`. Mientras convivan, el almacén nuevo sobrescribe `chat` entero al escribir (pierde `showTime`,
  ya migrado a `timestamps`) y el `fight` viejo se ignora si ya existe la clave nueva equivalente.
- `shell/settings.ts` (`rememberedAccount`) puede seguir como está: el almacén lo conserva. Si se quiere unificar, `setSetting("rememberedAccount", …)` es válido.
- Montar `installSettingsStore(store)` y `await store.load()` antes de renderizar los consumidores.
