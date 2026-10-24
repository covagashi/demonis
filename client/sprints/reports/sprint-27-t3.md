# Sprint 27, T3: informe de logros en el núcleo

Estado: HECHO. Ejecutor: `s27_t3` (SONNET).

## Qué se hizo

Protocolo (`packages/protocol`):

- `src/util/javaUrl.ts`: `decodeJavaUrl` (`+` a espacio, luego `decodeURIComponent`; una secuencia `%` inválida deja el
  texto tal cual) y `encodeJavaUrlQuery` (`encodeURIComponent`). No existía nada equivalente del sprint 25 (los parsers de
  `hdv.ts` y `fm.ts` llaman a `decodeURIComponent` directamente). Se exportan desde `@dc/protocol`.
- `src/packets/achievements.ts`: parsers `demonis.achievementCount|List|Detail|Rewards|Pinned`, cada uno con comentario
  `AchievementRuntime.java:<línea>` y `source`. `ZHA|L2|` es prefijo propio (no hay entrada `ZHA|L`; `ZHA|L...` sale
  `unknown`). Registrados en `PACKET_TABLE` (`ACHIEVEMENT_ENTRIES`) y en la unión `ServerPacket`.
  - El bloque de categorías se decodifica entero (`%7E` y `%0A` incluidos) y después se trocea por `\n` y `~`.
  - Se usa `split("|")` de JS, que conserva los campos vacíos finales: `…|31|` (filtro sin resultados) da 11 campos y 0
    entradas; `ZHA|R|38||3;…` da resumen vacío.
  - Línea de objetivo que no casa con `^(.*) : (\d+) \/ (\d+)$` se guarda como `{ label: línea, value: 0, count: 0 }`.
- `src/emit/achievements.ts` y `out.demonis.achievementCommand(args: AchievementArgs): string`. Devuelve el texto del
  comando (`.succes …`), no la línea de red. `AchievementArgs` es una unión por `kind`: `open`, `list {page, category,
  filter, query?}`, `detail {id}`, `claim {id}`, `rewards`, `claimBatch {ids}`, `pinned {ids}`. Lanza `RangeError` si un
  número no es un entero seguro no negativo.

Núcleo (`packages/game-core`):

- `src/state/achievements.ts`: `AchievementsState`, `createAchievementsState`, `reduceAchievements`, `togglePinned`,
  `pinnedStore`. Enganchado en `DemonisState.achievements` (`state/types.ts`, `state/initial.ts`) y en el `reduce` raíz
  (después de `reduceFm`).
- `src/intents/achievements.ts` y siete intenciones nuevas registradas en `INTENT_REGISTRY` y `handleIntent`. Todas pasan
  por `runCommandIntent` (charset, longitud, canal `*`) y devuelven efectos `{ type: "command", text, key? }`.
- `src/selectors/achievements.ts`.
- `StoreKey` gana `"demonis.achievements"` en `apps/desktop/src/preload/api.ts`, `src/shared/ipc.ts`, el test de contrato
  del IPC y `docs/CONTRACTS.md` (C2 más fila del registro de cambios).

## Decisiones y desviaciones

- `AchievementsState` añade `disabled: boolean` (pedido por el orquestador para T6). Se pone a `true` cuando llega un
  `chat.server` (`cs…`) cuyo texto sin etiquetas contiene `El sistema de logros no está activado.` (Kotlin,
  `server/game/src/feature/achievements/AchievementRuntime.kt:235`) o `Le système de succès n'est pas activé.` (Java,
  `AchievementRuntime.java:189`). Vuelve a `false` con cualquier paquete `ZHA` del personaje de la sesión. No hay golden de ese
  aviso (T1 no lo grabó): el formato `cs<font…>texto</font>` es el de los demás avisos de `sendMessage` (`info/cs.jsonl`).
