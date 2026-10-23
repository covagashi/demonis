# Sprint 22: PNJ, diálogos, tiendas, intercambio y banco

| Campo | Valor |
|---|---|
| Ejecutor principal | SONNET (protocolo `D*` y `E*`, máquina de intercambio y operaciones en lote; ventanas de diálogo, tienda, intercambio y banco) |
| Revisión | SONNET por tarea en T6-T9; OPUS final (la máquina de intercambio la reutiliza Héroes) |
| Depende de | 21 (`HECHO`) |
| Carril | Serie |
| Acerca al modo Héroes | Indirecto: la máquina de intercambio por sesión es la que usa la transferencia de objetos entre héroes; el banco con "Transferir todo" acelera vaciar inventarios del equipo |

## Objetivo

Al terminar, una sesión puede hablar con un PNJ (`DC`/`DQ`/`DR`/`DV`) con textos resueltos desde
lang, comprar y vender en tiendas de PNJ, intercambiar objetos y kamas con otro jugador, y usar el
banco y los cofres con dos operaciones en lote: "Transferir todo" (una serie de `EMO` confirmados
uno a uno) y "Ordenar" (orden local). Se comprueba con goldens, tests de la máquina de intercambio,
capturas aprobadas de cuatro ventanas y un e2e con dos cuentas que intercambian y usan el banco.

## Contexto mínimo

### Maqueta aprobada (manda sobre las maquetas de texto de este sprint)

Aprobada por el usuario en octubre de 2026 (índice y decisiones globales en `docs/maquetas/README.md`). Si el texto de una tarea y la maqueta no coinciden en lo visual, manda la maqueta; los datos y las reglas de protocolo siguen saliendo del Java de Demonis.

Diálogos v11 y comercio v14 (20-oct-2026). Capturas `docs/maquetas/capturas/22-dialogo-{kelog,sacerdote}.webp`, `22-menu-pnj.webp`, `22-tienda-pnj.webp`, `22-banco.webp` y `22-intercambio.webp`; comportamiento en `docs/maquetas/fuente/npc/dialogos.js` y `shop/comercio.js`. El modo mercante (`22-modo-mercante`, `22-tienda-mercante`, `ride/monturas.js`) tiene maqueta aprobada aunque siga en el backlog.

- **Menú del PNJ:** clic o clic derecho abre el menú con las acciones del lang (`N.d[plantilla].a` con los textos `N.a`) en su orden; doble clic es «Hablar».
- **Diálogo:** arriba, a la derecha del nombre del mapa (no tapa el chat): retrato grande del PNJ (`clips/artworks/big/<gfx>.swf`; el campo `art` del dump no sirve) en un marco de madera con su nombre en una placa; bocadillo de pergamino con el texto, que aparece poco a poco (clic o Espacio lo enseña entero; sin animación con `prefers-reduced-motion`) y se desplaza si es largo; respuestas numeradas que se eligen con clic o con las teclas 1 a 9. Etiqueta de lo que hace cada respuesta: «Fin» (cierra), «Oficio», «Boda», el coste en kamas o «Acción»; una pregunta sin respuestas muestra «Terminar la conversación». `Esc` cierra. Mientras dura, un bocadillo flota sobre la cabeza del PNJ.
- **Tienda de PNJ:** pestañas «Comprar» y «Vender»; fila con icono, nombre, tipo y nivel, precio, cantidad y botón. Al vender, el PNJ paga `prix / 10` de la plantilla por unidad (`Player.java:3379`; la maqueta usa el precio medio y se corrige así).
- **Banco:** dos paneles, banco y bolsa, con rejilla de objetos y kamas de cada lado; clic mueve uno, Mayús + clic todos. Aviso del coste de apertura: 1 kama por objeto guardado, 0 con VIP (`Player.java:4469-4475`).
- **Intercambio:** tres columnas: lo que ofreces (con tus kamas), lo que ofrece el otro y tu bolsa; la columna de quien ha validado se pone verde; si la oferta cambia, «Validar» se bloquea 3 segundos con el aviso «La oferta ha cambiado: espera 3 segundos antes de validar».

