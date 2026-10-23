# Sprint 20: Héroes II (equipo con `YHT`, «Preparar la selección», seguimiento a pie, pelea compartida, transferencias y misiones sincronizadas)

| Campo | Valor |
|---|---|
| Ejecutor principal | OPUS (orquestación multisesión: planes con `grant`, formaciones, seguimiento, transferencia y UI de combate del equipo) + SONNET (protocolo `YHT`/`YHQ`, reducers mínimos de grupo, intercambio e inventario, eventos de pelea, comandos de respaldo y e2e) + SONNET (pestaña Inventarios) |
| Revisión | OPUS final; T2 a T6 y T10 (spec cerrada) pasan directas con sus checks en verde; T7 a T9 (OPUS) llevan revisión cruzada de otro OPUS sobre las tablas de tests; T11 y T12 llevan revisión con capturas |
| Depende de | 17 y 18 (combate en núcleo y en pantalla), 19 (`HeroesManager`, `HeroesHost`, lanzador, `YHQE1`, panel Héroes) |
| Carril | Serie |
| Acerca al modo Héroes | **Objetivo (corte del producto)**: el equipo se agrupa, sigue al maestro a pie, entra junto en la pelea, cada héroe juega su turno desde su socket con la vista saltando sola al héroe que juega, y se pasan objetos entre ellos sin salir de la ventana |

## Objetivo

Al terminar, con el modo Héroes activo y varias cuentas conectadas, el jugador pulsa «Preparar la selección» y el cliente ejecuta el plan de cinco etapas (`group`, `travel`, `unfollow`, `follow`, `loot-on`/`loot-off`) con autorización `grant` del maestro y confirmación del servidor por héroe, sin repetir nada solo. Los seguidores caminan detrás del maestro en la formación elegida (`compact`, `circle`, `spread`, `line`, `cross`), cada uno con su propio `GA001`. En pelea, la sesión a la que le toca entra en la cola de turnos y la vista salta a ella; al terminar, vuelve a la principal. Desde la pestaña «Inventarios» se pasan pilas de objetos de un héroe a otro con un intercambio nativo automatizado y verificado paso a paso. Los diálogos de misión de la principal se reproducen en las secundarias con `YHQ`. Si el protocolo `YHT` no está disponible, queda el respaldo de comandos `.groupe` → `.tp` → `.maitre`. Se comprueba con las tablas de reglas, `pnpm test:e2e -- sprint20` (tres cuentas: preparar, seguir, pelea completa con cambio automático de vista, transferencia y misión sincronizada) y `pnpm test:ui -- sprint20`.

## Contexto mínimo

Regla general: los sprints 21 (inventario), 22 (intercambio) y 23 (grupo) van **después** de este y ya prevén ampliar lo que deje aquí. Este sprint crea solo el subconjunto que Héroes necesita y **con los nombres exactos que esos sprints ya fijaron** (se copian abajo). Antes de crear un parser, buscar su prefijo en `PACKET_TABLE`; si existe, se amplía y no se duplica el `kind`.

### Ampliaciones de contratos de este sprint

- **Ampliación de C3** (kinds nuevos): `heroes.team` (`YHT`), `heroes.questTicket` (`YHQ`); del grupo, con los nombres del sprint 23: `party.invite` (`PIK`), `party.inviteError` (`PIE`), `party.create` (`PCK`), `party.leader` (`PL`), `party.members` (`PM`), `party.refused` (`PR`), `party.leave` (`PV`); del intercambio, con los nombres del sprint 22: `exchange.request` (`ERK`), `exchange.requestError` (`ERE`), `exchange.create` (`ECK`), `exchange.localMove` (`EMK`), `exchange.distantMove` (`EmK`), `exchange.ready` (`EK`), `exchange.leave` (`EV`); del inventario, con los nombres del sprint 21: `item.add` (`OAKO`), `item.change` (`OCO`), `item.remove` (`OR`), `item.quantity` (`OQ`), `item.move` (`OM`), `item.weight` (`Ow`). Emisores `out.heroes.{teamRead, teamQuests, teamSets, teamConsumables, teamAction, questReplay}`.
- **Ampliación de C4**: `SessionState.demonis.heroTeam = { replies: ReadonlyMap<string, HeroTeamReply> /* FIFO, máx. 32 */, questTickets: ReadonlyArray<{ characterId: string; ticket: string; at: number }> /* máx. 8 */ }`; `SessionState.party: PartyState | null` y `SessionState.exchange: ExchangeState | null` con el subconjunto de T4 (campos con los nombres de los sprints 22 y 23); `InventoryState.items` con `ItemInstance` (firma del sprint 21). Selector nuevo `selectHeroFightView(state)` (T1). Módulos nuevos en `game-core/src/heroes/`: `team-client.ts`, `dashboard.ts`, `messages.ts`, `plans.ts`, `preparation.ts`, `fight-events.ts`, `formation.ts`, `follow.ts`, `transfer.ts`, `quest-sync.ts`.
- **Ampliación de C4 (intenciones)** en `intents/heroes.ts`: `heroTeamRead{uuid}`, `heroTeamQuery{uuid, what:"sets"|"consumables"}`, `heroTeamAction{uuid, action, seq, args}`, `heroQuestReplay{characterId, ticket}`, `teamCommand{command}`; en `intents/exchange.ts` (nombres del sprint 22): `requestTrade{playerId}`, `acceptTrade`, `offerItem{guid, quantity}`, `toggleReady`, `leaveExchange`.
- **Ampliación de C8**: `useHeroTeam()` devuelve `{ dashboard, plan, follow, transfer }` (instantáneas de T6 a T9).
- Si el `Clock` del sprint 03 no tiene temporizadores, T1 lo amplía con `setTimeout(cb, ms): () => void` (los tests usan un reloj simulado; nunca `sleep`).

### `YHT`: protocolo de equipo (VERIFICADO `feature/heroes/HeroTeamProtocol.java`, `HeroTeamActions.java`)

Solo se acepta si la conexión mandó antes `YHQE1` (`game/GameClient.java:392-393`; el sprint 19 ya lo manda tras `ASK`).

C→S (cada parámetro tras la acción va codificado con `encodeURIComponent`; el servidor aplica `URLDecoder.decode` UTF-8, `HeroTeamProtocol.java:27`):

| Línea | Cuándo | Fuente |
|---|---|---|
| `YHT\|<uuid>\|read` | Foto del estado del héroe | `HeroTeamProtocol.java:33-36` |
| `YHT\|<uuid>\|quests\|<token>\|<página>` | Diario paginado (10 por página; token vacío en la página 0; caduca a los 30 s) | `:24`; `HeroTeamJournal.java:106-130` |
| `YHT\|<uuid>\|sets` | Conjuntos rápidos | `:25` |
| `YHT\|<uuid>\|consumables` | Consumibles permitidos (plantillas 468 y 580) | `:26`; `HeroTeamActions.java:123-128` |
| `YHT\|<uuid>\|<acción>\|<seq>\|<arg1>[\|<arg2>]` | Acción (`grant`, `group`, `follow`, `travel`, `unfollow`, `loot-on`, `loot-off`, `world-follow`, `quickset`, `consume`) | `:27`; `HeroTeamActions.java:36-64` |

- `<uuid>`: 36 caracteres `[0-9a-f-]`, nuevo por petición (`crypto.randomUUID()`, inyectado como `uuid()` en los tests). Línea total ≤ 2048 caracteres; si no, el servidor la ignora sin responder (`HeroTeamProtocol.java:20`).
- `<seq>`: entero **estrictamente creciente por conexión**, compartido por todas las acciones de esa conexión; si no es mayor que el último, `refused` «Séquence périmée» (`HeroTeamActions.java:43`). Un `uuid` repetido con la misma petición devuelve el resultado guardado; con otra petición, `uncertain` (`:41-42`). El contador vive en el `TeamClient` de cada `Session`, que se crea por conexión, así que vuelve a 1 al reconectar.
- `read` se limita a **una cada 400 ms por personaje**; si va más rápido, el servidor **no responde** (`HeroTeamProtocol.java:35`).

S→C: `YHT|<uuid>|<json>`. Se separa en el primer `|` tras los 36 caracteres del uuid; el resto es JSON sin codificar (Jackson), como mucho 65 536 caracteres. Error: `{"error":"Réponse indisponible ; ne pas répéter automatiquement"}` (`:30`) o `{"error":"État temporairement indisponible"}` (`:37`).

Foto `read` (`HeroTeamProtocol.java:45-77`), ejemplo:

