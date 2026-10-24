# Sprint 26, T4 y T5: estado, intenciones, serie y selector del taller moderno

Estado: HECHO. Ejecutor: SONNET (s26_t4t5). Fecha: 24-oct-2026.

## Entregables

| Ruta | Contenido |
|---|---|
| `packages/game-core/src/state/fm.ts` | `FmState`, `reduceFm`, tabla de talleres `FM_WORKSHOP_TYPES`, plazos, constantes de avisos, `fmJobId`/`fmJobLevel` |
| `packages/game-core/src/intents/fm.ts` | Intenciones `fm*` (registradas en `intents/index.ts`, tipos en `intents/types.ts`) |
| `packages/game-core/src/fm/series.ts` | `nextFmStep` (pura) y `attachFmSeriesDriver(session, clock, { active? })` |
| `packages/game-core/src/selectors/fm.ts` | `selectFmView(state, lang, text?)`, `FM_TEXTS`, tipos `FmView*` |
| `packages/ui/src/i18n/es.json` | Claves `fm.*` del historial; `packages/ui/test/fm/texts.test.ts` comprueba que `FM_TEXTS` coincide |
| `fixtures/scenarios/sprint26-fm.jsonl` | Escenario de réplica (160 registros) |
| `docs/CONTRACTS.md` | «Ampliaciones (sprint 26)» en C4 y fila en el registro |
| Tests | `test/state/fm.test.ts` (26), `test/fm/series.test.ts` (10), `test/selectors/fm.test.ts` (13), más `test/fm/fmHelpers.ts` |

Enganche: `SessionState.demonis.fm: FmState | null` (`state/types.ts`, `state/initial.ts`); `reduce.ts` aplica `reduceFm` antes de `reduceCraftAndHarvest`.

## Comandos

- `pnpm exec vitest run --project game-core packages/game-core/test/state/fm.test.ts packages/game-core/test/fm packages/game-core/test/selectors/fm.test.ts`: verde.
- `pnpm check` (en `client/`): exit 0; 336 ficheros, 2777 tests. Con `assets-out` enlazado sin versionar.
- Todos los checks nombrados de T4 y T5 existen con su nombre exacto (16 de T4 en `state/fm.test.ts` y `fm/series.test.ts`, 5 de T5 en `selectors/fm.test.ts`).

## Correcciones de T1 aplicadas (desviaciones del texto del sprint)

1. **`seq` sale siempre del `ready`.** `FmState.seq` es el último recibido; `fmAttempt` manda `seq + 1`. Test: `fmAttempt uses last seq plus one` parte de un `ready` con `seq: 7`. No hay ningún `0` supuesto: `createFmState` empieza en 0 solo hasta el primer `ready`, y `fmAttempt` exige `phase: "ready"`.
2. **Avisos traducidos.** `FM_EXHAUSTED_NOTICES` guarda los dos textos con su fuente (`ModernFmRuntime.java:74`, francés, y `server/game/src/feature/maging/ModernFmRuntime.kt:125`, español); `isFmExhaustedNotice` compara por los dos primeros términos («Rune épuisée» o «Runa agotada»). Cualquier otro `refused` se trata solo por `status` (`stopReason: "refused"`).
3. **`fmToNative`** manda `YFM|X|<s>` y pone `phase: "native"` en el mismo intercambio (sesión a `null`; sin sesión no manda nada). **`fmToModern`** se rechaza con `nativeBusy` si el `CraftState` tiene ingredientes, `repeat` o `pendingRepeat`; si no, manda `YFM|S` y pasa a `phase: "opening"` (la ventana moderna vuelve con esqueleto y el `ready` fija token y `seq`). La limpieza de la mesa nativa la hace T7 con `removeIngredient`.
4. **`fmClose`** manda `YFM|X|<s>` y después `EV` (`out.exchange.leave()`), no pasa por la intención `leaveExchange`. Sin sesión, solo `EV`. Deja `phase: "opening"`, `session: null` y detiene la serie con `closed`; el `EV` del servidor borra `fm`.
5. **El taller nativo no reacciona mientras `phase !== "native"`.** `state/craft.ts` ignora `exchange.localMove`, `exchange.distantMove`, `job.craftResult` y `job.craftRepeat` si hay `fm` fuera de `native`. El `CraftState` sigue creándose con el `ECK3` (T7 decide la visibilidad por `phase`); su mesa queda intacta, lo que además hace fiable la comprobación `nativeBusy`. Test: `native packets of an attempt leave the native craft untouched while modern`. Los tests del sprint 24 no se tocan (ninguno usa una skill de forjamagia).