Regla general: si un prefijo ya está en `PACKET_TABLE` (el sprint 20 puede haber implementado
`ER1`/`EA`/`EMO`/`EK`/`EV` para las transferencias entre héroes), esta tarea **amplía** ese
parser y su reducer; no crea otro `kind`.

### Ampliaciones de contratos

- **Ampliación de C3**: kinds `dialog.create` (`DCK`), `dialog.question` (`DQ`), `dialog.leave`
  (`DV`), `exchange.request` (`ERK`), `exchange.requestError` (`ERE`), `exchange.create` (`ECK`),
  `exchange.list` (`EL`), `exchange.localMove` (`EMK`), `exchange.distantMove` (`EmK`),
  `exchange.storageMove` (`EsK`), `exchange.ready` (`EK`), `exchange.leave` (`EV`),
  `exchange.buyOk`/`buyError`/`sellOk`/`sellError` (`EBK`/`EBE`/`ESK`/`ESE`).
- **Ampliación de C4**: se detallan `DialogState` y `ExchangeState` (T2 y T3); nada se renombra.

### Diálogo con PNJ (VERIFICADO)

| Dir | Paquete | Formato | Fuente |
|---|---|---|---|
| C->S | `DC` | `DC<idActorPnj>` (id negativo del `GM` del mapa) | `GameClient.java:2898`; AS2 `Dialog.as` |
| S->C | `DCK` | `DCK<idActorPnj>` | `SocketManager.java:1466-1470` |
| S->C | `DQ` | `DQ<idPregunta>[;<arg1>,<arg2>...]\|<idResp1>;<idResp2>...` (sin `\|` si no hay respuestas) | `entity/npc/NpcQuestion.java:467-487`; `SocketManager.java:1472-1477` |
| C->S | `DR` | `DR<idPregunta>\|<idRespuesta>` | `GameClient.java:3001`; AS2 `Dialog.as` |
| C->S / S->C | `DV` | `DV` (cerrar; el servidor también lo manda al acabar) | `GameClient.java:3146`; `SocketManager.java:1479-1484` |
| S->C | `ERES` | `DC` rechazado (ya en intercambio o zona de abono) | `GameClient.java:2900-2903` |

Ejemplo: `DQ3254;Aeren|2945;2946` (pregunta 3254 con `#1 = Aeren`, dos respuestas).

- Textos: `lang.dialog.D.q[idPregunta]` y `lang.dialog.D.a[idRespuesta]`; los argumentos
  sustituyen `#1`, `#2`... con el mismo algoritmo `formatEffect` del sprint 21 (T2).
- Las preguntas de Frigost pueden venir de `FrigostQuestRuntime.dialog` (`NpcQuestion.java:468`)
  con el mismo formato; si el id no está en lang, se muestra `Pregunta <id>` y se registra en
  `docs/backlog.md`.
- Acción de una respuesta (abrir banco, tienda, teletransporte): la decide el servidor; el
  cliente solo reacciona a lo que llega (`ECK`, `GDM`, `DV`...).
- Modo héroes del servidor: si el jugador tiene esclavos y **no** envió `YHQE1`, el servidor
  replica los `D*` a los esclavos (`GameClient.java:2802-2832`). El cliente de Héroes envía
  `YHQE1` (sprint 19), así que no hay réplica.

### Petición e intercambio (VERIFICADO `GameClient.java:5396-5800`, `entity/exchange/PlayerExchange.java`)

Envíos (AS2 `dofus/aks/Exchange.as:12-81`):

| Intención | Línea |
|---|---|
| pedir | `ER<tipo>\|<id>[\|<celda>]` (tipo 0 tienda PNJ, 1 jugador, 2 trueque con PNJ, 4 tienda de jugador, 6 mis objetos en venta, 8 recaudador, 9 mascotas, 10/11 HDV) |
| aceptar | `EA` |
| listo | `EK` |
| salir | `EV` |
| mover objeto | `EMO<+\|->` + `<guid>\|<cantidad>[\|<precio>]` (guid decimal) |
| mover kamas | `EMG<cantidad>` (en banco: negativa = retirar) |
| comprar a PNJ | `EB<idPlantilla>\|<cantidad>` |
| vender a PNJ | `ES<guid>\|<cantidad>` |

Respuestas:

| Paquete | Formato | Notas | Fuente |
|---|---|---|---|
| `ERK` | `ERK<idQuienPide>\|<idOtro>\|<tipo>` | a los dos jugadores | `SocketManager.java:1595-1600` |
| `ERE` | `ERE<c>`: `O` ya en intercambio, `E` imposible, `S` no permitido, `T` lejos del taller, `J`, `o`, `I` | | `SocketManager.java:1602-1606`; AS2 `Exchange.onRequest` |
| `ECK` | `ECK<tipo>[\|<datos>]`; 0 tienda PNJ (`datos` = id PNJ), 1 jugador, 2 trueque PNJ, 3 taller (`<casillas>;<skill>`), 4 tienda jugador, 5 banco o cofre (sin datos), 6, 8, 9, 10/11 HDV, 15 montura, 16 cercado | el cliente se guía por el `ECK` recibido, no por el `ER` enviado | `SocketManager.java:1426-1440` y llamadas listadas en T1 |
| `EL` tienda PNJ | `EL<idPlantilla>;<efectosPlantilla>[;<precio>]\|...\|` (termina en `\|`) | plantilla en **decimal**, efectos con rangos | `NpcTemplate.java:273-279`, `ObjectTemplate.java:948-956` |
| `EL` banco y cofre | `EL` + repetición de `O<objeto>;` + opcional `G<kamas>`; como `<objeto>` ya acaba en `;`, cada entrada termina en `;;` | objeto con el formato del sprint 21 (guid hex) | `Player.java:4545-4552`; `Trunk.java:198-206` |
| `EMK` | local: `EMKO+<guid>\|<cantidad>\|<rareza>`, `EMKO+<guid>\|<cantidadNueva>` (al retirar parte), `EMKO-<guid>`, `EMKG<kamas>` | guid decimal | `PlayerExchange.java:275-412`, `:113-140` |
| `EmK` | del otro: `EmKO+<guid>\|<cantidad>\|<idPlantilla>\|<efectos>\|<rareza>`, `EmKO-<guid>`, `EmKG<kamas>` | | ídem |
| `EsK` | banco/cofre: `EsKO+<guid>\|<cantidad>\|<idPlantilla>\|<efectos>`, `EsKO-<guid>`, `EsKG<kamasBanco>` | guid decimal | `Player.java:4598-4760`; `GameClient.java:4833-4920` |
| `EK` | `EK<1\|0><idJugador>` | cualquier movimiento pone los dos a 0 | `SocketManager.java:1651-1661` |
| `EV` | `EV` cancelado; `EVa` intercambio realizado | | `SocketManager.java:1460-1464, 1663-1667`; `PlayerExchange.java:254-255` |
| `EBK`/`EBE`/`ESK`/`ESE` | compra o venta OK o error | | `SocketManager.java:1486-1522` |

Secuencia de intercambio con jugador (VERIFICADO): A envía `ER1|<idB>` y los dos reciben
`ERK<idA>|<idB>|1`; B envía `EA` y los dos reciben `ECK1`; cada movimiento genera `EK0<id>` para
los dos lados más `EMK` (propio) y `EmK` (ajeno); `EK` de cada uno da `EK1<id>`; con los dos a 1,
`EVa` a ambos y llegan los `OAKO`/`OR`/`OQ`/`As` de inventario.

Banco (VERIFICADO `Player.java:4487-4490`): se abre por una respuesta de diálogo; puede llegar
`Im020;<coste>` y `As`, después `ECK5` y `EL...`. Mover a banco: `EMO+<guid>|<cantidad>` responde
`EsKO+...` y `OR`/`OQ` del inventario; retirar: `EMO-<guid>|<cantidad>` responde `OAKO`/`OQ` y
`EsKO-<guid>` o `EsKO+...` con la cantidad restante; kamas: `EMG<n>` / `EMG-<n>` responde
`EsKG<total>` y `As`.

### Operaciones en lote

- **Transferir todo** no tiene paquete propio: el cliente Flash usa `Exchange.movementItems`, que
  envía un `EMO` por objeto (AS2 `Exchange.as:49-62`). Aquí se hace con un **ejecutor en serie**:
  un `EMO` cada vez y espera a su confirmación (`EsK` en banco y cofre, `EMK` en intercambio) antes
  del siguiente; tiempo máximo 3000 ms por objeto; se detiene si llega `EV`, si se cierra la
  ventana o si una confirmación no llega.