```
YHT|1b4e28ba-2fa1-11d2-883f-0016d3cca427|{"character":"123","name":"Mully","level":133,"observedAt":1759999999999,"hp":1176,"hpMax":1176,"energy":7466,"energyMax":10000,"pods":10235,"podsMax":11191,"kamas":"3042378","job":null,"map":{"id":7438,"x":6,"y":-24},"group":[101,102],"chief":101,"master":101,"worldManaged":true,"worldFollowing":true,"cell":284,"worldBusy":null,"fight":null,"pa":null,"pm":null}
```

- `master`: id del maestro si el personaje es esclavo; su propio id si tiene esclavos; si no, `null` (`:55-58`). Es la **única** fuente de verdad del maestro confirmado.
- `worldBusy`: `null` o el motivo (`HeroTeamActions.java:29-35`): «Personnage déconnecté», «Personnage en combat», «Personnage occupé» (intercambio, ausente o acción en curso), «Personnage indisponible» (muerto o sin mapa).
- En combate, `fight = {id, state, actor, next, spectator, dead, actorInfo:{id,name,summon,dead}, nextInfo, disconnected, carried, carrying}` y `hp`, `hpMax`, `pa`, `pm` pasan a ser los del luchador (`:62-75`).

Resultado de acción: `{"character":"123","status":"confirmed"|"already"|"refused"|"uncertain"|"partial","message":"…"}` (`HeroTeamActions.java:28`); `grant` añade `"grant":"<uuid>"` (`:71`); `sets` añade `"sets":[{"number":0..9,"name":"…","fingerprint":"<sha256 hex>"}]`; `consumables` añade `"items":[{"id":"<guid>","template":468|580,"name":"…","quantity":n}]`.

### Autorización `grant` y reglas de cada acción (VERIFICADO `HeroTeamActions.java:56-117`)

1. Toda acción salvo `world-follow` se rechaza si quien la manda no está disponible (`worldBusy` distinto de `null`) (`:56`).
2. El **maestro** manda `YHT|<uuid>|grant|<seq>|<acción>|<id1,id2,…>` con `acción ∈ group|follow|travel|unfollow|loot-on|loot-off` y de 1 a 8 ids positivos. Respuesta `confirmed` con `grant`, válido **30 s** (`:65-72`).
3. **Cada destinatario**, desde su propio socket, manda `YHT|<uuid>|<acción>|<seq>|<grant>`. El servidor rechaza si: el grant no existe, caducó, es de otra acción, el maestro cambió de socket o el destinatario no está en él (se consume al usarlo) (`:78`); el maestro no está disponible («Maître : …», `:79`); IP distinta (`:81`).
4. Si el destinatario es el propio maestro y la acción no es `unfollow`: `already` «Maître du plan» (`:80`).

| Acción | Regla | Fuente |
|---|---|---|
| `group` | `already` si ya está en el grupo del maestro; `refused` si está en otro grupo o el grupo tiene 8; crea el grupo o se une. Llegan `PCK`, `PL`, `PM+` al destinatario (y al maestro si se crea) y `PR` al maestro | `:83-91` |
| `loot-on`/`loot-off` | Mismo grupo; exige ser esclavo de ese maestro; `already` si no cambia | `:92-99` |
| `unfollow` | `already` si no sigue a nadie o ya sigue a este maestro; si no, deja al maestro anterior | `:100-103` |
| `travel` | `already` si está en el mapa del maestro; `refused` si alguno tiene `cantTP`, o es mazmorra, o la celda del maestro no es transitable; teletransporte a mapa y celda del maestro | `:104-109` |
| `follow` | Mismo mapa; `refused` si el maestro sigue a otro o si el destinatario ya tiene seguidores; `already` si ya lo sigue; pasa a esclavo (`setSlaveLeader` + `addSlave`) | `:110-116` |
| `world-follow` | Un argumento `0`, `1` o `legacy`; configura solo la propia conexión; siempre `confirmed` | `:50-55`; `client/Player.java:380-387` |

Efectos del modelo esclavo (R §8.3, VERIFICADO): los esclavos en el mismo mapa entran **solos** en la pelea PvM del maestro (`area/map/GameMap.java:1776-1811`); `GR1`/`GR0` del maestro marca a los esclavos (`game/GameClient.java:7514-7546`); el servidor **no** mueve a los esclavos al andar (`GameClient.java:6455-6465`, comentado); con `world-follow 1` el servidor tampoco los arrastra en teletransportes de celda (`other/Action.java:324-350`) pero sí en zaap (`client/Player.java:5578-5607`).

### Plan «Preparar la selección» (VERIFICADO `Demonis/03-retro/heroes/team-actions.cjs`, clase `TeamActions`)

- Tipos de plan: `prepare` = etapas `["group","travel","unfollow","follow", loot ? "loot-on" : "loot-off"]`; `follow` = `["unfollow","follow"]`; `group` y `travel` = una etapa.
- Preparar (`plan()`): exige al menos un seleccionado (`heroes.preferences.selected`) y, para estos cuatro tipos, que el **maestro previsto esté en la selección**. Captura por héroe `{ sessionId, epoch, characterId, name }`. Devuelve `{ token, kind, master, expiresIn: 60, entries:[{ id, name, label, problem }] }`. Solo hay un plan guardado a la vez.
- Ejecutar (`run(token)`): rechaza si hay otro en marcha, si el plan pasó de 60 s, si la selección o la identidad (epoch y personaje) de algún héroe cambió, o si cambió el maestro previsto. Para cada etapa: `grant` del maestro con los ids de **todos** los objetivos; si falla, todos los no bloqueados quedan `refused` «Plan no autorizado: …» y se para. Después, por orden de selección, cada objetivo no bloqueado manda su acción con el grant. Un resultado distinto de `confirmed` o `already` **bloquea** a ese héroe para las etapas siguientes. Sin respuesta en el plazo: `uncertain`, que también bloquea. **Nunca se repite nada automáticamente.**
- Al terminar: se invalida la caché del panel (`dashboard`) y se guarda la lista de resultados `{ id, name, action, status, message }`.

### Respaldo por comandos (VERIFICADO `team-preparation.cjs`; `command/CommandPlayer.java`)

`[".groupe", ".tp", ".maitre"]` (más `.ipdrop` si se pide), 1 s entre comandos, enviados como chat nativo `BM*|<comando>|` por la sesión **activa**, que será el maestro. Solo si: el modo Héroes está activo, la sesión activa está conectada y con personaje, y **ninguna** sesión está en combate; se vuelve a comprobar antes de cada comando. Un comando enviado no es una confirmación: el resultado se lee en el chat. `.groupe` (`CommandPlayer.java:992-1050`), `.tp` (`:1052-1098`), `.maitre` (`:1336-1403`), `.ipdrop` (`:800-815`); el servidor responde `BN` y mensajes `cs` (`GameClient.java:2271-2274`).

### Eventos de pelea para `HeroesManager` (D §2.4)

| Evento | Cuándo (comparando `prev` y `next` de una sesión) | Datos |
|---|---|---|
| `fight-start` | `selectHeroFightView` pasa de `null` a no `null` (llegó `GJK`) | |
| `turn-start` | Cambia `turnSerial` (llegó un `GTS<id>\|<ms>\|<n>`, `common/SocketManager.java:949-968`) | `actorId: String(id)`, `controllable` (abajo) |
| `turn-end` | Llega `GTF<id>` (`SocketManager.java:1128-1140`) o cambia `turnSerial` con turno anterior abierto | `actorId` del turno anterior |
| `fight-end` | `selectHeroFightView` pasa a `null` o a `phase:"ended"` (`GE`, sin `GV` después, R §4.2) | |

`controllable = !spectator && (actorId === ownFighterId || actorId === controlledId)`. `ownFighterId` es el id del personaje. `controlledId` es el que fija `AI<id>` dentro de la pelea si el sprint 18 lo parsea (cambio de control, D §3.17); si no, `null`. Ver pregunta abierta 1.

### Seguimiento a pie (VERIFICADO `Demonis/03-retro/heroes/world-follow.cjs`; el algoritmo de formación **no** está desensamblado: se diseña en T7)

