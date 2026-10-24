# Sprint 28, T2: doble clase y Prestigio en el núcleo

Fecha: 24-oct-2026. Ejecutor: `s28_t2` (Sonnet). Estado: HECHO.

## Qué se hizo

- Protocolo (`packages/protocol`):
  - `src/packets/demonis/dualClass.ts`: `demonis.dualClass` (`YDC|`), fuente `game/GameClient.java:512-535`.
  - `src/packets/demonis/prestige.ts`: `demonis.prestigeState` (`ZPR|S|`) y `demonis.prestigeCatalog` (`ZPR|C|`), fuente
    `feature/prestige/PrestigeRuntime.java:41-42`. Nombre decodificado con `decodeJavaUrl` (`+` como espacio); XP con `int`
    (entero seguro o `malformed`).
  - Emisores en `out.demonis`: `dualClassQuery()` (`YDQ`), `dualClassChoose(id)` (`YDS|<id>`), `dualClassRemove()` (`YDR`),
    `prestige(open)` (`YPR|OPEN` / `YPR|STATE`).
  - Registro (`registry.ts`) e índice (`index.ts`): solo se añadió lo propio.
- Núcleo (`packages/game-core`):
  - `state/dualClass.ts` (`DualClassState`, `reduceDualClass`), `state/prestige.ts` (`PrestigeState`, `reducePrestige`), ambos en
    `DemonisState` (`dualClass`, `prestige`, `null` hasta el primer paquete) y encadenados en `reduce.ts`.
  - `intents/dualClass.ts` (`dualClassQuery`, `dualClassChoose`, `dualClassRemove`) e `intents/prestige.ts` (`prestigeOpen`,
    `prestigeRefresh`).
  - `session/spacedSend.ts` (`SpacedSender`) y efecto nuevo `sendSpaced` (`autoReplies.ts`), ejecutado en `createSession.ts`.
  - `selectXpBar` en `selectors/hud.ts`; `selectCharacterSheet` (Características) y `ActiveHud`/`Banner` (banner) pasan a usarlo.
  - `heroes/events.ts`: el evento `prestige` sale de `demonis.prestige?.rank`.
- Snapshots: `golden.test.ts.snap` regenerado con `-u` (los tres goldens propios sin `unknown`; los `item/quickset-*` quedan como
  `unknown`, esperado; también pasan a parsearse los `ZPR|S` de otros goldens, como `achievements-claim`) y
  `bot-enter.test.ts.snap` (+`dualClass: null`, `prestige: null`).

## Test primero (salida en rojo)

Antes de implementar, `test/state/prestige.test.ts` solo con `selectXpBar` y el espaciado:

```
pnpm exec vitest run packages/game-core/test/state/prestige.test.ts
 FAIL  |game-core| test/state/prestige.test.ts [ packages/game-core/test/state/prestige.test.ts ]
Error: Cannot find module '../../src/session/spacedSend' imported from '.../test/state/prestige.test.ts'
 Test Files  1 failed (1)
      Tests  no tests
```

Tras implementar: `test/state/prestige.test.ts (9 tests)` en verde.

## Decisiones y desviaciones

- **Espaciado de 350 ms**: las intenciones son puras, así que devuelven el efecto `{ type: "sendSpaced", key: "prestige", line,
  gapMs: 350, weak? }` y el runtime lo manda con `SpacedSender` y el `Clock` de la sesión. `prestigeRefresh` es `weak`: no
  sustituye a un `prestigeOpen` pendiente (si no, se perdería el catálogo). El espaciado cuenta desde el último envío real.
- **`ZPR|C` sintético**: el servidor real manda la clave cosmética vacía. El check `parses ZPR C tiers with plus encoded key` usa
  una línea derivada de la real con `Corona+de+oro%2B` (resultado `Corona de oro+`); las dos primeras filas reales también se
  comprueban.
- **`ZPR|C` antes de `ZPR|S`** se descarta (no hay `PrestigeState` donde guardar `tiers`); el servidor manda siempre el estado
  primero (golden `prestige-open`). Un paquete de otro `charId` no cambia nada.
- **Reinicio por `ASK`** (`char.selected`): `dualClass` y `prestige` vuelven a `null` al elegir personaje.
- **Heroes**: el escenario `ui-pregame` trae un `ZPR|S` antes del mapa, así que ahora emite `character`, `prestige` (rango 0),
  `world`. Se actualizó ese test (`events.test.ts`) y el de `prestige` ya no usa un número suelto sino `PrestigeState`.
- **Rechazos de doble clase**: `error` se rellena con el `cs` de rechazo (texto sin etiquetas) solo con una petición pendiente y si
  empieza por «Doble clase», «Clase doble» o «Double classe» y no es la confirmación («Double classe active» / «supprimee»).
  Golden real: `Doble clase : ya hay una clase secundaria definida.`
- Las rutas `archivo:línea` del sprint (`GameClient.java:468-522`) están desplazadas en el Java 1.8.102 actual; se citan las reales.
- Sin test de sesión de extremo a extremo del efecto `sendSpaced` (cubierto por `SpacedSender` con reloj falso y por el test de la
  intención). Los tests de UI de color dorado y tooltip son de T7.
- Conflictos probables con T3: `reduce.ts` (cadena de reducers), `types.ts`/`initial.ts` (`DemonisState`/estado), `index.ts` de
  `game-core` y `protocol`, `registry.ts` y los dos `.snap`.

## Comandos

```
cd client && pnpm install
pnpm exec vitest run packages/protocol/test/golden -u     # solo se conservó golden.test.ts.snap
pnpm exec vitest run packages/game-core/test/scenarios -u # solo se conservó bot-enter.test.ts.snap
pnpm check   # 355 ficheros de test, 2979 tests en verde (con assets-out enlazado)
```

`pnpm check`: 355 passed. Avisos de Biome ajenos (CSS `noDescendingSpecificity`). `test:golden` (cobertura) sigue fallando por `AlE`,
ajeno y excluido de `pnpm check`.

## API para la UI

Ver el mensaje de entrega del ejecutor (estado, intenciones y selectores). Resumen:

- `state.demonis.dualClass: DualClassState | null` con `{ primary, secondary, allowed, pending: "choose"|"remove"|null, error: string|null }`.
- `state.demonis.prestige: PrestigeState | null` con `{ rank, max, xp, needed, remaining, percent /*0..10000*/, enabled, bonus, next,
  tiers: PrestigeTier[] | null }`.
- Intenciones: `dualClassQuery`, `dualClassChoose { classId }`, `dualClassRemove`, `prestigeOpen`, `prestigeRefresh`.
  Rechazos: `phase`, `fight`, `unavailable`, `busy`, `invalid`.
- `selectXpBar(state)` y `selectCharacterSheet(...).xp.{progress, mode, rank}`; `Banner.xp.{mode?, rank?}`.