- **Ordenar** es solo local: reordena la vista por tipo, nivel, nombre, rareza o cantidad, y se
  recuerda por sesión. No envía nada.
- Solo se transfieren objetos no equipados (`position === -1`) y no ligados (`OD`/`EMO` rechazan
  objetos con `isAttach`; el cliente no los puede saber todos, así que el ejecutor trata la falta
  de confirmación como "omitido" y sigue con el siguiente).

## Entregables

| Ruta | Qué es |
|---|---|
| `fixtures/golden/dialog/*.jsonl`, `fixtures/golden/exchange/*.jsonl` | Capturas (T1) |
| `fixtures/scenarios/sprint22-npc-bank.jsonl`, `sprint22-trade.jsonl` | Escenarios para réplica y capturas |
| `packages/protocol/src/packets/dialog.ts`, `exchange.ts` | Parsers y emisores |
| `packages/game-core/src/state/dialog.ts`, `exchange.ts` | Reducers y selectores |
| `packages/game-core/src/intents/dialog.ts`, `exchange.ts` | Intenciones |
| `packages/game-core/src/exchange/batch.ts` | Planificador y ejecutor en serie de "Transferir todo" |
| `packages/ui/src/panels/npc-dialog/*`, `npc-shop/*`, `trade/*`, `storage/*` | Ventanas |
| `packages/ui/test/*.test.tsx`, `apps/desktop/e2e/visual/sprint22-*.spec.ts` | Componentes y capturas |
| `tools/bot/e2e/sprint22-exchange.e2e.ts` | E2E con dos cuentas |
| `sprints/reports/sprint-22.md` | Informe |

## Tareas

### T1: capturas de diálogo, tienda, intercambio y banco (SONNET, captura con el oráculo)

- **Lectura:** `tools/oracle-proxy/README.md`; C9; este sprint ("Contexto mínimo").
- **Pasos:**
  1. Elige en la BD local (`127.0.0.1:3307`, tablas de PNJ del mapa de inicio) un PNJ banquero y un
     PNJ vendedor del mismo mapa o cercanos; anota mapa, celda e id de plantilla en el informe.
  2. Graba (Flash + oráculo, o bot): `dialog/simple.jsonl` (`DC` a `DV`), `dialog/args.jsonl` (una
     pregunta con `;args`), `exchange/npc-shop-buy-sell.jsonl` (`ER0|`, `ECK0`, `EL`, `EB`, `EBK`,
     `ES`, `ESK`), `exchange/bank-open.jsonl` (respuesta de banquero, `Im020`, `ECK5`, `EL`),
     `exchange/bank-move.jsonl` (`EMO+`, `EMO-` parcial y total, `EMG` y `EMG-`),
     `exchange/trade-full.jsonl` (dos cuentas: `ER1`, `ERK`, `EA`, `ECK1`, `EMO+`, `EMG`, `EK`,
     `EVa`), `exchange/trade-cancel.jsonl` (`EV`), `exchange/request-error.jsonl` (`ERE`).
  3. Graba también el `ECK0` y el `EL` de la tienda de Rachet & B(l)ank en [2,-2] (D §3.4) y anota
     si el `EL` trae campos extra (moneda especial, reventa); si los trae, abre una pregunta en el
     informe con el formato exacto.
  4. Envía 20 `EMO+` seguidos sin esperar en el banco y anota si alguno se pierde o si el servidor
     responde con `M10`/antiflood. El resultado fija el ejecutor de T4.
- **Checks nombrados:** cada fichero con al menos una línea `in`; informe con la tabla de PNJ y el
  resultado del paso 4.
- **Test primero:** no.

### T2: diálogo en el núcleo (SONNET, test primero)

- **Lectura:** este sprint ("Diálogo con PNJ"); `packages/game-core/src/items/effectText.ts`
  (sprint 21); `docs/research/03-pipeline-assets.md` §5.2 (fila `dialog` y `npc`).