- Preferencias en `heroes.preferences.follow` (sprint 19): `enabled`, `resume`, `formation ∈ compact|circle|spread|line|cross`, `graphics ∈ complete|light|performance|legacy`, `members[]` con `enabled` por héroe.
- Preferencia del servidor por conexión: `world-follow` con `1` (seguimiento activado y gráficos no `legacy`), `legacy` (gráficos `legacy`) o `0` (seguimiento desactivado para ese héroe). Se manda una vez por conexión y cada vez que cambia la configuración de ese héroe; si no llega `confirmed`, el héroe queda «Suspendido: preferencia del servidor sin confirmar».
- **Maestro efectivo** (`leader()`): el personaje al que más sesiones apuntan en `master` de su última foto `read`; si nadie, el maestro previsto (`heroes.preferences.master`) si está conectado; si no, la principal. Es el que usa el atajo `leader` (sprint 19).
- **Ruta del maestro**: cuando la sesión del maestro recibe su propio movimiento `GA<gaId>;1;<idMaestro>;<camino>` (sprint 14), la ruta es `{ map, cell: última celda del camino, exit: celda.isTrigger }`. Cuando el maestro llega a un mapa nuevo, sus seguidores que entran en ese mapa siguen su última ruta en él.
- **Para cada seguidor** (orden de hueco, 45 ms entre uno y otro): se salta si está en pelea, si no está configurado, si está desactivado, si tiene una orden pendiente o una suspensión, si está en otro mapa o si está ocupado. Si no, calcula su celda (T7), manda `GA001` con su propio `moveTo` (sprint 14) y espera: llegada (`GKK` propio enviado) = asentado; `GA;0` = rechazado → «Suspendido: desplazamiento rechazado»; llega a otra celda del mismo mapa → «Suspendido: trayecto interrumpido»; sin respuesta en **20 s** → «Suspendido: resultado incierto». Si la ruta es salida (`exit`), todos van a la **misma** celda de salida y no se reserva.
- Ocupado (suspende): pelea o espectador, muerto, intercambio abierto, diálogo con PNJ, acción en curso (`pending` del sprint 14). Si `resume=true`, al terminar la ocupación se sigue la última ruta del maestro; si `resume=false`, queda «Suspendido: reanudación manual». Un rechazo nunca se repite solo; el botón «Reanudar» de la tarjeta limpia la suspensión.
- Estados del seguidor (textos de la UI): «Desconectado», «Combate», «Suspendido: <motivo>», «Preferencia de seguimiento por confirmar», «Seguimiento desactivado», «Posición por actualizar», «Sin maestro efectivo», «Desincronizado: otro mapa», «Sigue al maestro», «Mismo mapa».
- **Reunir a pie** (`gather(ids)`): ruta artificial en la celda actual del maestro, solo para los ids indicados, aunque el seguimiento esté desactivado.
- Gráficos: `complete` = animación normal; `light` = los héroes del equipo siempre corren; `performance` = en la vista activa, los movimientos de los **otros** héroes del equipo se pintan como colocación directa en la celda final; `legacy` = no se camina en el mismo mapa (el servidor arrastra al cambiar de mapa).

### Transferencia de objetos entre héroes (VERIFICADO `inventory-transfer.cjs::runBatch`; paquetes VERIFICADOS en Java)

Requisitos: dos sesiones distintas, conectadas, en el **mismo mapa**, fuera de combate y **sin intercambio abierto**; cada pila: `position === -1` y cantidad suficiente; de 1 a 5000 pilas sin guids repetidos; sin kamas.

| Paso | Quién | Envío | Espera (sondeo del estado cada 200 ms, máx. 40 intentos por etapa) |
|---|---|---|---|
| 1 Invitación | donante o receptor (elección del usuario, porque el servidor impide que un no-staff invite al staff: `GameClient.java:5723-5728`) | `ER1\|<idOtro>` (`GameClient.java:5710-5741`) | los dos con `exchange.peerId` = el otro (`ERK<idQuienPide>\|<idOtro>\|1` a ambos, `SocketManager.java:1595-1600`) |
| 2 Aceptar | el otro | `EA` (`GameClient.java:3228-3250`) | los dos con `exchange.phase === "open"` (`ECK1` a ambos) |
| 3 Añadir (por pila) | donante | `EMO+<guid decimal>\|<cantidad>` | contenido **exacto** en los dos lados: local del donante y distante del receptor iguales a las pilas añadidas, sin nada más y kamas 0 (`EMKO+<guid>\|<cant>\|<rareza>` al donante, `EmKO+<guid>\|<cant>\|<plantilla>\|<efectos>\|<rareza>` al receptor; cada movimiento manda `EK0<id>` a los dos) |
| 4 Listo donante | donante | `EK` | contenido exacto y `ready.local` del donante (`EK1<idDonante>`) |
| 5 Listo receptor | receptor | `EK` | los dos sin intercambio y con resultado `done` (`EVa` a ambos) |
| Fallo | ambos | `EV` | se guarda un diagnóstico en memoria |

- Errores: `ERE<c>` en cualquiera (`O` ya en intercambio, `E` imposible, etc., `SocketManager.java:1602-1606`) para la transferencia con «Intercambio rechazado por el servidor: <c>». Sin confirmación en una etapa: «Sin confirmación del servidor (<etapa>): revisa las bolsas y el chat antes de repetir».
- Nunca se invierte la invitación ni se repite tras un rechazo.

### Misiones sincronizadas `YHQ` (VERIFICADO `feature/heroes/HeroQuestSync.java`)

- S→C `YHQ|<idPersonajeOrigen>|<ticket uuid>` llega a la sesión que habló con el PNJ cuando un `DC`/`DR` inicia, avanza o termina una misión (`HeroQuestSync.java:37-62`; enganche en `GameClient.java:2837, 2841`).
- Solo se reenvía si llega a la **principal**, conectada y fuera de combate (`quest-sync.cjs`). Se reenvía a cada secundaria conectada, con personaje y fuera de combate: C→S `YHQ|<idPersonajeOrigen>|<ticket>`.
- El servidor (`replay`, `:63-88`) exige misma IP, mismo mapa, el PNJ presente, el personaje libre, ticket de menos de 30 s y un uso por personaje; si no, no responde nada o manda `cs` con «Quête Héros non synchronisée…». Si lo acepta, repite el diálogo (`DCK`/`DQ`… y `DV`, `GameClient.java:2860-2875`) y manda `cs` «Quête Héros synchronisée…» o «Quête Héros inchangée…».

### Textos del servidor en francés

El usuario no lee francés. `heroes/messages.ts` traduce los `message` de `YHT` y los cuatro `cs` de `YHQ` con esta tabla (coincidencia exacta o por prefijo; lo que no esté en la tabla se muestra tal cual con «(servidor)» detrás y se apunta en `docs/backlog.md`):

| Francés (Java) | Español |
|---|---|
| `Personnage déconnecté` / `Personnage en combat` / `Personnage occupé` / `Personnage indisponible` | Personaje desconectado / Personaje en combate / Personaje ocupado / Personaje no disponible |
| `Préférence de suivi reçue` | Preferencia de seguimiento recibida |
| `Plan invalide` / `Destinataires invalides` / `Trop de plans en attente` | Plan no válido / Destinatarios no válidos / Demasiados planes pendientes |
| `Plan autorisé pendant 30 secondes` | Plan autorizado durante 30 segundos |
| `Autorisation absente` / `Autorisation absente, périmée ou déjà consommée` | Falta la autorización / Autorización ausente, caducada o ya usada |
| `Maître : <x>` / `Maître du plan` | Maestro: <x traducido> / Maestro del plan |
| `Restriction native : adresses différentes` | Restricción del servidor: direcciones IP distintas |
| `Déjà dans ce groupe` / `Déjà dans un autre groupe ; aucune sortie automatique` / `Groupe complet` / `Groupe rejoint` | Ya está en este grupo / Ya está en otro grupo; no se le saca automáticamente / Grupo completo / Se ha unido al grupo |
| `Même groupe requis` / `Suivi du maître requis pour le butin` | Tiene que estar en el mismo grupo / Para el botín tiene que seguir al maestro |
| `Butin échangeable vers le maître` / `Butin conservé par ce personnage` | Botín al maestro / El personaje conserva su botín |
| `Suivi actuel compatible` / `Ancien suivi interrompu pour ce personnage sélectionné` | El seguimiento actual ya es compatible / Seguimiento anterior interrumpido |
| `Déjà sur la carte du maître` / `Téléportation interdite sur ces cartes` / `Destination non praticable` | Ya está en el mapa del maestro / Teletransporte prohibido en estos mapas / Destino no transitable |
| `Carte du maître rejointe (règle native .tp, sans coût)` / `Téléportation non confirmée` | Ha llegado al mapa del maestro (regla .tp, sin coste) / Teletransporte sin confirmar |
| `Même carte requise pour le suivi` / `Le maître prévu suit déjà un autre maître` | Para seguir hay que estar en el mismo mapa / El maestro previsto ya sigue a otro maestro |
| `Suivi déjà actif` / `Ce personnage dirige déjà des suiveurs ; aucun changement implicite` | El seguimiento ya está activo / Este personaje ya dirige seguidores; no se cambia nada |
| `Suivi et entrée en combat activés vers <nombre>` | Seguimiento y entrada en combate activados hacia <nombre> |
| `Séquence périmée ; aucune répétition` / `Reçu incompatible ou action encore en cours ; aucune répétition` | Secuencia caducada; no se repite / Recibo incompatible o acción en curso; no se repite |
| `Action ou paramètres non autorisés` / `Résultat non confirmé ; vérifier l'état du personnage avant toute nouvelle action` | Acción o parámetros no permitidos / Resultado sin confirmar; revisa el personaje antes de repetir |
| `Réponse indisponible ; ne pas répéter automatiquement` / `État temporairement indisponible` | Respuesta no disponible; no se repite / Estado no disponible por ahora |
| `Quête Héros synchronisée…` / `Quête Héros inchangée…` / `Quête Héros non synchronisée…` | Misión sincronizada con sus propios requisitos y recompensas / Misión sin cambios / Misión no sincronizada: personaje ocupado o lejos del PNJ |

