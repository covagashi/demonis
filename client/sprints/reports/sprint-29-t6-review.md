# Sprint 29, revisión de T6: protocolo de Gladiatrool y puerta de salida

Fecha: 25-oct-2026. Revisor: `s29_t6-review` (Opus). Ronda 1. Estado: HECHO, con los hallazgos de corrección arreglados.

## Base comprobada en el servidor

- La confirmación pendiente (`GladiaRuntime.pending`) solo se crea cuando `GladiaStore.Uncertain` salta en `start`, `wallet`, `reward` y las
  compras de Gladiatroc por diálogo (`GladiaRuntime.java:191, 444-589`; `GladiaRuntime.kt:346-352, 1099-1249`). `buy`, `sell`, `merge`, `reroll`
  y `next` nunca la crean: responden con `view(p)` síncrono o con el `cs` de error (`GladiaRuntime.kt:903-950`).
- `ping`, `qping` y `rpong` se atienden antes de la comprobación (`GameClient.kt:392-408`): los pings no reciben `BN`.
- El `Uncertain` llega al cliente como `cs` «Gladiatrool : Resultado SQL incierto : reconciliar el recibo antes de cualquier nueva operación»
  (`GladiaStore.kt:38`, `GladiaProtocol.receive`). Una `YGA|view` que no logra confirmar contesta con otro `cs` «Gladiatrool : …».
- Tras `YGA|exit` la vista conserva `run` con `phase ABANDONED` (golden `gladia-start-exit`, revisión 4).
- `BM*|.comando|` contesta `BN` (`BasicsPackets.kt:116-118`).

## Hallazgos de corrección (arreglados)

1. **El `cs` de resultado SQL incierto abría la puerta con el servidor bloqueado.** El reducer trataba todo `cs` «Gladiatrool : » como error sin
   transacción y dejaba `awaiting = null`. Con `start`, `wallet` o `reward` inciertos el servidor queda pendiente y contesta `BN` a todo; sin `run`
   activo el `BN` inesperado no se detectaba, así que el cliente seguía mandando paquetes que el servidor descartaba (movimientos rechazados,
   comandos sin efecto) sin pedir nunca `YGA|view`. Arreglo (`state/gladiatrool.ts`, `session/autoReplies.ts`): ese `cs` abre o mantiene una espera
   `server-pending` (con reintentos) y pide `YGA|view`; una espera abierta por el servidor (`unexpected-bn`, `server-pending`) solo la cierra un
   `YGS`, no un `cs` de error (que es la vista que no logró confirmar). También cubre el caso sin transacción del cliente (compra por diálogo).
2. **`GKK` del planificador con la puerta cerrada.** Con una confirmación pendiente real, el `GKK` de un movimiento iniciado antes recibe `BN` y no
   se procesa: el servidor deja el `GA` abierto (`walk = true`) y el personaje en la celda de origen, sin los disparadores de llegada
   (`GamePackets.kt:1007-1050`); el cliente lo da por terminado, y la posición queda desincronizada. Lo mismo valía para `GC1` tras una pelea (el
   cliente se quedaría sin mapa). Arreglo (`session/createSession.ts`): los envíos de los temporizadores de la sesión (planificador, cola de
   comandos y `SpacedSender`) pasan por `sendAuto`, que retiene lo que la puerta no deja pasar y lo manda en orden al abrirla; se descarta al salir
   del mundo, con `disconnect` y con `dispose`. En el caso normal la espera dura un viaje de ida y vuelta, así que el retraso es despreciable. Las
   respuestas automáticas a un paquete (`GD`/`GI`, `YEQ`, `QL`) siguen sin pasar por la puerta: `GD`/`GI` llegan con la puerta cerrada en el `start`
   normal (golden `gladia-shop`) y retenerlos solo retrasaría el mapa.
3. **`BN` inesperado con falsos positivos frecuentes.** La regla `view.run !== undefined` seguía activa después de salir (fase `ABANDONED`), así que
   cualquier `BN` legítimo posterior, por ejemplo el de cada `.fouiller` de este mismo sprint, cerraba la puerta un viaje de ida y vuelta, rechazaba
   intenciones con `gladiatroolPending` y mandaba un `YGA|view`. Arreglo: solo cuenta con `run.phase` en `READY`, `FIGHT` o `SHOP`, y no cuenta si
   hubo un envío de chat en los 2 s anteriores (`CHAT_BN_WINDOW_MS`). Un `BN` posterior sin explicación sigue delatando la transacción.