- **Pasos:**
  1. Tests primero con los goldens de T1 y los casos de abajo.
  2. Parsers `dialog.create`, `dialog.question` (`{questionId, args:string[], answers:number[]}`),
     `dialog.leave`.
  3. `DialogState = { npcActorId, npcTemplateId, questionId, args, answers, pending:boolean } | null`.
     `DCK` abre (toma la plantilla del actor del mapa), `DQ` actualiza y pone `pending=false`, `DV`
     cierra. Un `ECK` mientras hay diálogo cierra el diálogo (el banco lo sustituye).
  4. Selector `selectDialogView(state, lang)` con `{ npcName, question: string, answers:
     Array<{id, text}> }` usando `formatEffect` para `#n`.
  5. Intenciones: `talkTo{actorId}` (`DC`; rechazada si hay intercambio o combate),
     `answer{answerId}` (`DR<q>|<a>`, solo si `answerId` está en `answers` y no `pending`; pone
     `pending=true`), `leaveDialog` (`DV`).
- **Casos obligatorios:** `DQ3254;Aeren|2945;2946` da args `["Aeren"]` y dos respuestas;
  `DQ12` da sin args ni respuestas; respuesta inexistente rechazada localmente.
- **Checks nombrados:** `parses DQ with args and answers`, `parses DQ without answers`,
  `rejects answer not offered`, golden `dialog/*` en verde.
- **Test primero:** sí (interpreta el formato y la regla de respuestas válidas).

### T3: intercambio, tienda y banco en el núcleo (SONNET, reducer con spec cerrada)

- **Lectura:** este sprint ("Petición e intercambio"); `packages/protocol/src/items/itemString.ts`
  (sprint 21); C3 y C4.
- **Pasos:**
  1. Parsers de la tabla de respuestas. `exchange.list` necesita saber el tipo abierto:
     `ParseContext.exchangeType` (Ampliación de C3) lo pone el reducer tras `ECK`. Con tipo 0 se
     parsea como lista de plantillas `{templateId, effects, price?}`; con 5 como objetos
     `{items, kamas}`; con 4, 6, 8 y 15 se guarda la línea cruda y se registra `TODO` en
     `docs/backlog.md` (los rellenan sprints posteriores).
  2. `ExchangeState = { type:number, peerId?:number, npcId?:number, phase:"requested"|"open"|
     "closing", requestedBy?:number, local:{items:Map<guid,{qty,rarity}>, kamas}, distant:{items:
     Map<guid,{qty, templateId, effects, rarity}>, kamas}, ready:{local:boolean, distant:boolean},
     shop?:Array<ShopEntry>, storage?:{items:Map<guid,ItemInstance>, kamas} , result?:"done"|
     "cancelled" } | null`.
  3. Reglas del reducer: `ERK` crea `phase:"requested"`; `ECK` pasa a `open` y fija `type`;
     cualquier `EMK`/`EmK` pone `ready` a falso en los dos lados; `EK1<id>` marca el lado de ese
     id; `EVa` deja `result:"done"` y `null` en el siguiente tick; `EV` deja `cancelled`. `EsK`
     actualiza `storage`.
  4. Intenciones: `requestTrade{playerId}` (`ER1|id`), `acceptTrade` (`EA`), `openNpcShop{actorId}`
     (`ER0|id`), `buy{templateId, quantity}` (`EB`), `sell{guid, quantity}` (`ES`),
     `offerItem{guid, quantity}` y `withdrawOffer{guid, quantity}` (`EMO+`/`EMO-`),
     `offerKamas{amount}` (`EMG`), `storeItem`/`takeItem` (`EMO+`/`EMO-` con `type 5`),
     `storeKamas{amount}` (`EMG<n>` o `EMG-<n>`), `toggleReady` (`EK`), `leaveExchange` (`EV`).
     Reglas: cantidad entre 1 y la disponible, objeto no equipado, kamas <= disponibles, no en
     combate.
- **Checks nombrados:** `reduces full trade sequence from golden`, `resets ready on any move`,
  `parses bank EL with double semicolon`, `parses npc shop EL with trailing pipe`,
  `applies EsK storage moves`, golden `exchange/*` en verde.
- **Test primero:** no (spec cerrada; goldens primero por la regla 9).

### T4: Transferir todo y Ordenar (SONNET, lógica pura con tests)