## Entregables

| Ruta | Qué es |
|---|---|
| `fixtures/golden/heroes/*.jsonl` | Capturas de `YHT`, `YHQ`, grupo por `group` y comandos (T2) |
| `fixtures/golden/exchange/hero-transfer.jsonl`, `fixtures/golden/item/inventory-basic.jsonl` | Intercambio entre héroes e inventario (T2) |
| `fixtures/scenarios/sprint20-fight-3.jsonl` | Pelea de tres héroes grabada (T2), para réplica y capturas |
| `packages/protocol/src/packets/heroes.ts` | `heroes.team`, `heroes.questTicket` y emisores |
| `packages/protocol/src/packets/party.ts`, `exchange.ts`, `item.ts`, `packages/protocol/src/items/itemString.ts` | Subconjuntos de T4 con los nombres de los sprints 21 a 23 |
| `packages/game-core/src/state/party.ts`, `exchange.ts`, `inventory.ts` | Reducers mínimos (T4) |
| `packages/game-core/src/heroes/{team-client,dashboard,messages}.ts` | Cliente `YHT` y foto del equipo (T3) |
| `packages/game-core/src/heroes/fight-events.ts`, `selectors/heroFight.ts` | Eventos de pelea y `selectHeroFightView` (T1, T5) |
| `packages/game-core/src/heroes/{plans,preparation,quest-sync}.ts` | Planes, respaldo por comandos y misiones (T6, T10) |
| `packages/game-core/src/heroes/{formation,follow}.ts` | Formaciones y seguimiento (T7, T8) |
| `packages/game-core/src/heroes/transfer.ts` | Transferencia (T9) |
| `packages/ui/src/heroes/{ReadySection,FollowSection,InventoriesTab,TurnQueueStrip}/` | UI (T11, T12) |
| `docs/heroes.md` (ampliado) y `docs/heroes-formations.md` | Invariantes I8 a I13 y diseño de formaciones |
| `tools/bot/e2e/sprint20-*.e2e.ts` | E2E con tres cuentas |
| `apps/desktop/e2e/sprint20.spec.ts`, `apps/desktop/e2e/visual/heroes-ii.spec.ts` | Cambio automático de vista en pelea y capturas |
| `sprints/reports/sprint-20.md` | Informe |

## Tareas

### T1: contrato de Héroes II y vista de pelea por sesión (OPUS, arquitectura multisesión de la que dependen T3 a T12)

- **Lectura:** `docs/heroes.md` (sprint 19); `docs/CONTRACTS.md` §C3, §C4 y §C8; este sprint, «Ampliaciones de contratos» y «Eventos de pelea»; `packages/game-core/src/state/fight.ts` (sprint 17).
- **Pasos:**
  1. Tipos en `heroes/types.ts` (ampliando los del 19): `HeroTeamReply`, `HeroTeamSnapshot` (campos de la foto `read`), `ActionStatus`, `PlanKind`, `PlanEntry`, `PlanResult`, `FollowRoute`, `FollowRowStatus`, `TransferRequest`, `TransferProgress`, `HeroFightView = { fightKey: string; phase: "placement"|"active"|"ended"; actorId: number|null; turnSerial: number; ownFighterId: number; controlledId: number|null; spectator: boolean }`. Firmas de `createTeamClient`, `createTeamDashboard`, `createTeamPlanner`, `createTeamPreparation`, `deriveHeroFightEvents`, `formationTarget`, `createWorldFollow`, `createInventoryTransfer`, `createQuestSync`; cuerpos que lanzan `not implemented`.
  2. `selectHeroFightView(state)` sobre el `FightState` del sprint 17: si a `FightState` le falta `turnSerial` (contador que sube en **cada** `GTS`, aunque repita el actor) o `controlledId`, añadirlos en su reducer como Ampliación de C4, con test.
  3. Ampliar `docs/heroes.md` con: diagrama (`Session` × N → `TeamClient` / `WorldFollow` / `InventoryTransfer` → intenciones de **su** sesión), e invariantes (I8) cada petición sale por el socket del héroe al que afecta, nunca por otro; (I9) nada se repite tras `refused` o `uncertain`; (I10) cada orquestador captura `{sessionId, epoch, characterId}` y aborta si cambia; (I11) un único plan y una única transferencia a la vez; (I12) el maestro confirmado sale de `read`, el previsto nunca es autoridad; (I13) en pelea, cada héroe juega desde su socket (sin `.onewindows`).
- **Checks nombrados:** `pnpm check` con los tipos; `selectHeroFightView: counts every GTS`, `selectHeroFightView: null outside fight`; `docs/heroes.md` enumera I8 a I13.
- **Test primero:** no.

### T2: capturas de Héroes, intercambio e inventario (SONNET, captura con el bot y el oráculo)

- **Lectura:** `tools/oracle-proxy/CAPTURAS.md` (sprint 01); `tools/bot/README.md`; C9; este sprint, tablas de `YHT`, «Transferencia» y «Misiones».
- **Pasos:**
  1. Con el bot (tres sesiones `dctest1`..`dctest3`, `YHQE1` enviado, registro de líneas en formato C9) graba en `fixtures/golden/heroes/`: `read.jsonl` (`read` fuera de pelea y otro en pelea), `read-rate.jsonl` (dos `read` a menos de 400 ms: el segundo sin respuesta), `grant-group.jsonl` (`grant` + `group` de dos destinatarios, con los `PCK`/`PL`/`PM+`/`PR` que lleguen), `prepare.jsonl` (las cinco etapas), `refused.jsonl` (seq repetido, grant caducado tras 31 s, `follow` en otro mapa), `world-follow.jsonl` (`0`, `1`, `legacy`), `sets-consumables.jsonl`, `quests.jsonl` (páginas 0 y 1), `commands.jsonl` (`.groupe`, `.tp`, `.maitre` con sus `BN` y `cs`).
  2. `quest-sync.jsonl`: elige en la BD local (`127.0.0.1:3307`) un PNJ que dé una misión en un mapa accesible y anótalo (mapa, celda, plantilla, pregunta y respuesta). Diálogo de la principal hasta recibir `YHQ|…`, reenvío desde las otras dos y respuesta del servidor.
  3. `fixtures/golden/exchange/hero-transfer.jsonl`: intercambio `dctest2` → `dctest3` de dos pilas (`ER1`, `ERK`, `EA`, `ECK1`, `EMO+` ×2, `EMK`, `EmK`, `EK0`, `EK` ×2, `EK1`, `EVa`, y los `OAKO`/`OR`/`OQ` posteriores). Antes, dale objetos con la consola admin (`ITEM <plantilla> <cantidad>`, comprobar la sintaxis en `command/CommandAdmin.java:2159`). `fixtures/golden/item/inventory-basic.jsonl`: `ASK` con objetos, `OAKO`, `OQ`, `OR`, `OM`, `Ow`.
  4. `fixtures/scenarios/sprint20-fight-3.jsonl`: tres sesiones tras `prepare`, la principal genera un grupo débil en su celda (`SPAWN <idMonstruo>,<nivelMin>,<nivelMax>`, formato de `entity/monster/Monster.java:944-958`; elige en la BD un monstruo de nivel 1 a 5 y anótalo) y lo ataca; graba de `GJK` a `GE` en las tres sesiones. Anota en el informe si los esclavos reciben `GJK` sin hacer nada y cuánto tardan.
  5. Si se puede, una pelea con `.controlinvo` y un hechizo de invocación para ver si llegan `AI`/`Aa` al dueño (pregunta abierta 1); si no, anótalo como no capturado.
- **Checks nombrados:** cada fichero con al menos una línea `in`; `oracle-proxy lint fixtures` en verde; informe con la tabla del PNJ de misión, el monstruo usado y los tiempos de entrada de los esclavos.
- **Test primero:** no.

### T3: protocolo `YHT`/`YHQ`, `TeamClient` y foto del equipo (SONNET, parsers y correlación con spec cerrada)