## Otras decisiones y desviaciones

- **Aceptación de respuestas por `seq`, no solo por `pending`.** Un `confirmed` se acepta si `packet.seq > fm.seq` (y no hay `uncertain` ni `native`); un `seq` ya visto es la copia reenviada y se ignora. Un `refused` es respuesta a un intento si hay `pending` o su `seq` es nuevo; si no y hay una lectura pendiente, es respuesta a `YFM|S` y bloquea (`refusedLocked`); si no, se ignora. Así la réplica (que reproduce respuestas sin que el cliente las haya pedido en ese instante) funciona, y los duplicados no cuentan dos veces. El texto del sprint no exigía esto; el cambio de selección usa `before.guid` (no el `pending`) para decidir si mueve la selección: si el jugador eligió otro objeto mientras tanto, se respeta (`confirmed keeps a selection changed while the attempt was in flight`).
- **`refusedLocked`** (el sprint lo nombra sin definirlo): `refused` sin sesión (`{schema, owner, status, notice}`) o respuesta `refused` a un `YFM|S`. Solo `fmRead` lo saca. Un `refused` con sesión a un intento vuelve a `ready`.
- **`ready` ignorado** en `attempting`, `uncertain` y `native` (ecos). `uncertain` es pegajoso: solo cerrar y reabrir el taller lo levanta (trampa «`unsafe` no se arregla con `S`»).
- **Campos añadidos a `FmState`** (el sprint daba una lista cerrada): `historyTotal` (da `id` estable a cada entrada del historial al recortar a 200), `readPending { sentAt, resent }` (reenvío único de `YFM|S` a 1 s) y, en `pending`, `objectGuid`, `runeTemplate` y `signatureGuid` (permiten reenviar el mismo `C` aunque cambie la selección).
- **Intenciones extra de uso interno del conductor**: `fmResend`, `fmReadResend` y `fmTimeout`. `fmSeriesStop` acepta un `reason` (por defecto `user`; el conductor usa `session`, `exhausted`, `selection`, `uncertain`).
- **`nextFmStep`** añade el tipo `readResend` a los tres del sprint. El agotamiento y el cambio de selección los detiene el reducer, no el conductor (`series stops on exhausted after last rune`: detiene antes de enviar la runa agotada, sin gastar un `seq`).
- **`fmSelectEffect`** suelta la runa elegida si pertenece a otro efecto (si no, «Fusionar» usaría una runa que no corresponde a la fila resaltada); `fmSelectRune` fija además `effectId` (el de `runes[].effect` o, si falta, el de la tabla estática). Cambiar a lo ya elegido no detiene la serie.
- **`fmSelectSignature`** exige nivel de oficio ≥ 100 (`jobLevel`; sin lang o sin oficio se rechaza igual), una Runa de Signature 7508 sin equipar en el inventario (`notFound`) y se anula si desaparece del inventario (la firma se consume en cada intento: una serie con firma para tras el primero con `selection`).
- **`selectFmView`** recibe un tercer parámetro `text` (función de traducción) porque `game-core` no puede importar la UI; el valor por defecto es `FM_TEXTS`, copia exacta de las claves `fm.*` de `es.json` (test en `packages/ui`). Campos añadidos a los del sprint: `rows[].selected`, `signature.selected`, `runesGrid[].{iconRef,effectId}`, `seriesDone`, `seriesStopReason`, `canModern`. `iconRef` es la plantilla del objeto (el inventario la pasa a `iconFor`). `equipmentGrid` omite los guid que el inventario no conoce. `history` va en orden cronológico (la UI la invierte).
- **Snapshot existente actualizado**: `test/scenarios/__snapshots__/bot-enter.test.ts.snap` gana `"fm": null` en `demonis` (único cambio, por la nueva clave del estado).

## Escenario `sprint26-fm.jsonl`

Construido con un script de un solo uso (no versionado) a partir de `sprint25-hdv.jsonl` (registros 1 a 98, hasta el `As` con 84 436 kamas) y los goldens reales:

- t=1000: `JS|62;164…` y `JX|62;10;…` (oficio nivel 10) y `OAKO` de la bolsa de T1 (cinturón 569096 plantilla 8124, pila de 2 cinturones fijos 569101, cinturón del aventurero 512235 plantilla 2477 con efectos mínimos inventados, Runa Cha, Pa Cha, Fo y la firma 7508). Sintético: el servidor mandó esto en otra captura.
- t=1100 a 1207: `ECK3|3;164`, `GDF` y `YFM|S` / `ready` de `golden/fm/open.jsonl` (verbatim).
- t=20000: `attempt-once.jsonl` (SC con Runa Cha, `seq` 1, verbatim).
- t=40000: `series.jsonl` con los `seq` 5 y 6 renumerados a 2 y 3 (SN y EC con Runa Pa Cha); el `refused` «Runa agotada» (`seq` 7) se omite porque el cliente lo evita.
- t=70000: `uncertain` sintético con el aviso del Kotlin (`ModernFmRuntime.kt:109`).

Notas para T6: el reducer acepta cada `confirmed` por su `seq`; con el taller listo y sin intentos en vuelo, la prueba solo debe elegir objeto y runa. Las capturas `ready` (antes de t=20000), `history` (tras t=20000/40000), `series` (con `fmSeriesStart` iniciado antes de t=40000: la renumeración deja `seq` 2 y 3 consecutivos tras el 1) y `uncertain` (t=70000) caben en esa línea de tiempo. La firma queda deshabilitada (oficio 10).

## API pública para la UI

Intenciones (`session.do`), con los motivos de rechazo locales:

| Intención | Envía | Rechazos |
|---|---|---|
| `{ type:"fmRead" }` | `YFM|S` | `noWorkshop`, `busy`, `uncertain`, `locked` (nativo), `tooFast` (< 300 ms) |
| `{ type:"fmSelectObject", guid }` | nada | `noWorkshop`, `uncertain`, `locked`, `notFound` (no está en `equipment`) |
| `{ type:"fmSelectRune", template }` | nada | ídem, `notFound` (runa fuera de la tabla) |
| `{ type:"fmSelectEffect", effectId }` | nada | ídem, `invalid` |
| `{ type:"fmSelectSignature", guid \| null }` | nada | ídem, `jobLevel`, `notFound` |
| `{ type:"fmAttempt" }` | `YFM|C|<s>|<seq+1>|<obj>|<runa>|<firma o 0>` | `noWorkshop`, `uncertain`, `busy`, `selection`, `exhausted` |
| `{ type:"fmSeriesStart" }` | igual que `fmAttempt` y activa la serie | los mismos |
| `{ type:"fmSeriesStop" }` | nada | `noWorkshop` |
| `{ type:"fmToNative" }` | `YFM|X|<s>` | `noWorkshop`, `locked` (`attempting` o `uncertain`), `invalid` (ya nativo) |
| `{ type:"fmToModern" }` | `YFM|S` | `noWorkshop`, `invalid` (no nativo), `nativeBusy`, `tooFast` |
| `{ type:"fmClose" }` | `YFM|X|<s>` y `EV` | `noWorkshop` |
| `{ type:"fmClearHistory" }` | nada | `noWorkshop` |

Hace falta `attachFmSeriesDriver(session, clock)` por sesión (la serie, los reenvíos y el tiempo de espera dependen de él) y llamar a `driver.setActive(false/true)` desde el host de Héroes cuando cambie `activeId`. La primera lectura (`fmRead`) la lanza la UI al ver `phase: "opening"` (el conductor solo reenvía una vez a 1 s).

`selectFmView(state, lang, text?) -> FmView | null`:

```
{ jobName, jobLevel, phase, notice,
  object: { guid, templateId, name, iconRef, level, puit, rarity } | null,
  rows: (FmRow & { text, selected })[], selectedEffectId, runeLabel,
  signature: { guid, selected, available, reason?: "level" | "missing" },
  runesGrid: { template, name, iconRef, effectId, inventory, bank, total, selected }[],   // por nombre
  equipmentGrid: { guid, templateId, name, iconRef, rarity, selected }[],                  // orden del servidor
  history: { id, outcome, title, lines, tone: "sc"|"sn"|"ec"|"refused" }[],                // cronológico
  canAttempt, canSeries, seriesActive, seriesDone, seriesStopReason,
  canNative, canModern, kamas, pods: { used, max } }
```

## Pendiente

- Nada propio. T6 (ventana), T7 (transición) y T8 (e2e) consumen esta API; el e2e debe confirmar los plazos de 5 s y 15 s con el servidor real (pregunta abierta 4).