- **Lectura:** este sprint ("Operaciones en lote"); `packages/game-core/src/state/exchange.ts` (T3);
  resultado del paso 4 de T1 en el informe.
- **Pasos:**
  1. `planTransfer(source:"bag"|"storage", items, filter) => Array<{guid, quantity, sign:"+"|"-"}>`:
     de la mochila al almacén usa `+` y solo `position === -1`; del almacén a la mochila usa `-`.
     `filter` admite categoría (supertipo) y búsqueda por nombre normalizado (sin tildes, minúsculas).
  2. `BatchRunner` en `exchange/batch.ts`: recibe el plan, el `Session` y un `Clock`; envía con la
     intención correspondiente, espera la confirmación del `guid` (`EsKO+`/`EsKO-` o `EMKO+`/`EMKO-`
     del mismo guid) con `timeoutMs = 3000`, y emite progreso `{done, skipped, total, state:
     "running"|"finished"|"aborted"}`. Se aborta con `EV`, `leaveExchange` o `abort()`. Si T1
     demostró que el servidor acepta ráfagas sin pérdidas, se permite una ventana de 4 envíos en
     vuelo (constante `MAX_IN_FLIGHT`, por defecto 1).
  3. `sortView(items, key, dir)` y la preferencia por sesión `exchangeSort` en memoria (no en disco).
- **Checks nombrados:** `plans only unequipped items`, `runner waits for confirmation before next`,
  `runner skips after timeout and continues`, `runner aborts on EV` (reloj simulado, sin `sleep`).
- **Test primero:** no.

### T5: menú de PNJ (SONNET, datos y lógica sin maquetación)

- **Lectura:** `docs/research/03-pipeline-assets.md` §5.2 (fila `npc`); el menú contextual del
  sprint 16; este sprint.
- **Pasos:** `selectNpcActions(actor, lang)` devuelve las acciones de `lang.npc.N.d[plantilla].a`
  traducidas con `N.a[accion]` y mapeadas a intención: hablar (`talkTo`), comprar/vender
  (`openNpcShop`), trueque (`ER2|id`). Acciones desconocidas se devuelven con `intent:null` y se
  apuntan en el informe con su id. El menú contextual del sprint 16 solo consume este selector.
- **Checks nombrados:** `maps npc lang actions to intents`, `keeps unknown actions without intent`.
- **Test primero:** no.

### T6: ventana de diálogo de PNJ (SONNET, UI)

- **Lectura:** `tokens.css` y `<Window>` (sprint 15); `selectDialogView` (T2); D §3.8 (diálogo
  con scroll en Frigost) y D §3.20.
- **Captura de referencia:** no hay captura de Demonis; esta maqueta manda.
- **Maqueta:** panel inferior centrado de 640×220 (no ventana flotante), por encima del HUD.
  Izquierda 140: retrato del PNJ (artwork de `assets-out/artworks` por plantilla, o silueta) con
  el nombre debajo. Derecha 484: texto de la pregunta en un área con scroll propio (alto 96,
  fuente 13, interlineado 1,4) y debajo la lista de respuestas con su propio scroll (alto 96),
  cada respuesta una fila de 24 con viñeta y hover. Botón cerrar 20×20 arriba a la derecha.
- **Estados:** cargando (`pending`: respuestas en gris y cursor de espera), normal, sin respuestas
  (solo botón "Cerrar"), error (pregunta sin texto: muestra `Pregunta <id>`).
- **Interacciones:** clic en respuesta llama `answer`; teclas 1-9 eligen la respuesta n; `Esc`
  llama `leaveDialog`. El texto y las respuestas no tienen HTML: se pintan como texto plano.
- **Checks nombrados:** `NpcDialog answers with number keys`, `NpcDialog greys answers while
  pending`; captura `sprint22-dialog.png` aprobada (umbral 1 %).
- **Test primero:** no.

### T7: tienda de PNJ (SONNET, UI)