- **Lectura:** este sprint, «`YHT`: protocolo de equipo», «Autorización `grant`» y «Textos del servidor en francés»; C3 y C4; `fixtures/golden/heroes/` (T2); `packages/game-core/src/heroes/types.ts` (T1).
- **Pasos:**
  1. Parsers: `YHT|<uuid>|<resto>` → `{ kind:"heroes.team", uuid, json: unknown|null, raw }` (`json = null` si no es JSON válido o pasa de 65 536); `YHQ|<id>|<ticket>` → `{ kind:"heroes.questTicket", characterId, ticket }` (ticket `[0-9a-f-]{36}`; si no, `malformed`). Comentario `HeroTeamProtocol.java:29` y `HeroQuestSync.java:61`.
  2. Emisores: `teamRead(uuid)`, `teamQuests(uuid, token, page)`, `teamSets(uuid)`, `teamConsumables(uuid)`, `teamAction(uuid, action, seq, args)` (cada arg con `encodeURIComponent`; lanza si la línea pasa de 2048), `questReplay(characterId, ticket)`.
  3. Reducer: `heroes.team` guarda la respuesta en `demonis.heroTeam.replies` (FIFO de 32); `heroes.questTicket` en `questTickets` (FIFO de 8).
  4. `createTeamClient({ session, clock, uuid })`: `request(kind, action?, args?) → Promise<HeroTeamReply>`; asigna `seq` creciente desde 1 solo a acciones; como mucho 16 peticiones pendientes (la 17.ª se rechaza localmente con `busy`); timeout de 10 s → `{ status:"uncertain", message:"Sin confirmación del servidor; no se repite" }`; respuesta con `error` o con `character` distinto del de la sesión → rechazo; las acciones se rechazan localmente si la sesión está en pelea (salvo `world-follow`). `read` respeta 400 ms entre envíos por sesión (si se pide antes, se espera al hueco en vez de enviar).
  5. `createTeamDashboard({ manager, clients, clock })`: `read(sessionId, force)` guarda la última foto por sesión con la identidad `epoch:characterId`; descarta fotos de otra identidad; `relation(id)` = `String(master ?? "")`; se refresca en cada evento `world`, `fight-end` y al terminar un plan, y cada 10 s mientras el panel Héroes está abierto (`setPanelOpen(bool)`).
  6. `messages.ts`: `translateServerMessage(fr)` con la tabla del contexto.
- **Checks nombrados:** `parses YHT with json containing pipes`, `parses YHT error json`, `rejects YHQ with bad ticket`, `teamAction encodes args and caps 2048`, `TeamClient: seq strictly increases per connection`, `TeamClient: read waits 400ms gap`, `TeamClient: timeout yields uncertain without resend`, `TeamClient: refuses 17th pending`, `TeamDashboard: drops snapshot of old epoch`, `translateServerMessage: prefix with name`, golden `heroes/*` en verde.
- **Test primero:** no (spec cerrada; goldens primero por la regla 9).

### T4: grupo, intercambio e inventario mínimos con los nombres de los sprints 21 a 23 (SONNET, reducers con spec cerrada)

- **Lectura:** este sprint, «Ampliaciones de contratos» y «Transferencia»; `sprints/sprint-21-personaje.md` §«Formato del objeto» y §«Guid»; `sprints/sprint-22-pnj-intercambio.md` §«Petición e intercambio»; `sprints/sprint-23-social.md` §«Grupo»; `fixtures/golden/exchange/hero-transfer.jsonl` y `item/inventory-basic.jsonl` (T2).
- **Pasos:**
  1. `items/itemString.ts`: `parseItemString` y `parseItemList` con la **firma exacta** del sprint 21 T2 (`ItemInstance = { guid, templateId, quantity, position, effects: ItemEffect[], rarity:{raw, tier}, raw }`; guid, plantilla, cantidad y posición en hex; rareza en decimal; quitar `f186`). Si el sprint 04 ya dejó `parseItemList`, se reutiliza.
  2. Inventario: `item.add`, `item.change`, `item.remove` (guid **decimal**), `item.quantity`, `item.move` (posición vacía = -1), `item.weight`. `InventoryState.items: ReadonlyMap<number, ItemInstance>` cargado desde `ASK` y actualizado con esos kinds; `pods:{used,max}`.
  3. Grupo (`PartyState` del sprint 23 T2, solo los campos `leaderId`, `leaderName`, `members`, `invite`): `PCK<nombreJefe>`, `PL<idJefe>`, `PM+<m>|<m>…`, `PM~<m>`, `PM-<id>` con `<m> = <id>;<nombre>;<gfx>;<c1>;<c2>;<c3>;<accesorios>;<pdv>,<pdvMax>;<nivel>;<iniciativa>;<prospeccion>;0` (colores en **decimal**, `SocketManager.java:1708-1745`), `PV`, `PR`, `PIK`, `PIE<c><nombre>`. Ejemplo: `PM+101;Aeren;10;16711680;0;255;,,,,;245,245;12;300;100;0`.
  4. Intercambio (`ExchangeState` del sprint 22 T3, campos `type`, `peerId`, `phase`, `requestedBy`, `local`, `distant`, `ready`, `result`): `ERK<idQuienPide>|<idOtro>|<tipo>` → `phase:"requested"`, `peerId` = el otro; `ECK<tipo>[|<datos>]` → `open`; `EMKO+<guid>|<cant>|<rareza>`, `EMKO+<guid>|<cantNueva>`, `EMKO-<guid>`, `EMKG<kamas>`; `EmKO+<guid>|<cant>|<plantilla>|<efectos>|<rareza>`, `EmKO-<guid>`, `EmKG<kamas>`; cualquier movimiento pone `ready` a falso en los dos lados; `EK1<id>`/`EK0<id>` marcan el lado de ese id; `EVa` → `result:"done"`; `EV` → `result:"cancelled"`; `ERE<c>` → `lastError`. El siguiente paquete tras `result` deja `exchange = null`.
  5. Intenciones (`intents/exchange.ts`): `requestTrade{playerId}` → `ER1|<id>`; `acceptTrade` → `EA`; `offerItem{guid, quantity}` → `EMO+<guid decimal>|<cantidad>`; `toggleReady` → `EK`; `leaveExchange` → `EV`. Reglas locales: no en pelea; cantidad entre 1 y la disponible; objeto con `position === -1`.
- **Checks nombrados:** `parses item string with rarity field`, `parses OR guid as decimal and OAKO guid as hex`, `reduces hero-transfer golden on both sides`, `resets ready on any move`, `parses PM colors as decimal`, `clears party on PV`, golden `exchange/hero-transfer` e `item/inventory-basic` en verde.
- **Test primero:** no.

### T5: eventos de pelea, cola de turnos y aviso en la ventana (SONNET, derivación pura que interpreta reglas)

- **Lectura:** este sprint, «Eventos de pelea»; `sprints/sprint-19-heroes-i.md` §«Reglas exactas de `HeroesManager`» (filas `turn-start`, `turn-end`, `fight-end`, `dispatch`); `packages/game-core/src/selectors/heroFight.ts` (T1); `fixtures/scenarios/sprint20-fight-3.jsonl` (T2).
- **Pasos:**
  1. Tests primero con tablas de pares `prev`/`next` sintéticos y con el escenario de T2; salida en rojo en el informe.
  2. `deriveHeroFightEvents(prev, next, seq)` con la tabla del contexto; se encadena en `HeroesHost` tras `deriveHeroEvents` del sprint 19 (mismo `seq`, así que la secuencia sigue siendo estrictamente creciente). Orden dentro de un mismo cambio: `turn-end` antes que `turn-start`; `fight-end` siempre el último.
  3. Escenario de integración: reproducir las tres sesiones del escenario en un `HeroesManager` real con `autoSwitch=true` y comprobar que `activeId` es en cada `GTS` la sesión cuyo personaje juega, y que tras `GE` vuelve a `h1`.
  4. `turnAttention({ notice, focused, name })` → `{ title: string|null, flash: boolean }`: con `turn-active` y ventana sin foco, título «Te toca: <nombre> · Demonis» y `flash=true`; al recuperar el foco o con `turn-end`, título «Demonis» y `flash=false`. `HeroesHost` lo aplica con `window.dc.window.setTitle` y `flashFrame`.
- **Checks nombrados:** `deriveHeroFightEvents: GJK emits fight-start`, `deriveHeroFightEvents: own GTS is controllable`, `deriveHeroFightEvents: other actor GTS is not controllable`, `deriveHeroFightEvents: spectator never controllable`, `deriveHeroFightEvents: repeated actor still emits turn-start`, `deriveHeroFightEvents: turn-end before turn-start`, `deriveHeroFightEvents: GE emits fight-end last`, `scenario fight-3 switches to playing hero and back to primary`, `turnAttention: flashes only when unfocused`.
- **Test primero:** sí (interpreta qué paquete dispara cada evento y quién controla el turno).

### T6: planificador «Preparar la selección» (OPUS, máquina multisesión con grant, bloqueo y caducidad)