## Prueba (test primero)

Tests nuevos en `packages/game-core/test/session/outboundGate.test.ts` («session outbound gate (revisión T6)»). En rojo antes del arreglo:

```
 × holds the GKK of a running move while the gate is closed      expected [ 'GKK9' ] to deeply equal []
 × uncertain SQL cs keeps the gate closed and asks view          expected null not to be null
 × uncertain SQL cs without a client transaction closes the gate expected null not to be null
 × BN after leaving the run is not unexpected                    expected { requestId: 'unexpected-bn', …(2) } to be null
 × BN answering a chat command is not unexpected                 expected { requestId: 'unexpected-bn', …(2) } to be null
 Tests  5 failed | 13 passed (18)
```

En verde después: `outboundGate.test.ts` 18 de 18 y `state/gladiatrool.test.ts` 13 de 13. `pnpm check` en `client/`: exit 0, 376 ficheros,
3212 tests. No reescribió `golden.test.ts.snap`.

## Puntos revisados sin hallazgos

- Reintentos: `YGA|view` a los 3 s y cada 3 s hasta 5, por `SpacedSender` con 300 ms; `timeout` 3 s después del quinto, con la puerta cerrada;
  un `YGS` tardío la abre y borra `lastError` (test `retries view every 3s up to five`).
- Héroes: cada sesión tiene su puerta, su cola retenida y su reloj; con la puerta abierta `sendAuto` es un envío directo. El bot headless y los
  tests de Héroes siguen en verde.
- `gladiaAction`: `action` `[a-z]{1,20}`, `requestId` `[A-Za-z0-9_-]{8,80}`, `revision` de la vista, `arg` de 120 como máximo y sin `|`, hueco
  entero de -2 a 3; la línea máxima ronda 240 caracteres (el emisor comprueba 600). El `javaSplit` del servidor descarta campos vacíos finales,
  pero el último campo (hueco) nunca está vacío.
- Parser: frente a los tipos del servidor (`GladiaState.kt:54-148`, `GladiaRewardCatalog.kt:44`, `GladiaWalletShop.kt:47`) ningún campo que
  valida como obligatorio puede llegar nulo (`unavailableReason` es `""`, `cycle` se valida no nulo al cargar, `reason` sale de `asText()`). Los
  13 `YGS` de los goldens `gladia-*` dan `demonis.gladiaState`. `quests` va vacío en todos los goldens; su forma se cotejó con `GladiaProtocol.kt`.

## Pendiente (sin arreglar)

- Reconexión con una confirmación pendiente: el estado de Gladiatrool se reinicia al elegir personaje y el servidor contesta `BN` a `YSS1`/`GC1`;
  el cliente se quedaría en `entering` sin pedir `YGA|view`. Solo ocurre con un resultado SQL incierto seguido de una reconexión antes de
  resolverlo; no se arregla aquí porque exigiría reglas nuevas en la fase de entrada.

## Cambios de API

Solo añadidos, sin cambiar firmas: `isUnexpectedBn(prev, packet, now?)` (tercer parámetro opcional), `isServerPendingAwaiting`,
`SERVER_PENDING_REQUEST_ID`, `CHAT_BN_WINDOW_MS` (este último sin exportar desde el índice). `awaiting.action` puede valer ahora
`"serverPending"` (con `requestId` `"server-pending"`), además de la acción del cliente y `"unexpectedBn"`. Nota añadida en `docs/CONTRACTS.md` C4.

## Mejoras opcionales (no abren ronda)

- `gladiaAction` y el emisor no rechazan caracteres de control en `arg`; `encodeClientLine` lanzaría con `\0` después de dejar `awaiting` puesto.
  Los `arg` salen de ids del servidor, así que no pasa en la práctica.
- `onGladiaTimer` repite `"gladia-view"` y `300` en lugar de `GLADIA_VIEW_KEY` y `GLADIA_VIEW_GAP_MS`.
- La cola retenida no tiene tope; hoy la acotan los temporizadores existentes.