- **Lectura:** `tokens.css`, `<Window>`; `ExchangeState.shop` y el inventario (sprint 21); D §3.4.
- **Maqueta:** `<Window id="npc-shop" title="<nombre del PNJ>">` 760×520 en tres columnas, que es
  el diseño de Demonis para Rachet (D §3.4): índice de categorías 180 (supertipos presentes, con
  recuento), artículos 300 (filas de 48: icono 40, nombre, nivel, precio con icono de kamas) y
  detalle 280 (icono 96, nombre, efectos con rangos `formatEffect`, campo cantidad 1..999,
  total y botón "Comprar"). Pestaña "Vender" que cambia la columna central por la mochila del
  jugador con precio de venta y botón "Vender".
- **Estados:** vacío (PNJ sin artículos), cargando (entre `ECK0` y `EL`), error (`EBE`/`ESE` en
  franja roja), normal, deshabilitado (kamas insuficientes: botón Comprar en gris con tooltip).
- **Checks nombrados:** `NpcShop disables buy without kamas`, `NpcShop sells selected quantity`;
  captura `sprint22-shop.png` aprobada.
- **Test primero:** no.

### T8: intercambio con jugador (SONNET, UI)

- **Lectura:** `tokens.css`, `<Window>`; `ExchangeState` (T3); inventario del sprint 21.
- **Maqueta:** `<Window id="trade" title="Intercambio con <nombre>">` 720×480: dos columnas de
  320 (yo / el otro) con rejilla de 6 columnas de casillas 44, campo de kamas debajo de la mía
  (solo lectura en la del otro) y un indicador de listo por lado (círculo de 14 verde/gris).
  Debajo, botones "Listo" y "Cancelar". La mochila propia se abre al lado (el panel de
  inventario del sprint 21 en modo "selección").
- **Interacciones:** arrastrar de la mochila a mi rejilla llama `offerItem` (pide cantidad si es
  pila); arrastrar fuera o doble clic llama `withdrawOffer`; cualquier cambio quita el "listo" de
  los dos (lo dice el estado, la UI no lo calcula). Petición entrante (`ERK` de otro): diálogo
  "Aceptar / Rechazar" con `acceptTrade` o `leaveExchange`.
- **Estados:** petición enviada (esperando), abierto, listo propio, listo ajeno, realizado (toast
  "Intercambio realizado"), cancelado.
- **Checks nombrados:** `TradeWindow shows both ready states`, `TradeWindow asks quantity for
  stacks`; captura `sprint22-trade.png` aprobada.
- **Test primero:** no.

### T9: banco y cofre con Transferir todo y Ordenar (SONNET, UI)

- **Lectura:** `tokens.css`, `<Window>`; `ExchangeState.storage`, `BatchRunner` y `sortView` (T4).
- **Maqueta:** `<Window id="storage" title="Banco">` (o "Cofre") 760×520: almacén a la izquierda
  (rejilla 8×N de casillas 44) y mochila a la derecha (misma rejilla), cada lado con búsqueda,
  categoría y orden. Barra inferior: kamas del banco y de la mochila con campos para mover, botones
  "Transferir todo →" y "← Transferir todo" (respetan el filtro activo) y "Ordenar". Durante un
  lote: barra de progreso `done/total`, contador de omitidos y botón "Detener".
- **Estados:** vacío, cargando (antes de `EL`), en lote (rejillas bloqueadas), error (franja
  roja), normal.
- **Checks nombrados:** `StorageWindow runs transfer all with progress`, `StorageWindow stops batch
  on abort`; captura `sprint22-bank.png` aprobada.
- **Test primero:** no.

### T10: e2e con dos cuentas (SONNET, test contra Demonis)

- **Lectura:** `docs/TESTING.md`; helpers del bot (sprint 04); este sprint, T1.
- **Pasos:** `tools/bot/e2e/sprint22-exchange.e2e.ts` con `dctest1` y `dctest2` en el mismo mapa
  (`TP` admin): intercambio completo de 1 objeto y 10 kamas (espera `EVa` en ambos y comprueba los
  inventarios); diálogo con el banquero hasta `ECK5`; `planTransfer` + `BatchRunner` de 3 objetos
  al banco y de vuelta; compra y venta de 1 objeto en la tienda de PNJ. Deja inventarios y kamas
  como estaban y llama `resetCharacter()` en los dos.