- **Lectura:** este sprint, «Autorización `grant`» y «Plan "Preparar la selección"»; `docs/heroes.md` (I8 a I12); `packages/game-core/src/heroes/team-client.ts` y `dashboard.ts` (T3).
- **Pasos:**
  1. Tablas de tests primero, con `TeamClient` falsos por sesión que responden a demanda (incluido no responder) y reloj simulado.
  2. `createTeamPlanner({ manager, clients, dashboard, prefs, clock, uuid })` con `plan(kind, options)`, `cancel(token)`, `run(token, { shouldStop })` y `snapshot()` = `{ running, plan: {token, kind, master, expiresAt, entries} | null, last: PlanResult[] }`. Reglas exactas del contexto; los ids de destino del `grant` son los `characterId` de todos los objetivos, separados por coma.
  3. Etiquetas de etapa en español para la UI: `group` «Unirse al grupo del maestro», `travel` «Ir al mapa del maestro (sin coste)», `unfollow` «Dejar el seguimiento anterior», `follow` «Seguir al maestro», `loot-on` «Botín al maestro», `loot-off` «Conservar el botín».
- **Checks nombrados:** `plan: requires master in selection`, `plan: expires after 60s`, `run: aborts when selection changed`, `run: aborts when hero epoch changed`, `run: grant refusal blocks all and stops`, `run: refused hero skips later stages`, `run: uncertain blocks without resend`, `run: already counts as success`, `run: prepare sends five stages in order`, `run: only one plan at a time`, `run: grant lists every target character`.
- **Test primero:** sí (reglas de autorización y bloqueo).

### T7: formaciones de seguimiento (OPUS, diseño del algoritmo y aritmética de rejilla)

- **Lectura:** `docs/CONTRACTS.md` §C5; `sprints/sprint-11-nucleo-mapa.md` §«Ampliaciones de contrato» (`cellToXY`, `xyToCell`, `findPath`, `neighbor`, `CellData`); este sprint, «Seguimiento a pie»; D §2.10.
- **Pasos:**
  1. Diseñar y documentar en `docs/heroes-formations.md` (no hay algoritmo original que copiar; D §6.9). Propuesta de partida que T7 puede ajustar justificándolo en el documento:
     - Listas de desplazamientos lógicos `(dx, dy)` sobre `cellToXY` respecto a la celda ancla: `compact` = Manhattan 1 en orden `(1,0),(0,1),(-1,0),(0,-1)`, después las diagonales lógicas `(1,1),(-1,-1),(1,-1),(-1,1)`, después Manhattan 2; `cross` = ejes con radio 1, 2 y 3; `circle` = anillo de Manhattan 2 (8 celdas en orden horario) y después el de 3; `spread` = ejes y diagonales a distancia 2 y después a 4; `line` = `k·b` con `k = 1..8`, donde `b` es el vector lógico opuesto al último paso del maestro (si no hay paso, `(-1,0)`).
     - `formationTarget({ map, anchor, formation, lastStepDir, start, reserved, occupied, exit, canMoveAllDirections })`: si `exit`, devuelve `anchor`. Si no, recorre la lista y devuelve la primera celda que exista, sea `active`, `serverWalkable`, con `movement >= 2`, sin `isTrigger` ni `isUnwalkableObject`, no esté en `reserved` ni en `occupied` y a la que `findPath(map, start, celda, { fight:false, diagonals: canMoveAllDirections, blockers: occupied })` llegue exactamente. Si ninguna vale, búsqueda en anchura desde el ancla hasta Manhattan 6, ordenada por (distancia, id de celda). Si tampoco, `null` («Sin hueco libre»).
     - Determinista: misma entrada, misma salida; nunca usa azar ni reloj.
  2. Tests primero con los mapas de `fixtures/maps/` (10000 y 4) y mapas sintéticos (`makeTestMap` del sprint 11): una tabla por formación con ancla, reservas y celda esperada; casos de borde (ancla en el borde, celdas inactivas, salto de nivel, todas reservadas).
  3. Dibujo ASCII de cada formación en el documento, generado por un script `tools/bot/scripts/print-formations.ts` a partir de la función real (no a mano).
- **Checks nombrados:** `formationTarget: exit returns anchor`, `formationTarget: compact table map 10000`, `formationTarget: line goes behind last step`, `formationTarget: skips reserved and occupied`, `formationTarget: skips trigger and movement 1`, `formationTarget: falls back to nearest bfs`, `formationTarget: null when nothing fits`, `formationTarget: deterministic for same input`.
- **Test primero:** sí (aritmética de rejilla y caminos).

### T8: orquestador de seguimiento a pie (OPUS, coordinación de N sesiones con suspensiones y sin reintentos)

- **Lectura:** este sprint, «Seguimiento a pie»; `docs/heroes-formations.md` y `formation.ts` (T7); `team-client.ts` y `dashboard.ts` (T3); `packages/game-core/src/intents/move.ts` (sprint 14).
- **Pasos:**
  1. `createWorldFollow({ manager, sessions, clients, dashboard, prefs, clock })`: sincroniza `world-follow` por conexión (una vez por identidad y por firma de configuración); calcula `leader()`; escucha la sesión del maestro efectivo y produce rutas; por cada ruta, ordena a los seguidores con 45 ms de separación, con reservas acumuladas, y gestiona `pending`, `holds` y el plazo de 20 s según el contexto. `status(sessionId)` devuelve el texto exacto del contexto. `gather(ids)`, `resume(id)`, `invalidate()` (al cambiar formación o gráficos) y `close()`.
  2. Detección de ocupación desde el estado de la sesión: `fight`, muerto (`As` energía 0 o estado de fantasma), `exchange`, `dialog`, `pending.action`. Asentado = la sesión envió `GKK<gaId>` de su propio movimiento; rechazo = llegó `GA;0` tras su `GA001`.
  3. Gráficos: `selectWorldModel` y `diffWorld` reciben `followGraphics` y el conjunto de ids de personaje del equipo; con `light` marcan sus movimientos como carrera; con `performance` convierten los movimientos de los otros héroes en colocación directa. Tests de selector, sin Pixi.
  4. Atajo `leader` (sprint 19 `selectLeader`) pasa a recibir `confirmedMasterId = leader().id`.
- **Checks nombrados:** `follow: syncs world-follow once per identity`, `follow: leader by majority of read master`, `follow: staggers followers by 45ms`, `follow: reserves target of previous follower`, `follow: exit route sends all to same cell`, `follow: GA;0 suspends without retry`, `follow: 20s without settle suspends uncertain`, `follow: resumes after exchange closes when resume`, `follow: stays suspended when resume off`, `follow: other map is desynchronized`, `diffWorld: performance places other heroes instantly`.
- **Test primero:** sí (reglas de suspensión y reanudación).

### T9: transferencia de inventario entre héroes (OPUS, máquina de intercambio sobre dos sesiones)

- **Lectura:** este sprint, «Transferencia de objetos entre héroes»; `packages/game-core/src/state/exchange.ts` e `intents/exchange.ts` (T4); `docs/heroes.md` (I8 a I11); `fixtures/golden/exchange/hero-transfer.jsonl` (T2).
- **Pasos:**
  1. Tests primero con dos `Session` falsas que reproducen el golden y variantes (rechazo `ERE`, silencio en cada etapa, `EV` del servidor a mitad, cambio de epoch).
  2. `createInventoryTransfer({ manager, sessions, clock })` con `run({ from, to, items:[{guid, quantity}], inviter:"source"|"target" })` y `snapshot()` = `{ busy, stage, done, total, error, diagnostic }`. Validaciones previas y etapas exactas del contexto (sondeo de 200 ms, 40 intentos); en cualquier fallo con la invitación ya enviada, `leaveExchange` en las dos sesiones si siguen siendo las mismas.
  3. `diagnostic` en memoria: `{ at, stage, error, inviter, donor, recipient, requestedStacks, sessions:[{ character, map, refused, exchange:{ peer, open, ready, localStacks, distantStacks } | null }] }`; se puede copiar desde la UI (sin guardar en disco).
- **Checks nombrados:** `transfer: refuses different maps`, `transfer: refuses equipped item`, `transfer: refuses open exchange`, `transfer: golden two stacks succeeds`, `transfer: ERE stops and cancels both`, `transfer: silence in add stage cancels both`, `transfer: epoch change aborts`, `transfer: target inviter sends ER1 from target`, `transfer: never retries after refusal`.
- **Test primero:** sí (máquina de estados con reglas de seguridad).

### T10: misiones sincronizadas y respaldo por comandos (SONNET, reglas cerradas y pequeñas)

