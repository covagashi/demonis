# Sprint 26, T1: capturas del taller moderno de forjamagia (`YFM`)

Estado: **HECHO** (con la salvedad de que no hay Flash: ver «Qué no se pudo grabar»). Ejecutor: Sonnet 5.5. Fecha: 24-oct-2026.

Las líneas del Java son las de `Demonis/02-game/src` actual (1.8.102). `ModernFmRuntime.java` se cita como `MFR`.

## Cómo se grabó

- Script: `tools/bot/scripts/record-sprint26.ts` (pasos `nows`, `setup`, `open`, `special`, `close`, `stack`, `edge`, `sign`).
  `pnpm exec tsx tools/bot/scripts/record-sprint26.ts [paso ...] [--no-restore] [--snap-file=<ruta>]`. Sin pasos corre todos en ese orden;
  el orden importa (ver abajo). Requiere el Docker de `server/`.
- Cuenta: `dctest1`/Dcuno (GM, jugador y consola admin). Admin usada: `LJOB 62`, `XPJOB 62 1911` (nivel 10; `experience.metier`), `ITEM`, `KAMAS`, `TP`.
- Preparación: oficio 62 (Zapateromago) nivel 10; `ITEM 8124 1` (Ceinturemuda du Paysan, nivel 20, efectos `7b` y `7d` 11 a 15), `ITEM 1525 3`
  (Rune Cha), `ITEM 1550 2` (Rune Pa Cha), `ITEM 1519 20` (Rune Fo), `ITEM 7508 1` (firma), `ITEM 252 2` (pila de dos cinturones fijos).
  Dos Rune Cha al banco del banquero 100 del mapa 1674 con las intenciones del sprint 22 (`DC`, `DR318|259`, `EMO+<guid>|2`, `EV`).
  Quedan 1 Rune Cha en la bolsa y 2 en el banco. Dcuno ya llevaba otro cinturón (512235, Ceinture de l'aventurier), por eso `equipment` trae 2 o más.
- `tools/bot/src/flows/worldSnapshot.ts` ampliado: borra los recibos `demonis_game.modern_fm_receipts` (`ModernFmStore.java:44`) de los
  personajes de la foto que no estaban. Oficio, XP, banco y objetos ya estaban en la foto (`players.jobs`, `banks`, `objets`).
  Comprobado tras la corrida completa: `restoreWorld` no encontró diferencias y la tabla de recibos vuelve a 24 filas.
- `pnpm --filter @dc/oracle-proxy start lint fixtures` da `OK 129 ficheros, 5506 registros`. `pnpm check` en verde (332 ficheros, 2727 tests),
  tras fusionar `origin/main` (T2 y T3). Con el parser `demonis.fm` ya integrado los goldens `fm/*` pasan: no hay entradas en `KNOWN_MALFORMED`.
  El snapshot de goldens del protocolo (`golden.test.ts.snap`) recoge los ficheros nuevos.

### Taller elegido

| Dato | Valor |
|---|---|
| Skill | 164 («Mejorar un cinturón», `lang.skills.SK[164]` = `{"f":10,"io":118,"j":62}`) |
| Oficio | 62, Zapateromago (`lang.jobs.J[62]`) |
| Objeto interactivo | gfx 7037 (`area/map/GameCase.java:847-849`, comparte con la skill 163) |
| Mapa y celda | mapa 10881 [-21,-5], celda 313 (`find-map-objects.ts`); otros: 8731 y 10315 (celda 356), 8732 y 10316 (celda 267) |
| Celda de pie | 298 (a un paso de la 313) |
| Apertura | `GA500313;164` → `ECK3\|3;164` + `GDF\|313;2;1` |

## Goldens (`fixtures/golden/fm/`)

| Fichero | Contenido |
|---|---|
| `open.jsonl` | `GA500`, `ECK3`, `GDF`, primer `YFM\|S` y su `ready` (seq 0, token nuevo) |
| `attempt-once.jsonl` | un `C` con Rune Cha de la bolsa: `confirmed` `SC` `source:"inventory"` con toda la secuencia nativa previa |
| `bank-rune.jsonl` | dos `C` con Rune Cha que solo está en el banco: `source:"bank"` (el segundo vacía la pila del banco) |
| `refused-level.jsonl` | firma 7508 con el oficio a nivel 10: `refused` «Nivel de oficio insuficiente.», sin consumir |
| `series.jsonl` | seq 5 y 6 con Rune Pa Cha (`SN`, `SN`), seq 7 `refused` «Runa agotada…» (y repetido: reenvía lo guardado), seq 8 con Rune Fo |
| `special.jsonl` | «Componentes especiales» candidatos (con y sin `X`), petición moderna con mesa nativa en uso, serie nativa `EMR4` activa |
| `close.jsonl` | `X` antes de `EV`; `EV` antes de `X`; reabrir con y sin `X` |
| `stack.jsonl` | `C` sobre una pila de 2: `object.guid` ≠ `before.guid` y `before.quantity` 2 |
| `bot-edge.jsonl` | `S` sin taller (primera vez: sin sesión), doble `S`, `C` repetido, `seq` saltado, token falso, campos de más y de menos, números mal formados, guid, runa, firma y objeto inválidos, paquete de más de 250 caracteres |
| `signature.jsonl` | (extra) oficio a nivel 100 (`XPJOB 62 581687`) y firma 7508: `confirmed`, con `OR<firma>` y la firma `3d9#0#0#0#<nombre>` en el objeto |

Todos con líneas `in` y anonimizados. `bot-edge.jsonl` trae como primer tramo el `S` sin taller, que **solo** sale sin sesión mientras el
personaje no haya tenido ninguna sesión `YFM` desde que arrancó el game (`SESSIONS` es un `WeakHashMap` por `Player`, `MFR:21`). Por eso `nows`
va el primero y el script se lanza justo después de reiniciar el game (lo hace `restoreWorld`).

## Qué no se pudo grabar (no hay Flash)

Lo que el Flash manda al pulsar «Componentes especiales», «Taller moderno» y al cerrar. En su lugar, `special.jsonl` y `close.jsonl` registran
lo que hace el servidor con cada secuencia candidata. Los goldens `special` y `close` son del bot, no del Flash.

### Secuencia elegida para T4

1. **Abrir (ECK3 con skill de forjamagia):** mandar `YFM|S`; tomar `session` y `seq` de la respuesta; no asumir `seq = 0`.
   **La sesión sobrevive al cierre del taller y a reabrirlo** (el `JobAction` es el mismo objeto cada vez que se abre ese oficio, así que
   `s.job == j`, `MFR:51`): el `S` tras `EV` y `GA500` devolvió el mismo token con la `seq` que tenía (8 en `special.jsonl`, 9 después).
   Solo `YFM|X` borra la sesión, o cambiar de conexión u oficio. El siguiente intento usa `seq + 1`.
2. **«Componentes especiales» (moderno a nativo):** mandar `YFM|X|<s>` (no contesta nada, `MFR:55`) y pasar a la UI nativa del sprint 24 sobre el
   mismo intercambio; no hay que mandar `EV`. Sin la `X` también funciona, pero la sesión queda viva con su `seq`; con `X` el siguiente `S` trae
   token nuevo y `seq` 0 (`special.jsonl`). Se elige con `X` para no dejar sesión huérfana mientras se usan pociones de arma.
3. **«Taller moderno» (nativo a moderno):** retirar con `EMO-` los componentes nativos puestos (el servidor no los borra: `EMO+` y `EMO-` siguen
   su cuenta) y mandar `YFM|S`. Hay que detener antes la serie nativa: con `isRepeat` activo `S` y `C` dan `refused` «Taller no disponible o serie
   nativa activa.» (`MFR:40`; el `S` justo después de `EMR` salió `ready` porque la serie nativa arranca en otro hilo, ver tabla). Con componentes
   nativos puestos, un `C` moderno sí se ejecuta: `craft` hace `j.ingredients.clear()` (`MFR:111`) y la mesa nativa del servidor ya no coincide con la del cliente.
   Por eso el cliente debe vaciar la mesa nativa antes de volver.
4. **Cerrar la ventana:** `YFM|X|<s>` y después `EV`. La `X` **tiene que ir antes** de `EV`: después de `EV`, `job(p)` falla («Abre un taller de
   forjamagia.») antes de mirar la `X`, no borra la sesión y contesta un `refused` con todos los campos de sesión (`close.jsonl`). Mandar solo `EV`
   es inocuo: la sesión queda y el próximo `S` la recupera. `EV` llega duplicado (`EV`, `EV`) como en todos los intercambios.

## Tabla de formatos

### Secuencia nativa que precede a `confirmed` (el búfer de la regla 10, `MFR:130` y `GameClient.java:10353`)

Orden observado en el éxito (`attempt-once.jsonl`, `bank-rune.jsonl`, `series.jsonl`, `stack.jsonl`). Todos se mandan **después** del commit, justo antes de la respuesta `YFM`;
`JX` final y `YFM` se mandan directamente. Todos los textos `cs` van en español en el Kotlin (en el Java, francés).

| # | Paquete | Formato exacto | Ejemplo | Método Java | Cuándo |
|---|---|---|---|---|---|
| 1 | `OR<guid>` | `OR` + guid decimal del objeto **antes** (se quita de la bolsa) | `OR568380` | `GAME_SEND_REMOVE_ITEM_PACKET` `SocketManager.java:1529`; `JobAction.java:1640`,`:1652`,`:1690`,`:1701` | siempre; es el guid de `before` |
| 1b | `OAKO<guid hex>~<plantilla hex>~<cant hex>~<pos hex o vacío>~<efectos>~<rareza decimal>;` | ficha del objeto de la runa del banco que se mueve a la bolsa; solo con `source:"bank"` | `OAKO8aca6~5f5~1~~7b#1#0#0#0d0+1~100;` | `parseItem` `GameObject.java:902-909`; `MFR:109-110` | antes del `OR` si la runa viene del banco |
| 2 | `JX\|<oficio>;<nivel>;<xpMin>;<xpActual>;<xpSiguiente>;` | XP **anterior** al intento | `JX\|62;10;1911;1911;2330;` | `GAME_SEND_JX_PACKET` `SocketManager.java:1864-1870`; `JobAction.java:1579` | solo en SC o SN (`:1570`), con XP ganada > 0 (`ModernFmRuntime.addXp` la difiere, `MFR:36`) |
| 3 | `cs<font color='#095DAB'>Chances [SC n%\| SN n%\| EC n%]</font>` | probabilidades del intento | `Chances [SC 80%\| SN 19%\| EC 1%]` | `JobAction.java:1583` (`COULEUR_INFO`) | siempre |
| 4 | `cs<font color='#009404'>+ <n> <efecto></font>` o `cs<font color='#A82214'>- <n> <efecto></font>`; también `- <n> pozo` | cambios del intento, uno por línea, en español | `+ 1 Suerte`, `- 1 Vitalidad`, `- 3.0 pozo` | `JobAction.java:1632`, `:1832-1875` (`COULEUR_SUCCES` 009404, `COULEUR_ECHEC` A82214) | 0 o más; el pozo puede ir con decimales |
| 5 | `OQ<guid>\|<cantidad nueva>` o `OR<guid>` | consumo de la runa (y de la firma, con otro `OR`) | `OR568381`, `OQ568382\|1` | `SocketManager.java:1504-1533`; `JobAction.java:1640-1655` | siempre |
| 6 | `OAKO<guid hex>~<plantilla hex>~<cant hex>~<pos>~<efectos>~<rareza>;` | el objeto nuevo en la bolsa (mismo guid si la pila era de 1, guid nuevo si era de más) | `OAKO8ac3c~1fbc~1~~7b#e#0#0#0d0+14,7d#d#0#0#0d0+13,f186#64#0#0#0d0+0~100;` | `parseItem` `GameObject.java:902-909` | siempre |
| 7 | `Ow<podsUsados>\|<podsMáx>` | pods | `Ow316\|10126` | `SocketManager.java:305-306`; `JobAction.java:1661`,`:1711`,`:1759` | siempre |
| 8 | `EmKO+<guid>\|1\|<plantilla>\|<efectos>\|<rareza>` | el objeto (mesa de forjamagia) con los efectos nuevos; minúscula `Em` | `EmKO+568380\|1\|8124\|7b#e#0#0#0d0+14,…,f186#64#0#0#0d0+0\|100` | `GAME_SEND_EXCHANGE_MOVE_OK_FM` `SocketManager.java:1624-1630`; `JobAction.java:1662-1668` | siempre en el modo no repetido (`reConfigingRunes = -1`, `:1664`) |
| 9 | `IO<idPersonaje>\|+<plantilla>` (éxito) o `IO<idPersonaje>\|-<plantilla>` (fallo) | icono sobre el personaje | `IO38\|+8124`, `IO38\|-8124` | `SocketManager.java:1947-1952`; `JobAction.java:1672`,`:1718`,`:1771` | siempre |
| 10 | `EcK;<plantilla>` (SC y SN) o `EcEF` (EC) | resultado de la mesa | `EcK;8124`, `EcEF` | `JobAction.java:1673`,`:1721-1724`,`:1773` | siempre |
| 10b | `Im0183` (EC con pérdida) o `Im0117` (EC con ganancia de pozo) | aviso de pérdida o de reliquat | `Im0183` | `JobAction.java:1776-1778` | solo en EC |
| 11 | `cs<font color='#095DAB'>Resultado -> <Succes Critique\|Succes Neutre\|Echec> \| Puit restant : <n></font>` | resumen; el texto `Résultat` sale como `Resultado`, el resultado queda en francés | `Resultado -> Succes Critique \| Puit restant : 0` | `JobAction.java:1782` | siempre |
| 12 | `EMKO+<guid>\|<cant>\|<rareza>` | la mesa nativa vuelve a mostrar el objeto (mayúscula `EM`); con la mesa nativa en uso salen además las runas puestas, p. ej. `EMKO+568889\|3\|100` | `EMKO+568380\|1\|100` | `modifIngredient2` `JobAction.java:786-802`, llamado en `:1807` | siempre |
| 13 | `JX\|…` | XP **posterior** (+30 con `ITEM 8124`) | `JX\|62;10;1911;1941;2330;` | `MFR:130`, `SocketManager.java:1864` | solo si `stage.xp > 0` (SC y SN con XP; ausente en EC y con nivel 100) |
| 14 | `YFM\|<json>` | respuesta `confirmed` | ver abajo | `MFR:117,142` | siempre |

En un fallo (`EC`) no hay el `JX` previo ni el final; el pozo aparece como `- n pozo` y `Im0183`. Orden exacto de un `EC`: `OR<obj>`, `cs Chances`, `OQ<runa>` (o `OR`), `cs - n pozo`, `cs - n <efecto>`,
`OAKO<obj>`, `Ow`, `EmKO+…`, `IO38|-<plantilla>`, `EcEF`, `Im0183`, `cs Resultado -> Echec…`, `EMKO+…`, `YFM|…` (`series.jsonl`). Con la runa en el banco, `OAKO<runa>` y `OR<obj>` abren la secuencia (`bank-rune.jsonl`). Con firma (`signature.jsonl`) hay un segundo `OR<firma>`
entre el `cs` de cambios y el `OQ`, y el objeto lleva `3d9#0#0#0#<nombre del personaje>` al principio de los efectos.

El cliente debe tratar esta secuencia como informativa: el estado fiable es el JSON de `confirmed` (`object`, `before`, `runes`, `equipment`).

### JSON de `YFM` (comprobado campo a campo)

| Campo | Observado | Notas |
|---|---|---|
| `schema` | `1` | |
| `owner` | `38` | id del personaje |
| `session` | UUID | persiste entre cierres del taller (ver arriba) |
| `seq` | número | en `ready` es la última reservada; en `refused` sin reserva, la misma |
| `status` | `ready`, `confirmed`, `refused` (`uncertain` no se provocó) | |
| `notice` | texto en español | solo con `refused` |
| `runes[]` | `{template, inventory, bank, effect, bonus}` ordenado por plantilla | en `confirmed` ya con las cantidades tras el intento |
| `equipment[]` | `{guid, puit, rarity}` | solo cinturones admitidos y modificables; también los del nivel de oficio; en `confirmed` sigue incluyendo el objeto |
| `object`, `before` | `{guid, template, quantity, stats, puit, rarity}`; `stats` termina en `f186#64#0#0#0d0+0` | con pila: `before` `{guid:569101, quantity:2}` y `object` `{guid:569205, quantity:1}` (`stack.jsonl`); sin pila el guid coincide |
| `rarity` | `{raw:100, tier:0, label:"Común", percent:100, color:"#FFFFFF", reference:"7b#b#f#0#1d5+10,7d#b#f#0#1d5+10"}` | `label` en español en el Kotlin (`Común`); claves en el orden `raw, tier, label, percent, color, reference` en esta captura |
| `rune`, `effect`, `outcome`, `source` | `1525`, `123`, `"SC"`, `"inventory"` o `"bank"` | `effect` 123 = Suerte (`Rune.getCharacteristic`) |
| `refused` sin sesión | `{"schema":1,"owner":38,"status":"refused","notice":"Abre un taller de forjamagia."}` (orden fijo en Kotlin) | solo la primera vez tras arrancar el game; después, `refused` con campos de sesión |

### Respuestas de rechazo (`notice` real del Kotlin frente al Java)

| Caso | Kotlin (observado) | Java | Reserva `seq` |
|---|---|---|---|
| Sin taller / tras `EV` | «Abre un taller de forjamagia.» | «Ouvrez un atelier de forgemagie.» `MFR:39` | no |
| Serie nativa activa o taller lejos | «Taller no disponible o serie nativa activa.» | «Atelier indisponible ou série native active.» `:40` | no |
| Token falso, otra conexión, `X`/`C` sin sesión | «Sesión diferente ; ningún intento efectuado.» | «Session différente ; aucune tentative effectuée.» `:54` | no |
| Campos de más o de menos | «Comando FM inválido.» | «Commande FM invalide.» `:56` | no |
| `seq` saltado | «Orden de intentos inválido.» | «Ordre des tentatives invalide.» `:57` | no |
| `seq` igual a la última | reenvía la respuesta guardada (idéntica, sin paquetes nativos) | `:57` | n/a |
| Número mal formado en `seq` | «Identificador inválido.» (sin sesión reservada) | `number` `:65` | no |
| Número mal formado en guid, runa o firma | «Identificador inválido.» | `:65` | **sí** |
| Guid desconocido o runa fuera de la tabla | «Selecciona un objeto y una runa referenciada.» | «Sélectionnez un objet et une rune référencée.» `:70` | sí |
| Runa sin existencias | «Runa agotada en el inventario y el banco.» | «Rune épuisée dans l’inventaire et la banque.» `:74` | sí |
| Firma que no está o no es 7508 | «Signature indisponible.» | «Signature indisponible.» `:76` | sí |
| Objeto que no es del tipo del taller (p. ej. la runa como objeto) | «Esta runa o poción no está referenciada para la forjamagia.» (`MagingIngredientPolicy`) | `:82-83` | sí |
| Firma con oficio < 100 u objeto de nivel > 2 × oficio | «Nivel de oficio insuficiente.» | «Niveau de métier insuffisant.» `:84` | sí |

Con `seq` reservada el rechazo se guarda y un `C` repetido con la misma `seq` lo reenvía (`series.jsonl`: seq 7 dos veces).

### Transiciones especial y cierre (resultado del servidor ante cada candidato)

| Secuencia candidata | Respuesta del servidor | Java | Golden |
|---|---|---|---|
| `YFM\|X\|<s>` con taller abierto | **silencio**; borra la sesión | `MFR:55` | `special`, `close`, `edge` |
| `YFM\|S` tras `X` (mismo taller) | `ready` con **token nuevo** y `seq` 0 | `:51-52` | `special` |
| `YFM\|S` sin `X`, tras `EMO+`/`EMO-` nativos | `ready` con el **mismo token** y la misma `seq` | `:51` | `special` |
| `YFM\|C` con el token viejo tras `X` y `S` | `refused` «Sesión diferente…» | `:54` | `special` |
| `EV` y reabrir (`GA500` + `S`) sin `X` | **mismo token y misma `seq`** | `:51` (mismo `JobAction`) | `close` |
| `EV` y luego `YFM\|X\|<s>` | `refused` con campos de sesión; **no borra** la sesión | `:39,61` | `close` |
| `EV` y luego `YFM\|S` | `refused` con campos de sesión | `:39,61` | `close` |
| `YFM\|C` con runa y objeto puestos en la mesa nativa | se ejecuta normal; la mesa nativa del servidor se pisa (`j.ingredients.clear()`) | `:111` | `special` |
| `EMR4` (serie nativa) y `YFM\|S` a los 100 ms | `ready` (la serie aún no marcaba `isRepeat`) | `:40` | `special` |
| `YFM\|C` y `YFM\|S` durante la serie nativa | `refused` «Taller no disponible o serie nativa activa.», sin reservar `seq` | `:40` | `special` |
| `YFM\|S` al terminar la serie nativa | `ready`, mismo token | | `special` |
| Dos `S` seguidos (< 250 ms) | solo contesta el primero; uno espaciado contesta otra vez | `:52` | `bot-edge` |
| Paquete > 250 caracteres | silencio | `:43` | `bot-edge` |

La serie nativa (`EMR<n>`) es asíncrona: emite `cs La creación es instantánea, puede crear un bug de interfaz`, `EA0` y la secuencia nativa de cada vuelta (`OR`, `JX`, `Chances`, `OQ`, `OAKO`, `Ow`,
`EmKO+`, `IO`, `EcK`, `Resultado`, `EMKO+`), y termina con `Ea1`; las vueltas sin runa dan `EcEI`.

## Correcciones al texto del sprint

1. **Textos en español**: los `notice` y el `label` de rareza llegan traducidos por el Kotlin (`Común`, no `Commun`); el cliente no debe comparar textos, solo `status`. Anotado en `docs/server-issues.md`, punto 9.
2. **Sesión persistente**: el sprint (regla 3) dice que `S` crea sesión nueva si cambió el taller; en la práctica el `JobAction` se reutiliza, así que **abrir el mismo taller más tarde recupera el token y la `seq`**. T4 debe leer `seq` del `ready`, no suponer 0, y nunca reutilizar un `seq` visto.
3. **`X` después de `EV` no funciona** (contesta `refused` y no borra); va antes.
4. **Rareza decimal en `OAKO`** (`~100;`, no hex) y la ficha `EmKO+` lleva la rareza al final.
5. **Orden de claves de `Rarity`**: en el Kotlin salió siempre `raw, tier, label, percent, color, reference` (no es fijo en el Java con `Map.of`).
6. **`refused` sin sesión** solo en la primera petición tras arrancar el game; antes de crear una sesión el orden de claves es fijo (`schema, owner, status, notice`).
7. **`equipment`** incluye todos los cinturones modificables de la bolsa, no solo los del test (aquí el 512235 de Dcuno).
8. **Fallo menor del servidor** (ver `docs/server-issues.md`, punto 8): `YFM|S|` y la firma vacía final no se comportan como el Java por el `javaSplit`.

## Pendiente

- `uncertain` no se provocó (exige un error interno en la transacción).
- No se capturó el comportamiento real del Flash en «Componentes especiales», «Taller moderno» y al cerrar. La secuencia elegida arriba es la que el servidor admite sin dejar sesión huérfana.
- La firma con oficio ≥ 100 se grabó como extra (`signature.jsonl`); `refused-level` usa el nivel 10.
- El personaje quedó como estaba (`restoreWorld`): oficio, XP, banco, objetos y recibos restaurados.