- **Checks nombrados:** `pnpm test:e2e -- sprint22` con `1 passed`.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `parses DQ with args and answers` | `packages/protocol/test/packets/dialog.test.ts` | Formato de pregunta |
| `rejects answer not offered` | `packages/game-core/test/intents/dialog.test.ts` | Regla local |
| `reduces full trade sequence from golden` | `packages/game-core/test/state/exchange.test.ts` | Máquina de intercambio |
| `resets ready on any move` | ídem | Regla de listo |
| `parses bank EL with double semicolon` | `packages/protocol/test/packets/exchange.test.ts` | Formato de banco |
| `runner waits for confirmation before next` | `packages/game-core/test/exchange/batch.test.ts` | Serie de transferencias |
| `runner aborts on EV` | ídem | Corte limpio |
| `maps npc lang actions to intents` | `packages/game-core/test/npc/actions.test.ts` | Menú de PNJ |
| Golden `dialog/*`, `exchange/*` | `packages/protocol/test/golden` | Ida y vuelta |
| Componentes T6-T9 y capturas `sprint22-*.png` | `packages/ui/test`, `apps/desktop/e2e/visual` | UI |
| `sprint22 exchange flow` | `tools/bot/e2e/sprint22-exchange.e2e.ts` | Flujo real con dos cuentas |

## Criterios de aceptación

```bash
pnpm check
pnpm test:ui -- sprint22       # 4 capturas aprobadas
pnpm test:e2e -- sprint22      # 1 passed
```

## Fuera de alcance

- HDV (`ECK10/11`, `EH*`): sprint 25. Taller y craft (`ECK3`): sprint 24. Monturas (`ECK15/16`):
  sprint 24.
- Tienda de jugador y modo mercante (`ER4`, `ER6`, `Eq`/`EQ`): backlog.
- Recaudador (`ER8`), mascotas (`ER9`), resurrección (`ER17`), vender o romper Demonis
  (`ER19`/`ER20`): backlog.
- Misiones (`QL`/`QS`) aunque lleguen por diálogo: sprint 29.
- Orquestación de la transferencia entre héroes: sprint 20 (aquí solo la máquina por sesión).

## Trampas conocidas

- El guid del objeto va en hexadecimal dentro de `EL` del banco y en decimal en `EMO`, `EsK`,
  `EMK` y `EmK`.
- `EL` del banco termina cada entrada en `;;`: al partir por `;` salen vacíos que se ignoran.
- `EL` de la tienda de PNJ lleva la plantilla en decimal y acaba en `|`.
- `EMKO+<guid>|<cantidad>` al retirar parte de una oferta **no** trae la rareza; conservar la
  anterior.
- El `ECK` manda: un `ER0` puede acabar en `ECK` de otro tipo (Gladiatrool abre su tienda propia,
  `GameClient.java:5698`).
- `EV` llega también al cerrar el banco desde el servidor (teleport, combate): limpiar el estado y
  abortar cualquier lote.
- El servidor ignora `E*` si el personaje está muerto (`parseExchangePacket`): no esperar
  respuesta.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | Nombres de los kinds de intercambio si el sprint 20 ya creó alguno | Resuelta (orquestador, 10-oct-2026) | Se adoptan los nombres existentes del sprint 20 y se amplía; no se renombra nada |
| 2 | Formato extra del `EL` de Rachet & B(l)ank (moneda especial, reventa) | Bajo | Se guarda la línea cruda y se pinta como tienda normal hasta tener la captura |
| 3 | ¿"Ordenar" debe persistir en disco por personaje? | Bajo | Solo en memoria por sesión |
| 4 | Ventana de envíos en vuelo de "Transferir todo" | Bajo | 1 (en serie) salvo que T1 demuestre que 4 no pierden nada |
| 5 | Precio de compra y venta de la tienda de PNJ: el servidor cobra `item_template.prix` (`GameClient.java:3519`, `Player.java:3379`), no el `p` del lang (difiere en 1.272 de 5.765 plantillas) | Firmada (usuario, 23-oct-2026) | El cliente lee `prix` del dump del servidor (etapa `pnpm pipeline item-prices` a `assets-out/data/item-prices.json`); compra a `prix`, venta a `floor(prix / 10)`; una plantilla ausente cae al `p` del lang con «Precio sin confirmar» |