- **Lectura:** este sprint, «Misiones sincronizadas `YHQ`» y «Respaldo por comandos»; `fixtures/golden/heroes/quest-sync.jsonl` y `commands.jsonl` (T2); `packages/game-core/src/intents/chat.ts` (sprint 16).
- **Pasos:**
  1. `createQuestSync({ manager, sessions })`: al llegar `heroes.questTicket` nuevo a la principal (conectada, fuera de pelea, con personaje cuyo id coincide con `characterId`), manda `heroQuestReplay` desde cada secundaria conectada, con personaje y fuera de pelea. Un ticket se reenvía una sola vez por sesión. Aviso `quest-sync` «Misión sincronizada en N héroes» en `snapshot().notices`.
  2. `createTeamPreparation({ manager, sessions, clock })` con `run(includeDrop)`: reglas exactas del contexto; intención `teamCommand{command}` con lista blanca `.groupe`, `.tp`, `.maitre`, `.ipdrop`, `.resetmaitre` → `BM*|<comando>|`.
- **Checks nombrados:** `questSync: relays only from primary`, `questSync: skips fighting secondaries`, `questSync: relays a ticket once`, `preparation: sends groupe tp maitre with 1s gap`, `preparation: stops when a session enters fight`, `teamCommand: refuses command outside whitelist`.
- **Test primero:** no.

### T11: panel Héroes, Equipo: «Listo para salir», «Navegación y seguimiento», estado de seguimiento y cola de turnos (OPUS, UI con muchos estados y UI de combate)

- **Lectura:** `docs/design-system.md`; `packages/ui/src/heroes/` (sprint 19); `Demonis/docs/screenshots/mode-heros.png`; este sprint, estados de seguimiento y etiquetas de etapa; `useHeroTeam()` (T1).
- **Pasos:**
  1. **«Listo para salir»** (`Collapsible` bajo «Conexiones y ajustes», abierto con el modo activo): `Select` «Maestro» (sesiones conectadas; cambia `heroes.preferences.master`), `Checkbox` «Botín al maestro» (`loot`), botón `primary` «Preparar la selección» (llama `plan("prepare")` y abre un `Dialog` de 420 con la lista de `entries`: nombre, etiqueta y, si hay, `problem` en `--c-danger`; botones «Cancelar» y «Ejecutar», este deshabilitado si todas las entradas tienen problema; cuenta atrás «Caduca en 60 s»). Durante la ejecución, barra de etapa «Etapa 2 de 5: Ir al mapa del maestro» y botón «Detener». Resultados: tabla compacta (nombre, etapa, estado con icono: confirmado verde `--c-success`, ya hecho gris, rechazado `--c-danger`, incierto `--c-warning`, mensaje traducido). Enlace «Usar comandos clásicos (.groupe, .tp, .maitre)» que abre un `Dialog` de confirmación y llama a `TeamPreparation.run` con `Checkbox` «Incluir .ipdrop».
  2. **«Navegación y seguimiento»** (`Collapsible`): `Checkbox` «Seguir al maestro a pie»; selector de formación con 5 botones de 72×72 que dibujan la formación (puntos sobre una rejilla de rombos de 7×7 generada con `formationTarget` sobre un mapa vacío; la elegida con borde `--c-accent` de 2); `Select` «Gráficos» (Completos, Ligeros, Rendimiento, Clásico); `Checkbox` «Reanudar solo al terminar una ocupación»; botones «Reunir a pie» y «Agrupar en este mapa» (= plan `travel`); línea «Maestro efectivo: <nombre> (<origen>)» con origen «confirmado», «previsto, sin confirmar» o «principal».
  3. **Tarjeta** (`HeroCard` del 19): la línea «Sin seguimiento» pasa a ser `status(sessionId)` de T8, con «Reanudar» (botón `s`) cuando empieza por «Suspendido»; `Checkbox` pequeño «Sigue» (`follow.members[].enabled`).
  4. **`TurnQueueStrip`** (UI de combate): franja de 32 de alto anclada arriba del área del mundo durante una pelea con al menos un héroe del equipo en ella: retratos de 28 de los héroes en orden de `queue`, el que juega con borde `--c-accent` de 3 y el texto «Juega: <nombre>»; los que esperan con opacidad 0,7; icono de candado si `locked`; clic en un retrato = `select`. Oculta fuera de pelea.
  5. Estados obligatorios con capturas: plan vacío (sin selección: botón deshabilitado con motivo «Selecciona al menos un héroe y al maestro»), plan preparado, ejecutando, resultados mixtos, seguimiento con un héroe suspendido, cola con tres héroes.
- **Checks nombrados:** `ReadySection: run disabled when every entry has problem`, `ReadySection: shows translated results`, `FollowSection: formation buttons draw from formationTarget`, `HeroCard: suspended shows resume`, `TurnQueueStrip: highlights serving hero`; capturas `heroes-ready.png`, `heroes-plan-results.png`, `heroes-follow.png`, `heroes-turn-queue.png` aprobadas (umbral 1 %).
- **Test primero:** no.

### T12: pestaña «Inventarios» (SONNET, panel con maqueta cerrada sobre el sistema de diseño)

- **Lectura:** `docs/design-system.md`; D §2.8 punto 2; `packages/game-core/src/heroes/transfer.ts` (`snapshot`) e `InventoryState` (T4); `packages/ui/src/heroes/HeroesPanel/` (sprint 19).
- **Pasos:**
  1. Habilitar la pestaña «Inventarios» del panel (440 de ancho). Arriba, tres `Select` en una fila de 3 × 128 con separación 8: «Quién da», «Quién recibe» (sesiones conectadas con personaje; no pueden coincidir) y «Invita» (Quien da / Quien recibe). Debajo, búsqueda (`TextInput` de 240, sin tildes ni mayúsculas), `Select` de categoría (supertipos presentes) y `Select` de orden (Nombre, Nivel, Cantidad, Rareza; asc/desc).
  2. Rejilla de casillas `ItemSlot` de 48 en 7 columnas (separación 4), paginada de 42 en 42, con la cantidad abajo a la derecha y el marco por rareza; solo objetos con `position === -1` del que da. Clic marca o desmarca (marca = borde `--c-accent` de 2 y check); `Shift+clic` pide cantidad con `NumberInput` (1 a la cantidad de la pila). Botones «Marcar todo (filtro)» y «Quitar la marca».
  3. Pie fijo: «N pilas marcadas» y botón `primary` «Enviar lo marcado» (deshabilitado con motivo en tooltip si no hay marca, si quien da y quien recibe coinciden o no están en el mismo mapa, o si alguno está en combate). Durante la transferencia: barra de progreso `done/total`, etapa traducida y rejilla bloqueada. Al terminar: aviso «Transferencia confirmada: N pilas» o el error en `--c-danger` con el botón «Copiar diagnóstico».
  4. Estados: vacío («Este héroe no tiene objetos que se puedan pasar»), sin dos héroes conectados («Conecta al menos dos héroes»), normal, en curso, error.
- **Checks nombrados:** `InventoriesTab: hides equipped items`, `InventoriesTab: send disabled on different maps`, `InventoriesTab: shift click asks quantity`, `InventoriesTab: locks grid while transferring`; capturas `heroes-inventories.png`, `heroes-inventories-progress.png` aprobadas.
- **Test primero:** no.

### T13: e2e con tres cuentas: preparar, seguir, pelear, transferir y sincronizar misión (SONNET, integración contra Demonis sin UI) y cambio de vista en la app

- **Lectura:** `docs/TESTING.md`; `tools/bot/e2e/sprint19.e2e.ts`; este sprint, T2 (PNJ de misión y monstruo anotados en su informe); helpers del bot (`resetCharacter`, consola admin).
- **Pasos:**
  1. `tools/bot/e2e/sprint20-team.e2e.ts`: `dctest1` (principal y maestro), `dctest2`, `dctest3` con el lanzador del 19. Llevar a las secundarias a otro mapa con la consola admin. `plan("prepare", { loot:false })` y `run`: las tres etapas `group`, `travel`, `follow` en `confirmed` o `already` para las dos secundarias; `read` de cada una con `master` = id de `dctest1`.
  2. Seguimiento: la principal anda a una celda a 5 pasos; las dos secundarias mandan su `GA001` y su `GKK` y terminan en celdas distintas, libres y a Manhattan ≤ 2 del destino (`compact`). Después el maestro pisa una salida de mapa: las dos secundarias acaban en el mapa nuevo.
  3. `tools/bot/e2e/sprint20-fight.e2e.ts`: en un mapa normal, la principal genera el grupo débil de T2 y lo ataca; las tres reciben `GJK` en menos de 3 s; `GR1` solo desde la principal; `GS` en las tres. Bucle: en cada `GTS`, `manager.snapshot().activeId` es la sesión del héroe que juega antes de 500 ms; esa sesión ataca con `GA303<celda>` si tiene un monstruo adyacente y después `Gt` tras su `GKK`, o solo `Gt`; ninguna sesión envía `Gt` fuera de su turno. Si en la ronda 5 no ha terminado, la principal envía `ENDFIGHT 1` por la consola admin (`command/CommandAdmin.java:1834-1855`) y se anota en el informe. `GE` en las tres; `activeId` vuelve a `h1`. Al final, `.resetmaitre` y `PV` en todas.
  4. `tools/bot/e2e/sprint20-transfer.e2e.ts`: dar dos pilas a `dctest2` (`ITEM`), transferir a `dctest3` con `inviter:"source"`; comprobar inventarios. Caso negativo: `dctest3` en otro mapa → rechazo local sin `ER1`.
  5. `tools/bot/e2e/sprint20-quest.e2e.ts`: diálogo de la principal con el PNJ de T2 hasta `YHQ`; las secundarias en el mismo mapa reciben el replay (`DV` y `cs`), comprobado en sus estados de misión si el sprint ya los tiene o por el `cs`.
  6. `apps/desktop/e2e/sprint20.spec.ts` (Playwright `_electron`, tres cuentas): durante la pelea, el atributo `data-active-session` del shell cambia al héroe que juega en cada `GTS` y la `TurnQueueStrip` resalta su retrato; tras `GE` vuelve a `h1`.
  7. Todos los e2e dejan el mundo como lo encontraron (`resetCharacter()` en las tres).