- `lastSummary` guarda el resumen de `ZHA|R`; un resumen vacío (`recompenses`) lo pone a `null`.
- `achievementsList.query` es opcional (ausente o vacío = sin búsqueda).
- `achievementPinnedRefresh` con `ids: []` no manda nada y deja `pinned = { entries: [] }` en local (el sprint pedía 1 a 3
  ids; 4 o más se rechazan con `invalid`). Útil para la UI al dejar de seguir el último logro.
- `achievementClaim` y `achievementClaimAll` se rechazan con `busy` en combate, en intercambio o en el mapa 13000
  (`AchievementRuntime.java:146`). `achievementClaimAll` con más de 256 ids da `limit`; sin ids o con ids no válidos, `invalid`.
  Los ids válidos son `[1-9][0-9]{0,8}` (`AchievementPresentation.java:21`).
- `charId` ajeno: el paquete se ignora sin tocar el estado. El spec hablaba de «registro de depuración»; no hay canal de
  registro en el reducer puro, así que solo se ignora.
- Limitación conocida de la cola de T2: si el usuario pide una lista (clave `ach.list`) y reclama en menos de 550 ms, la
  relista que encola `achievementClaim` sustituye a la pendiente en su posición (antes del `recuperer`), y el servidor termina
  respondiendo con la página 0 de Síntesis en vez de la vista pedida. Es raro (dos acciones en menos de 0,6 s) y no se
  corrigió porque exige cambiar la semántica de `key` de T2.
- Los snapshots `golden.test.ts.snap` (3 ficheros existentes con `ZHA|N` pasan de `unknown` a `demonis.achievementCount`, más 8
  snapshots nuevos de `demonis/achievements-*`) y `bot-enter.test.ts.snap` (campo `demonis.achievements` en el estado
  inicial) se regeneraron con `-u`. Solo cambian por esos motivos.
- Los goldens no necesitaron lista de cobertura: `fixtures/golden/**/*.jsonl` se recoge por glob y las líneas `out`
  (`BM*|.succes …|`) las reemite el caso genérico `out.chat.say`.

## Comandos y salida

```
pnpm install                                 # ok
pnpm exec vitest run --project protocol -u   # 41 ficheros, 863 tests; 8 snapshots escritos, 3 actualizados
pnpm exec vitest run --project game-core test/state/achievements   # 14 tests en verde
pnpm check                                   # biome, tsc, dependency-cruiser, knip y vitest: 342 ficheros, 2870 tests en verde
```

`pnpm check` falló una vez solo por el snapshot de `bot-enter` (campo nuevo del estado inicial); tras regenerarlo, verde.
Sin `.skip`, `.only` ni `@ts-ignore` nuevos. En el worktree se creó el enlace simbólico `client/assets-out` (no versionado, se
borra antes del commit).

## Tests (checks nombrados del sprint)

`packages/protocol/test/packets/demonis/achievements.test.ts`: `parses ZHA L2 with categories and seven entries` (línea real
del golden `achievements-open`), `parses ZHA D objectives`, `parses ZHA R summary and empty list`, `decodeJavaUrl keeps
encoded plus`; además `ZHA N`, `ZHA P`, L2 con búsqueda y sin entradas, líneas mal formadas, prioridad de `ZHA|L2|` y
`out.demonis.achievementCommand`.

`packages/game-core/test/state/achievements.test.ts`: `ignores ZHA for another character`, `claim requeues current list`,
`claim all splits into 200 char commands`, `togglePinned caps at three`; además estado completo, aviso de desactivado,
rangos, `busy`, `pinnedStore` (por servidor y personaje, saneado, escrituras concurrentes) y selectores.

Golden `demonis/achievements-*`: pasa en el test golden del protocolo (sin malformados, sin `unknown` en prefijos
registrados, reemisión byte a byte de los `BM*|.succes …|`).

## Pendiente

- Nada de T3. Los pendientes de captura con el Flash (`recuperer` frente a `récupérer`, `|` final) siguen siendo los de T1.
- T6 necesita un hook para leer una sesión por `sessionId` (en `@dc/ui` solo existen `useActiveSession` y `useActiveSessionDo`, que leen la sesión activa).