- **Checks nombrados:** `pnpm test:e2e -- sprint20` con `4 passed`; `pnpm test:ui -- sprint20` con `1 passed`.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `selectHeroFightView: *` | `packages/game-core/test/selectors/heroFight.test.ts` | Vista de pelea por sesión |
| `parses YHT *`, `TeamClient: *`, `TeamDashboard: *` | `packages/protocol/test/packets/heroes.test.ts`, `packages/game-core/test/heroes/team-client.test.ts` | Protocolo y correlación |
| Goldens `heroes/*`, `exchange/hero-transfer`, `item/inventory-basic` | `packages/protocol/test/golden` | Ida y vuelta |
| `reduces hero-transfer golden on both sides`, `parses PM colors as decimal` | `packages/game-core/test/state/*.test.ts` | Reducers mínimos |
| `deriveHeroFightEvents: *`, escenario `fight-3` | `packages/game-core/test/heroes/fight-events.test.ts` | Cola de turnos real |
| `plan: *`, `run: *` | `packages/game-core/test/heroes/plans.test.ts` | Plan con grant |
| `formationTarget: *` | `packages/game-core/test/heroes/formation.test.ts` | Formaciones |
| `follow: *`, `diffWorld: performance *` | `packages/game-core/test/heroes/follow.test.ts` | Seguimiento |
| `transfer: *` | `packages/game-core/test/heroes/transfer.test.ts` | Transferencia |
| `questSync: *`, `preparation: *`, `teamCommand: *` | `packages/game-core/test/heroes/quest-sync.test.ts`, `preparation.test.ts` | Misiones y respaldo |
| Componentes T11 y T12 y capturas `heroes-*.png` | `packages/ui/test/heroes/*`, `apps/desktop/e2e/visual/heroes-ii.spec.ts` | UI |
| `sprint20 team`, `fight`, `transfer`, `quest` | `tools/bot/e2e/sprint20-*.e2e.ts` | Flujo real con tres cuentas |
| `sprint20 auto switch in fight` | `apps/desktop/e2e/sprint20.spec.ts` | Vista saltando al héroe que juega |

## Criterios de aceptación

```bash
pnpm check                      # verde
pnpm test:e2e -- sprint20       # 4 passed contra Demonis local
pnpm test:ui -- sprint20        # 1 passed
pnpm test:ui -- heroes-ii       # capturas aprobadas
```

El informe incluye la salida en rojo de T5 a T9 antes de implementar, los tiempos de entrada de los esclavos en la pelea (T2), si hizo falta `ENDFIGHT` en T13 y el dibujo ASCII de las cinco formaciones.

## Fuera de alcance

- Planes `quickset` y `consume` (necesitan QuickSets nativos): sprint 28; aquí solo existen los emisores `sets`/`consumables` y su parser.
- Diario de misiones del equipo (`quests` paginado) en la UI: sprint 29.
- Pestañas Características y Hechizos del panel: sprint 21.
- Kamas en la transferencia, búsqueda cruzada en todas las bolsas y subgrupos de composiciones: backlog.
- OneWindows (`.onewindows`) y pilotar a un esclavo desde el socket del maestro (D §2.12): no se usa con Héroes.
- Cambio de control con invocaciones (`AI`/`Aa`/`SC`/`XC`) más allá de leer `controlledId` si el sprint 18 lo dejó: sprint 28.
- Ventana de intercambio y panel de grupo completos: sprints 22 y 23.

## Trampas conocidas

- **`read` a menos de 400 ms no responde**: un panel que pida fotos de 8 héroes en ráfaga desde una sesión no tiene problema (el límite es por personaje), pero dos `read` seguidos de la misma sesión pierden el segundo. El `TeamClient` espera el hueco.
- **El `seq` es por conexión**, no por acción ni por héroe: dos peticiones simultáneas de la misma sesión tienen que salir con seq crecientes en el orden de envío.
- **El grant se consume**: un destinatario que reintenta con el mismo grant recibe `refused`. Por eso nunca se repite.
- **`group` manda `PR` al maestro tras aceptar**: no es un rechazo (sprint 23, trampa de `PR`).
- **`travel` en mazmorra o con `cantTP`** se rechaza: el plan sigue con los demás y ese héroe queda bloqueado; el usuario lo lleva a mano.
- **`follow` exige el mismo mapa**: si `travel` falló, `follow` fallará; ya queda bloqueado por la regla de bloqueo.
- **El staff no puede ser invitado** por un no-staff (`GameClient.java:5723-5728`): si el donante es una cuenta GM, que invite el GM (opción «Invita»).
- **Guid hex en el inventario y decimal en `EMO`/`OR`/`EMK`**: convertir siempre al enviar.
- **Los esclavos entran solos en la pelea**: no mandar `GA903` ni ataques desde las secundarias para unirse; basta esperar `GJK`.
- **`Gt` con `curAction` abierto se ignora** (R §4.2): el héroe pasa turno solo después de su `GKK`.
- **`GA300` a menos de 400 ms de un `GR` provoca kick** (`fight/Fight.java:3245-3249`): en el e2e, esperar 500 ms tras `GS` antes de atacar.
- **Antiflood del chat**: los comandos de respaldo van con 1 s de separación; no bajarlo.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | ¿El turno de una invocación o compañero controlado (`AI`/`Aa`) cuenta como `controllable`? | Firmada (usuario, 10-oct-2026) | Sí: cuenta como turno de ese héroe y la vista salta a él. T2 paso 5 lo confirma con una captura del oráculo; si la captura lo contradice, se vuelve a preguntar |
| 2 | Algoritmo de formación (el AS2 original no está desensamblado) | Firmada (usuario, 10-oct-2026) | Diseño propio de T7, documentado en `docs/heroes-formations.md`; el usuario lo aprueba con las capturas de T11 antes de cerrar el sprint |
| 3 | `PartyState` y `ExchangeState` mínimos | Resuelta (orquestador, 10-oct-2026) | Este sprint los crea con los nombres de los sprints 22 y 23; esos sprints los amplían y no los redefinen |
| 4 | Credenciales de los héroes (D §6.1) | Bajo | `safeStorage`, ya decidido en el sprint 19 |
| 5 | ¿Refrescar `read` cada 10 s con el panel abierto es suficiente? | Bajo | Sí; con el panel cerrado solo por eventos |
| 6 | Traducción de mensajes del servidor no listados | Bajo | Se muestran tal cual con «(servidor)» y se anotan en `docs/backlog.md` |
| 7 | Respuesta `YHT` con `error` (p. ej. «Réponse indisponible») a una acción: ¿`refused` o `uncertain`? | Bajo | `uncertain`, como `team-actions.cjs`: la acción pudo ejecutarse; el héroe queda bloqueado igual y nada se repite (orquestador, 23-oct-2026) |
| 8 | Textos de suspensión del seguimiento por ocupación, que el sprint no daba | Bajo | «Suspendido: intercambio abierto», «diálogo con PNJ», «acción en curso» y «personaje muerto» (T1) |
| 9 | Categoría de la pestaña Inventarios: tipo o supertipo del objeto | Bajo | Tipo del lang (`I.t[tipo].n`, p. ej. «Anillo»), porque el lang no trae nombres de supertipo |
| 10 | Icono de objeto en la pestaña Inventarios sin resolutor de atlas | Bajo | Marcador SVG con el id de plantilla y gancho `iconUrl`; el resolutor queda para el sprint 21 |
