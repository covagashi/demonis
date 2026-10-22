# Sprint 16: HUD (banner, chat, barras de vida, PA y PM, menú contextual, minimapa y accesos rápidos)

| Campo | Valor |
|---|---|
| Ejecutor principal | SONNET (paneles React sobre el sistema de diseño del sprint 15, con maquetas cerradas) |
| Revisión | SONNET por tarea en T4, T5 y T6; las tareas de spec cerrada (T1, T2, T3) pasan directas con sus checks en verde |
| Depende de | 12 (mundo montado y eventos C7), 13 (actores), 14 (movimiento e interacción con el mapa), 15 (sistema de diseño, shell y `GameLayout`) |
| Carril | Serie |
| Acerca al modo Héroes | Base: el HUD es por sesión (`sessionId` explícito), así que al cambiar de héroe (sprint 19) se ve el chat, la vida y la barra del héroe consultado sin estado global |

## Objetivo

Al terminar, en `phase = "world"` la app muestra sobre el mundo, en una capa flotante abajo a la izquierda, el chat con filtros por canal, envío por canales y comandos `/x`, enlaces de objeto y de posición; abajo el banner con minimapa básico, corazón de vida con regeneración, PA y PM, barra de experiencia, botones de menú y barra de accesos rápidos de hechizos y objetos con arrastrar y soltar; sobre el mundo, el nombre de la zona y las coordenadas; y un menú contextual al hacer clic derecho sobre actores. Se comprueba con los tests de componente, las capturas aprobadas y `pnpm test:e2e -- sprint16`, donde `dctest1` escribe en el canal general y `dctest2`, en el mismo mapa, recibe el mensaje con un objeto enlazado.

## Contexto mínimo

### Maqueta general (lienzo lógico 1280×800, unidades `--u` del sprint 15)

Maqueta aprobada: HUD v8 de `docs/maquetas/` (17-oct-2026, «en general perfecto»; el usuario pidió el chat transparente encima del mundo en lugar de la columna lateral). Capturas `docs/maquetas/capturas/16-hud-{mundo,combate,barra-vacia,chat-vacio}.webp`; medidas exactas en el CSS de `#scr-hud` de `docs/maquetas/fuente/template.html`. Si el texto de una tarea y la maqueta no coinciden, manda la maqueta, salvo en datos de protocolo.

```
┌──────────────────────────────────── 1280 ────────────────────────────────────┐
│ mundo (canvas) 1280×650                                                      │
│ ┌ MapInfo: «Astrub (Ciudad de Astrub)» / «Coordenadas: 4, -19» ┐             │
│                                                                              │
│ ┌ chat flotante 390×320 ┐  (a 10 del borde izquierdo y 10 sobre el banner)   │
│ │ filtros 36            │                                                    │
│ │ registro              │                                    menú: 9 botones │ 650
│ │ entrada 42            │                              de 42 que sobresalen │
│ └───────────────────────┘                               24 sobre el banner │
├──────────────────────────────── banner 1280×150 ─────────────────────────────┤
│ XP 7 a todo el ancho                                                         │
│ minimapa 7×5 │ corazón 132 │ PA/PM │ ficha 300 (nombre, pods, energía, kamas) │ barra 2×10 │
└──────────────────────────────────────────────────────────────────────────────┘
```

- El chat es una capa sobre el mundo, no una columna: el mundo ocupa todo el ancho y se ve a través del chat.
- Referencias del Demonis original, ya solo para detalles que la maqueta no fija: `Demonis/docs/screenshots/mode-heros.png` (filtros de colores y entrada del chat) y `hdv-moderne.png` (corazón «1176/1176» y pestañas verticales «Sorts / Obj.»).
- El hueco `hud-right` es una zona de la capa superpuesta al lado derecho del mundo y queda vacío (lo ocupa el panel Héroes del sprint 19).
- Todo en tokens (C8). Este sprint añade los tokens de canal `--c-chat-*` con los colores del cliente original (VERIFICADO-CLIENTE, `dofus.Constants`, extraídos en la investigación a `constants.txt:164-179`):

| Token | Valor | Mensajes |
|---|---|---|
| `--c-chat-info` | `#009900` | Información (`Im0…`) |
| `--c-chat-message` | `#111111` | General |
| `--c-chat-emote` | `#222222` | Emote `*texto*` |
| `--c-chat-think` | `#232323` | Pensamiento `!THINK!` |
| `--c-chat-whisper` | `#0066FF` | Privado (`F`/`T`) y equipo (`#`) |
| `--c-chat-party` | `#006699` | Grupo (`$`) |
| `--c-chat-error` | `#C10000` | Errores (`Im1…`, `cME`) |
| `--c-chat-guild` | `#663399` | Gremio (`%`) |
| `--c-chat-pvp` | `#DD7700` | Alineación (`!`) y `Im2…` |
| `--c-chat-recruitment` | `#737373` | Reclutamiento (`?`) |
| `--c-chat-trade` | `#663300` | Comercio (`:`) |
| `--c-chat-meetic` | `#0000CC` | Incarnam (`^`) |
| `--c-chat-admin` | `#FF00FF` | Admin (`@`) |
| `--c-chat-commands` | `#E4287C` | Ecos de comandos `.xxx` y consola |
| `--c-chat-events` | `#A3005A` | Eventos (`e`) |

### Chat: formatos exactos

**Envío** (C→S), VERIFICADO-CLIENTE `dofus/aks/Chat.as:9-88` y servidor `GameClient.java:2236-2515`:

```
BM<destino>|<mensaje>|<datosObjetos>
```

- `destino`: `*` general, `#` equipo de pelea, `$` grupo, `%` gremio, `!` alineación, `:` comercio, `?` reclutamiento, `^` Incarnam, `@` admin; cualquier otra cadena de más de 1 carácter es un **nombre de personaje** (privado).
- Si el personaje es espectador de una pelea y el destino es `*`, se manda a `#` (`Chat.as:11-14`).
- No se puede susurrar a uno mismo (comparación sin mayúsculas): error local «No puedes enviarte mensajes a ti mismo».
- Se quitan los `|` del mensaje (`Chat.as:25`). El servidor quita `<` y `>` de todo el paquete y descarta paquetes de menos de 6 caracteres (`GameClient.java:2253-2256`). El texto no puede contener `ù` (C1): se elimina.
- Objetos enlazados: cada `[Nombre]` insertado se sustituye por `°0`, `°1`… en orden de aparición, y `datosObjetos` = `<idPlantilla>!<efectos o .>` unidos por `!` (`Chat.as:52-72`). `unicID` del AS2 es el id de plantilla (`ChatManager.parseInlineItems` construye `new Item(0, unicID, …)`, `ChatManager.as:641-643`). Ejemplo: mensaje `vendo °0 y °1`, datos `2411!76#b#0#0#0d0+11!8!.`.
- Límites: `datosObjetos` ≤ 1000 caracteres (si se pasa se corta a 999, `Chat.as:76-79`); mensaje ≤ 200 caracteres (`dofus.Constants.MAX_MESSAGE_LENGTH`).
- Antiflood del servidor en `*`: 500 ms, responde `M10` (`GameClient.java:2262-2266`). El cliente no envía dos mensajes a `*` en menos de 500 ms: muestra «Espera un momento antes de volver a escribir» y no manda nada.
- Los comandos `.xxx` solo se interpretan en `*` y, si son comando, el servidor responde `BN` (`GameClient.java:2270-2273`).
- Canales activos: el servidor descarta en silencio un mensaje `*` si el canal `*` no está en la lista del personaje (`GameClient.java:2268`). Lista inicial: `cC+*#%!pi$:?^` (+ `@` si es GM) al entrar (`Player.java:2422`, por defecto `"*#%!pi$:?"` en `Player.java:738`). Activar o desactivar: C→S `cC+<letra>` / `cC-<letra>`, **una letra por paquete** (`GameClient.java:2784-2796`). S→C `cC<+|-><letras>` (`SocketManager.java:287-291, 2102-2106`).

**Comandos de barra** (VERIFICADO-CLIENTE `dofus/utils/consoleParsers/ChatConsoleParser.as:141-426`), sin distinguir mayúsculas: `/s` general, `/t` equipo, `/g` gremio, `/p` grupo, `/a` alineación, `/r` reclutamiento, `/b` comercio, `/i` Incarnam, `/q` admin, `/w <nombre> <texto>` (también `/msg`, `/whisper`) privado, `/think <texto>` (también `/th`, `/pense`, `/methink`) envía `!THINK!<texto>` a `*`, `/me <texto>` (también `/em`, `/moi`, `/emote`) envía `*<texto>*` a `*`. Un `/x` sin texto cambia el canal por defecto de la entrada. `/m` (canal `¤`) no existe en Demonis: se trata como comando desconocido. Comando desconocido: «Comando desconocido: /x».

**Recepción** (S→C):

| Paquete | Formato | Fuente |
|---|---|---|
| `cMK` | `cMK<canal>\|<idEmisor>\|<nombre>\|<mensaje>\|<datosObjetos>`; canal vacío = general; `F` privado recibido, `T` privado enviado; `#`, `$`, `%`, `!`, `:`, `?`, `^`, `@`, `e` | `SocketManager.java:1274-1298`; el AS2 lee el canal en `charAt(0)` (`Chat.as:216-222`) |
| `cME` | `cMEf<nombre>` no conectado; el AS2 conoce también `S`, `e`, `n` | `SocketManager.java:1413-1417`; `Chat.as:199-215` |
| `cs` | `cs<html>`; en la práctica `<font color='#RRGGBB'>texto</font>` | `SocketManager.java:797-815` |
| `Im` | `Im<tipo><id>[;<p1~p2~…>]`, varios separados por `\|`. Tipo `0` → clave lang `INFOS_<id>` (color info), `1` → `ERROR_<id>` (error), `2` → `PVP_<id>`, `3` → `GUILD_<id>`. Parámetros `%1`, `%2`… Ejemplo real: `Im0115;30` → `INFOS_115` «…dans %1 secondes…». Casos especiales: ids `21` y `22` llevan `<cantidad>~<idPlantilla>` y el `%2` se muestra con el nombre del objeto | `SocketManager.java:758-795`; `dofus/aks/Infos.as:94-215` |
| `M` | `M1<id>\|…`; `M10` = antiflood | `SocketManager.java:2211-2243` |

Prefijos mostrados (`Chat.as:262-380`): `F` «de <nombre>:», `T` «a <nombre>:», `#` «(Equipo)», `$` «(Grupo)», `%` «(Gremio)», `!` «(Alineación)», `?` «(Reclutamiento)», `:` «(Comercio)», `^` «(Incarnam)», `@` «(Canal privado)». En general: `*texto*` es emote (en cursiva, color emote) y `!THINK!texto` es pensamiento («<nombre> piensa: …»). Enlaces de posición: `[x,y]` o `[x, y]` con dos números se vuelven enlace (`ChatManager.parseInlinePos`, `ChatManager.as:657-690`).

**Filtros** (casillas de colores arriba del chat, como en `mode-heros.png`). Grupos según las claves lang `CHAT_TYPE0..10`: 0 información, 1 errores, 2 general (incluye emote y pensamiento), 3 privado, grupo y equipo, 4 gremio, 5 alineación, 6 reclutamiento, 7 comercio, 8 Incarnam, 10 eventos. Los grupos 0, 2, 3, 4, 5, 6, 7 y 8 se corresponden con letras del servidor (`i`, `*`, `p`/`$`/`#`, `%`, `!`, `?`, `:`, `^`); esa correspondencia es **INFERIDA** y T1 la confirma con el oráculo antes de mandar `cC`. Los grupos 1 y 10 son solo locales.

### HUD: datos y paquetes

- **Vida**: `As…|<pdv>,<pdvMax>|…` (bloque 5 de `As`, P §3.7, `Player.java:2877-2921`). Regeneración: `ILS<ms>` = +1 PV cada `<ms>` ms desde ese momento (2000 al salir de pelea, 500 de pie y 250 sentado: `Player.java:1702-1707, 1798-1805`); `ILF0` la para (entrar en pelea); `ILF<n>` informa de `n` PV recuperados (`Player.java:3147`). La vida mostrada fuera de pelea es `min(pdvMax, pdvDelÚltimoAs + floor((ahora - tInicioRegen) / ms))`; cada `As` nuevo reinicia la base. En pelea manda `GTM` (P §5.3: `GTM|<id>;<muerto>;<pdv>;<PA>;<PM>;<celda>;;<pdvMax>|…`).
- **PA y PM**: fuera de pelea, total de los bloques 9 (efecto 111) y 10 (efecto 128) de `As` (`<base>,<equipo>,<dones>,<buff>,<total>`); en pelea, los de `GTM` del propio luchador.
- **Experiencia**: bloque 0 de `As`: `<xp>,<xpMinNivel>,<xpMaxNivel>`. Progreso = `(xp - xpMin) / (xpMax - xpMin)`, 1 si `xpMax <= xpMin`.
- **Mapa**: lang `maps`: `MA.m[mapId] = {x, y, sa}`; `MA.sa[sa] = {n, a}`; `MA.a[a] = {n, sua}` (A §5.2). Texto superior: «<área> (<subárea>)» y «<x>, <y>».
- **Minimapa básico**: rejilla de 7×5 casillas de 28 unidades centrada en las coordenadas actuales. Una casilla «existe» si algún mapa de `MA.m` con la misma superárea (`MA.a[MA.sa[sa].a].sua`) tiene esas coordenadas. Casilla actual en `--c-accent`; otros héroes conectados en la misma superárea, como puntos (se alimenta en el sprint 19; aquí la prop `markers` llega vacía); bandera de un enlace de posición del chat o de `IC<x>|<y>` (brújula, `SocketManager.java:2379-2396`; `IC|` la borra).
- **Barra de hechizos**: `SL<id>~<nivel>~<posHex>;…` con posición en **hex** de `1` a `1f` o `_` sin posición (`Player.java:2236-2263`). Mover: C→S `SM<idHechizo>|<posición decimal>` → S→C `SM<id>|<pos>` + `SL…` (`GameClient.java:9983-10000`). Quitar: C→S `SR<pos>` (1 a 31) → `SR<pos>` (`GameClient.java:10002-10018`).
- **Barra de objetos**: posiciones 1 a 30 (`GameClient.java:8512-8577`). C→S `OrA<pos>;<guid en DECIMAL>` → S→C `OrA<pos>;<idPlantilla>;<efectos>`; conjunto rápido: `OrA<pos>;<-n>` → `OrA<pos>;<-n>;QS` (n de 1 a 10). Mover: `OrM<vieja>;<nueva>` → `OrR<vieja>` + `OrA<nueva>;…`. Quitar: `OrR<pos>` → `OrR<pos>`. Al entrar llega un `OrA…` por entrada (`Player.java:223-247`). Ojo: el inventario (`ASK`, `OAKO`) trae el guid en **hex**; `OrA` lo espera en decimal.
- **Páginas de la barra**: 20 huecos por página (2 filas × 10). Hechizos: página 1 = posiciones 1 a 20, página 2 = 21 a 31. Objetos: página 1 = 1 a 20, página 2 = 21 a 30.

### Menú contextual sobre actores

El mundo emite `actorClick` (C7) con el botón y la posición. Clic derecho abre `ContextMenu.openAt` con las entradas de `buildActorMenu(actor, ctx)` (T3). Por tipo de actor:

| Actor | Entradas (en orden) | Intención o estado |
|---|---|---|
| Jugador (otro) | Mensaje privado; Invitar al grupo; Intercambiar; Desafiar; Ver ficha | `whisperTo` (pone `/w <nombre> ` en la entrada del chat); `partyInvite` → `PI<nombre>` (`GameClient.java:9568`); Intercambiar, Desafiar y Ver ficha deshabilitadas con «Disponible en el sprint 22/18/23» si su intención no existe |
| Jugador (uno mismo) | Sentarse; Emotes… | Deshabilitadas hasta el sprint 23 |
| PNJ | Hablar; acciones del lang `N.d[plantilla].a` con texto `N.a[acción]` | Hablar → `DC<idActor>` si existe la intención (sprint 22); si no, deshabilitada |
| Grupo de monstruos | Atacar | intención `attackGroup` del sprint 14 (`moveTo` a la celda del grupo y después `YAM\|<idGrupo>`; si `YAM` llega antes que `GA001`, el servidor lo descarta), solo si la intención existe; si no, deshabilitada |

Entradas deshabilitadas siempre llevan el motivo en tooltip. Ninguna entrada construye cadenas de paquete: todas llaman a `session.do(intent)`.

### Ampliaciones de contrato de este sprint

- **Ampliación de C3:** kinds `chat.message` (`cMK`), `chat.error` (`cME`), `chat.server` (`cs`), `chat.channels` (`cC`), `info.message` (`Im`), `info.server` (`M`), `info.compass` (`IC`), `stats.regenStart` (`ILS`), `stats.regenStop` (`ILF`), `spell.list` (`SL`), `spell.moved` (`SM`), `spell.removed` (`SR`), `item.shortcutAdded` (`OrA`), `item.shortcutRemoved` (`OrR`), `inventory.pods` (`Ow`), salvo los que ya existan (se comprueba con `grep` en `PACKET_TABLE`).
- **Ampliación de C4:** `ChatState = { lines: ChatLine[] (máximo 500, las más antiguas se descartan), channels: string /*letras activas*/, lastSendAt: Record<string, number> }`; intenciones `say { channel, text, items?: ChatItemRef[] }` (ampliación de la `say` de C4), `setChannel { letter, on }`, `moveSpellShortcut { spellId, position }`, `removeSpellShortcut { position }`, `setItemShortcut { position, guid }`, `moveItemShortcut { from, to }`, `removeItemShortcut { position }`, `partyInvite { name }`, `attackGroup { groupId, cell }`.
- **Ampliación de C8:** componentes `ChatPanel`, `Banner`, `MapInfo`, `Minimap`, `QuickBar` en `@dc/ui`, todos con prop `sessionId` explícita.

## Entregables

| Ruta | Qué es |
|---|---|
| `packages/protocol/src/packets/{chat,info,spell,item}.ts` | Parsers y emisores que falten |
| `packages/game-core/src/chat/{reducer.ts,model.ts,commands.ts,inline.ts,serverHtml.ts}` | Estado del chat, líneas, comandos de barra, enlaces, saneado de `cs` |
| `packages/game-core/src/intents/{chat.ts,shortcuts.ts,party.ts}` | Intenciones del sprint |
| `packages/game-core/src/selectors/hud.ts` | Vida con regeneración, PA/PM, XP, mapa, minimapa, barra |
| `packages/game-core/src/selectors/actorMenu.ts` | `buildActorMenu` |
| `packages/ui/src/hud/{Banner,HeartGauge,QuickBar,Minimap,MapInfo,MenuButtons}/` | Banner y piezas |
| `packages/ui/src/hud/Chat/` | `ChatPanel`, `ChatFilters`, `ChatLog`, `ChatInput`, `ItemLink` |
| `packages/ui/src/i18n/es.json` | Textos nuevos |
| `apps/desktop/src/renderer/shell/GameLayout.tsx` | Relleno de `hud-left` y `hud-bottom`; menú contextual del mundo |
| `fixtures/golden/chat/*.jsonl`, `fixtures/golden/info/*.jsonl` | Casos reales capturados |
| `fixtures/scenarios/hud-world.jsonl` | Sesión con chat, `Im`, `SL`, `OrA` para el modo réplica |
| `tools/bot/e2e/sprint16.e2e.ts` | Chat entre dos cuentas con objeto enlazado |
| `apps/desktop/e2e/visual/hud.spec.ts` | Capturas del HUD |
| `sprints/reports/sprint-16.md` | Informe |

## Tareas

### T1: protocolo y estado del chat, con captura de los filtros (SONNET, parsers y reducer con formato cerrado)

- **Lectura:** este sprint, «Chat: formatos exactos»; `docs/CONTRACTS.md` §C3 y §C4; `docs/research/04-reglas-cliente.md` §7; `tools/oracle-proxy/README.md` (sprint 01).
- **Pasos:**
  1. Con el oráculo, en el cliente Flash con `dctest1`: marcar y desmarcar cada casilla de filtro del chat y grabar los `cC` que salen. Guardar en `fixtures/golden/chat/filters.jsonl` y escribir en el informe la tabla real «grupo de filtro → letras». Si no coincide con la del contexto, manda la grabación.
  2. Grabar con el oráculo, en el mismo mapa con `dctest1` y `dctest2`: mensaje general, privado en los dos sentidos (`F`/`T`), grupo, un objeto enlazado con Mayús+clic, `/me`, `/think`, un `.comando` (respuesta `BN`), privado a un nombre inexistente (`cMEf`), un `Im` con parámetros y un `cs`. Guardar en `fixtures/golden/chat/*.jsonl` y `fixtures/golden/info/*.jsonl`.
  3. Parsers (si faltan) con comentario `archivo:línea` de C3: `cMK` → `{ kind:"chat.message", channel: ""|"F"|"T"|"#"|…, senderId:number, senderName, text, itemsData }`. Ojo: el `<mensaje>` puede contener `|` si el emisor no lo quitó; se toman los campos 1 a 3 por posición y **todo lo que sigue al cuarto `|`** como `itemsData`. `cME` → `{ kind:"chat.error", code, name }`. `cs` → `{ kind:"chat.server", html }`. `cC` → `{ kind:"chat.channels", on:boolean, letters }`. `Im` → `{ kind:"info.message", entries:[{ type:0|1|2|3, id:number, params:string[] }] }`. `M` → `{ kind:"info.server", raw }`. `IC` → `{ kind:"info.compass", x, y } | { kind:"info.compass", clear:true }`.
  4. Emisores: `out.chat.say(dest, message, itemsData)` → `BM<dest>|<msg>|<data>`; `out.chat.channel(letter, on)` → `cC+<l>` / `cC-<l>`.
  5. Reducer `chat/reducer.ts`: añade `ChatLine { id, at, channel, kind:"message"|"emote"|"think"|"info"|"error"|"server"|"pvp"|"guild"|"event"|"whisperFrom"|"whisperTo", senderId?, senderName?, parts: ChatPart[] }` con un tope de 500 líneas; `chat.channels` actualiza `ChatState.channels`. El texto se guarda ya troceado en `ChatPart` (T2), nunca como HTML.
  6. Intención `say`: aplica las reglas del contexto (espectador → `#`, susurro a uno mismo, quitar `|` y `ù`, `°n`, límites 200 y 1000, antiflood local de 500 ms en `*`) y devuelve `{ ok:false, reason }` si no envía. `setChannel` emite un `cC` por letra.
- **Checks nombrados:** `parses cMK general with empty channel`, `parses cMK whisper from F`, `parses cMK with items data`, `parses cMEf with name`, `parses Im with two entries and params`, `parses IC clear`, `say: spectator general goes to team`, `say: strips pipes and u-grave`, `say: replaces bracket items by degree index`, `say: truncates items data to 999`, `say: refuses second general message within 500ms`, `say: refuses whisper to self`, golden `chat/*.jsonl` (ida y vuelta de lo emitido).
- **Test primero:** sí (interpreta reglas de envío del cliente y del servidor).

### T2: modelo de mensaje: comandos de barra, enlaces, `Im` y `cs` saneado (SONNET, funciones puras con reglas exactas)

- **Lectura:** este sprint, «Chat: formatos exactos» (comandos, prefijos, `Im`); A §5.2 (lang `items`: `I.u[id].n`, `I.u[id].l`); `docs/CONTRACTS.md` §C4.
- **Pasos:**
  1. `commands.ts`: `parseChatInput(text, defaultChannel): { kind:"send", dest, text } | { kind:"setDefault", dest } | { kind:"error", reason:"unknownCommand"|"missingName"|"empty" }` con la tabla de comandos del contexto. Un texto que empieza por `.` se envía tal cual a `*` (comando del servidor).
  2. `inline.ts`: `splitMessage(text, itemsData, lang): ChatPart[]` donde `ChatPart = { t:"text", v } | { t:"item", templateId, effects, name, level } | { t:"pos", x, y } | { t:"emote", v } | { t:"think", v }`. `itemsData.split("!")` por pares `(idPlantilla, efectos)`; `°i` se sustituye por el par `i`; un `°i` sin par queda como texto. Posiciones: `[x,y]` y `[x, y]` con dos enteros (admite negativos); como máximo 10 sustituciones por mensaje (el AS2 limita con `MAX_POS_REPLACE`).
  3. `Im`: `resolveInfo(entry, lang): ChatPart[]` con la clave por tipo (`INFOS_`, `ERROR_`, `PVP_`, `GUILD_`), sustitución de `%1..%n` por los parámetros, y para los ids `21` y `22` el segundo parámetro se cambia por el nombre del objeto (`I.u[id].n`). Clave inexistente → texto «Mensaje <tipo><id>» con los parámetros, nunca una excepción.
  4. `serverHtml.ts`: `sanitizeServerHtml(html): ChatPart[]` que solo reconoce `<font color='#RRGGBB'>`, `<b>`, `<i>`, `<u>` y `<br>`; cualquier otra etiqueta se descarta conservando su texto; entidades `&lt; &gt; &amp; &quot; &#39;` decodificadas; los colores se devuelven como dato (`{ t:"text", v, color }`), no como estilo.
  5. Prefijos: `linePrefix(channel, senderName): string` con los textos en español del contexto.
- **Checks nombrados:** `parseChatInput: /w needs a name`, `parseChatInput: /p alone sets default party`, `parseChatInput: /me wraps with asterisks`, `parseChatInput: /think prefixes THINK`, `parseChatInput: /m is unknown`, `splitMessage: replaces degree index by item part`, `splitMessage: keeps dangling degree as text`, `splitMessage: parses [6,-24] and [6, -24]`, `resolveInfo: substitutes %1 and %2`, `resolveInfo: Im022 shows item name`, `resolveInfo: unknown key falls back`, `sanitizeServerHtml: drops script tag keeps text`, `sanitizeServerHtml: keeps font color as data`.
- **Test primero:** sí.

### T3: selectores del HUD, intenciones de barras y menú contextual (SONNET, aritmética y reglas con spec cerrada)

- **Lectura:** este sprint, «HUD: datos y paquetes» y «Menú contextual sobre actores»; `docs/research/01-protocolo.md` §3.7 (bloques de `As`); `docs/CONTRACTS.md` §C4.
- **Pasos:**
  1. Parsers que falten: `Ow<usados>|<máximo>`, `ILS<ms>`, `ILF<n>`, `SL…` (posición hex o `_`), `SM<id>|<pos>`, `SR<pos>`, `OrA<pos>;<plantilla>;<efectos>`, `OrA<pos>;<-n>;QS`, `OrR<pos>`. Reducer: `stats.regen = { msPerHp, since } | null`; barras en `spells.shortcuts: Map<pos, spellId>` y `inventory.shortcuts: Map<pos, { kind:"item", templateId, effects } | { kind:"quickSet", index }>`.
  2. `selectDisplayedHp(state, now)`: fuera de pelea, fórmula del contexto; en pelea, la de `GTM`. `selectApMp(state)`; `selectXpProgress(state)`; `selectBannerSheet(state)` → `{ name, className, level, pods, podsMax, energy, energyMax, kamas }` para la ficha del banner.
  3. `selectMapInfo(state, lang)` → `{ areaName, subareaName, x, y } | null`. `selectMinimap(state, lang, markers)` → 35 casillas `{ dx, dy, x, y, exists, current, marker? }`. Índice por superárea precalculado una vez por lang (no recorrer los 10 563 mapas en cada render).
  4. `selectQuickBar(state, tab, page)` → 20 huecos `{ position, content }` con las páginas del contexto.
  5. Intenciones: `moveSpellShortcut` → `SM<id>|<pos>` (1 a 31); `removeSpellShortcut` → `SR<pos>`; `setItemShortcut` → `OrA<pos>;<guid decimal>` (convierte desde el guid hex del inventario); `moveItemShortcut` → `OrM<a>;<b>` (rechaza `a == b` o fuera de 1 a 30); `removeItemShortcut` → `OrR<pos>`; `partyInvite` → `PI<nombre>`; `attackGroup` no se implementa aquí: es la del sprint 14 (`moveTo` primero y después `YAM|<idGrupo>`).
  6. `buildActorMenu(actor, ctx)` → `MenuItem[]` con `{ id, label, icon?, disabledReason?, intent? }` según la tabla del contexto; `ctx.availableIntents` dice qué intenciones existen (se calcula una vez desde el registro de intenciones).
- **Checks nombrados:** `selectDisplayedHp: adds one hp per interval`, `selectDisplayedHp: caps at max`, `selectDisplayedHp: rebases on new As`, `selectDisplayedHp: uses GTM in fight`, `selectXpProgress: handles max equal min`, `selectMinimap: marks current and existing cells in superarea`, `selectQuickBar: spell page 2 covers 21 to 31`, `parses SL hex position and underscore`, `setItemShortcut: converts hex guid to decimal`, `moveItemShortcut: refuses same position`, `buildActorMenu: player entries with disabled reasons`, `buildActorMenu: npc actions from lang`.
- **Test primero:** sí (aritmética de vida, XP y páginas).

### T4: banner (SONNET, panel con maqueta cerrada sobre el sistema de diseño)

- **Lectura:** `docs/design-system.md`; capturas `docs/maquetas/capturas/16-hud-*.webp`; CSS de `.hd-banner` y sus piezas en `docs/maquetas/fuente/template.html`; este sprint, «Maqueta general» y «HUD: datos y paquetes».
- **Pasos:** banner de 1280×150 unidades a todo el ancho, fondo en degradado de `--c-parch-100` a `--c-parch-200` con borde superior de 2 unidades `--c-wood-800`.
  1. **Barra de XP**: 7 unidades de alto pegada al borde superior, a todo el ancho, degradado de `--c-accent-soft` a `--c-accent-gold` sobre `--c-parch-300`; tooltip «Nivel N: <xp> / <xpMax> (<%>)».
  2. **Minimapa** (x 10, y 14): `Minimap` con 7×5 casillas de 26×25 unidades, marco de 2 unidades `--c-wood-600` y radio 8; casilla inexistente transparente, existente `--c-parch-300`, actual `--c-accent`, marcador como punto, bandera roja como icono; esquina inferior derecha con «x, y» sobre una pastilla `--c-wood-950` al 80 %.
  3. **Corazón** (x 206, y 10): `Gauge` variante `ring` de 132 unidades, anillo `--c-hp-ring` sobre `--c-parch-400` y corazón con relleno en degradado (tokens del sprint 15), texto blanco en dos líneas `pdv` (22 negrita) / `pdvMax` (15). A su derecha (x 346), dos insignias de 44 unidades en columna: PA (estrella azul `--c-chat-whisper`) y PM (bota `--c-ok`) con el número en blanco. Fuera de pelea las insignias muestran el total con opacidad 0,75; en pelea crecen un 10 % y brillan.
  4. **Ficha** (x 420, 300 de ancho): nombre del personaje en 16 negrita `--c-wood-600`, «Clase · nivel N» debajo, y tres filas de etiqueta, barra y cifra: «Pods» (`<usados> / <máximo>`), «Energía» (`<actual> / 10.000`, barra en degradado naranja) y «Kamas» (cifra en `--c-accent-gold`). Cada fila con su tooltip. Los pods salen de `Ow<usados>|<máximo>` (`SocketManager.java:306`), las kamas del bloque 1 de `As` y la energía del bloque 6 (`<energía>,10000`, `Player.java:2908-2922`); el sprint 21 amplía con el inventario.
  5. **Botones de menú** (a la derecha, sobresalen 24 unidades por encima del banner): 9 botones redondos de 42 unidades en degradado naranja con borde `--c-wood-600` e icono SVG blanco (sprint 07), con tooltip «Nombre» y su tecla: Ficha (C), Hechizos (S), Inventario (I), Oficios (J), Misiones (Q), Mapa del mundo (M), Amigos (F), Gremio (G), Opciones (O). Llaman a `onOpenPanel(id)`; los paneles que aún no existen están deshabilitados con «Disponible en el sprint N» (21, 21, 21, 21, 29, 24, 23, 23, 30). Las teclas las fija el sprint 30; aquí solo se muestran. El sprint 19 añade un décimo botón, «Héroes».
  6. **Barra de accesos rápidos** (abajo a la derecha, a 14 del borde): flechas de página y número de página a la izquierda; 2 filas × 10 huecos de 40 unidades con 4 de separación sobre un fondo `--c-parch-300` con borde `--c-wood-500`; a la derecha, dos pestañas verticales «Hechizos» y «Objetos». Hechizo: icono del hechizo vía `@dc/assets-runtime` (si falta, iniciales del nombre), nivel en la esquina. Objeto: icono del objeto con la cantidad; conjunto rápido: icono del conjunto con «QS». Hueco vacío con borde punteado.
  7. **Arrastrar y soltar**: hechizo de hueco a hueco → `moveSpellShortcut`; fuera de la barra → `removeSpellShortcut`; objeto desde el inventario (dato `application/x-dc-item` con el guid hex) → `setItemShortcut`; objeto de hueco a hueco → `moveItemShortcut`; fuera → `removeItemShortcut`. Mientras el servidor no confirma (`SM`/`OrA`/`OrR`), el hueco destino muestra el estado «pendiente» (opacidad 0,5) y vuelve atrás si no llega confirmación en 3 s.
  8. Clic en un hueco de hechizo llama a `onSpellActivate(spellId)` (lo usará el combate del sprint 18); en un hueco de objeto, solo tooltip.
  9. Estados: **normal**; **sin personaje** (banner con esqueletos); **en pelea** (insignias PA/PM resaltadas); **barra vacía** (huecos vacíos con borde punteado); **pendiente**; **error de assets** (iniciales).
  10. `MapInfo` sobre el mundo, arriba a la izquierda con margen de 16 y 12: «<área> (<subárea>)» en 22 negrita blanco con sombra de texto de 2 unidades `--c-wood-950`, debajo «Coordenadas: x, y» en 16 negrita. En pelea, a la derecha, la pastilla «En combate · tu turno» en `--c-danger`.
- **Checks nombrados:** `Banner: renders hp from selector`, `QuickBar: drop spell on slot calls moveSpellShortcut`, `QuickBar: drop item from inventory converts payload`, `QuickBar: pending slot reverts after 3s without ack`, `MenuButtons: unavailable panel disabled with sprint tooltip`, `MenuButtons: shows nine buttons with their key`, `Minimap: highlights current cell`, `Banner: shows pods energy and kamas`; capturas `hud-banner-world.png`, `hud-banner-fight.png`, `hud-banner-empty.png`, comparadas a ojo con `docs/maquetas/capturas/16-hud-*` (diferencias aceptadas en el informe).
- **Test primero:** no.

### T5: chat (SONNET, panel denso con maqueta cerrada)

- **Lectura:** `docs/design-system.md`; capturas `docs/maquetas/capturas/16-hud-mundo.webp` y `16-hud-chat-vacio.webp`; CSS de `.hd-chat` y script del chat en `docs/maquetas/fuente/template.html`; este sprint, «Chat: formatos exactos»; `packages/game-core/src/chat/` (T1 y T2).
- **Pasos:** capa flotante de 390×320 unidades sobre el mundo, a 10 del borde izquierdo y 10 por encima del banner, radio 12, fondo `--c-parch-50` al 62 % con desenfoque de 3 unidades detrás (`backdrop-filter`), borde de 2 unidades `--c-wood-600` al 33 % y sombra suave; al pasar el ratón o con el foco dentro, el fondo sube al 92 % y el borde a `--c-wood-500`. El texto del registro lleva un halo claro para leerse sobre el mapa. Un botón «Plegar» la reduce a filtros y entrada (el mundo queda libre) y otro la vuelve a desplegar.
  1. **Filtros** (alto 36): 10 casillas cuadradas de 20 unidades con el color de su grupo (marcada: rellena con una marca blanca; desmarcada: fondo claro con borde del color) y su tooltip (texto propio en español, no el del lang); a la derecha, botones de 28 unidades: buscar en el registro (abre una fila de búsqueda bajo los filtros), plegar o desplegar y vaciar el registro. Al desmarcar un grupo con letra de servidor, se manda `setChannel` (con un `Dialog` de aviso solo la primera vez para el general: «Si desactivas el canal general no podrás escribir en él»).
  2. **Registro**: `List` virtualizada con altura de fila variable por medición (o filas de una línea con ajuste a varias; se acepta `measureElement` de `@tanstack/react-virtual`); `--fs-s`; cada línea con su color de canal, prefijo y nombre del emisor en negrita y clicable (abre `ContextMenu` con «Mensaje privado» e «Invitar al grupo»). Se pega al fondo si el usuario está abajo; si ha subido, aparece un botón «Mensajes nuevos (N)». Hora opcional `[hh:mm]` (ajuste local, por defecto apagado).
  3. **Enlaces**: un objeto se pinta como `[Nombre]` subrayado con el color de su rareza (si los efectos traen `f186`, D §3.15) o `--c-chat-trade`; al pasar el ratón, `Tooltip` con nombre, nivel y tipo del lang; al hacer clic, fija el tooltip (la ficha completa es del sprint 21). Una posición se pinta subrayada y al hacer clic pone la bandera en el minimapa.
  4. **Entrada** (alto 42): botón de canal a la izquierda (34×30 unidades en `--c-wood-600`, muestra `/s`, `/p`…) que abre un menú con los canales, cada uno con su color y su comando; campo de texto con `maxLength` 200 y contador al pasar de 180; `Enter` envía con `parseChatInput` + `say`; flecha arriba y abajo recorren los últimos 20 mensajes enviados; `Esc` quita el foco y lo devuelve al mundo. `Mayús+clic` en un objeto de cualquier panel llama a `chatInsertItem(item)`, que inserta `[Nombre]` en la entrada y registra la referencia.
  5. Estados: **vacío** («No hay mensajes»), **normal**, **filtrado** (todos los grupos ocultos: «Todos los canales están ocultos»), **error de envío** (línea local en `--c-chat-error` con el motivo de `IntentResult`), **sin conexión** (entrada deshabilitada con «Sin conexión»).
- **Checks nombrados:** `ChatInput: enter sends via parseChatInput`, `ChatInput: arrow up recalls last sent`, `ChatInput: shift click item inserts bracket name`, `ChatLog: hides lines of unchecked group`, `ChatLog: sticks to bottom unless scrolled up`, `ChatFilters: unchecking general warns once`, `ChatPanel: collapse keeps filters and input`, `ItemLink: hover shows tooltip with level`; capturas `hud-chat-normal.png`, `hud-chat-filtered.png`, `hud-chat-empty.png`, comparadas a ojo con `docs/maquetas/capturas/16-hud-mundo` y `16-hud-chat-vacio`.
- **Test primero:** no.

### T6: montaje en el `GameLayout`, menú contextual del mundo, capturas y e2e (SONNET, integración con revisión)

- **Lectura:** `apps/desktop/src/renderer/shell/GameLayout.tsx` (sprint 15); `docs/CONTRACTS.md` §C7 (`on("actorClick")`); `tools/bot/README.md` (sprint 04); este sprint, «Menú contextual sobre actores».
- **Pasos:**
  1. `GameLayout` coloca `Banner` en `hud-bottom` y, en la capa superpuesta al canvas, `ChatPanel` (abajo a la izquierda) y `MapInfo` (arriba a la izquierda), todos con `sessionId` de la sesión activa. El clic que cae sobre el chat no llega al mundo; el que cae fuera del chat, sí.
  2. Suscribirse a `world.on("actorClick")`: con botón derecho, `ContextMenu.openAt(x, y, buildActorMenu(...))`; con botón izquierdo no se toca el comportamiento del sprint 14.
  3. `Esc` cierra primero el menú contextual, después la ventana superior (sprint 15) y por último quita el foco del chat.
  4. Grabar con el bot `fixtures/scenarios/hud-world.jsonl` (entrada al mundo de `dctest1` con `SL`, `OrA`, mensajes de chat de `dctest2`, un `Im` y un `cs`) y escribir `apps/desktop/e2e/visual/hud.spec.ts` con las capturas de T4 y T5 sobre esa réplica.
  5. `tools/bot/e2e/sprint16.e2e.ts`: `dctest1` y `dctest2` en el mismo mapa (con `resetCharacter()`); `dctest1` envía `say { channel:"*", text:"hola [Pan]", items:[pan] }` con un objeto de su inventario; `dctest2` espera un `chat.message` con `senderName` de `dctest1` y `itemsData` que empieza por el id de plantilla del pan; después `dctest1` envía un privado a `dctest2` y se comprueban `T` en el emisor y `F` en el receptor. Al terminar, ambos vuelven a su mapa.
- **Checks nombrados:** `pnpm exec vitest run --project e2e sprint16` (`sprint16 chat between two accounts`: general y privado con objeto, corregido en el sprint porque el servidor descarta los objetos en `*`; el fichero incluye además los bloques de grabación de goldens); `hud.spec.ts` en verde; `GameLayout: right click on player opens context menu`.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| Parsers y `say` de T1 | `packages/protocol/test/chat.test.ts`, `packages/game-core/test/chat/say.test.ts` | Formatos y reglas de envío |
| Golden `chat/*`, `info/*` | `packages/protocol/test/golden` | Paquetes reales del oráculo |
| Modelo de mensaje de T2 | `packages/game-core/test/chat/model.test.ts` | Comandos, enlaces, `Im`, `cs` |
| Selectores de T3 | `packages/game-core/test/selectors/hud.test.ts` | Vida, XP, minimapa, barra |
| `buildActorMenu: *` | `packages/game-core/test/selectors/actorMenu.test.ts` | Entradas por tipo de actor |
| Componentes de T4 y T5 | `packages/ui/test/hud/*.test.tsx` | Interacciones |
| Capturas del HUD | `apps/desktop/e2e/visual/hud.spec.ts` | Banner y chat en sus estados |
| `sprint16 chat between two accounts` | `tools/bot/e2e/sprint16.e2e.ts` | Chat real con objeto enlazado y privado |

## Criterios de aceptación

```bash
pnpm check                      # verde
pnpm exec vitest run --project e2e sprint16   # verde contra Demonis local (`test:e2e -- x` no filtra)
pnpm test:ui -- hud             # capturas aprobadas
```

El informe incluye la tabla real de filtros grabada con el oráculo (T1) y las capturas del banner y del chat.

## Fuera de alcance

- Burbujas de texto sobre los personajes y emotes animados (sprint 23).
- Ficha completa de objeto al pulsar un enlace (sprint 21).
- Autopilot por doble clic en el minimapa (`YAP`) y mapa del mundo (sprint 24).
- Uso de objetos desde la barra (`OU`) y lanzar hechizos desde la barra en pelea (sprints 21 y 18; aquí solo se expone `onSpellActivate`).
- Atajos de teclado de la barra (1 a 0) y opciones del chat (sprint 30).
- Amigos, gremio y canales avanzados (sprint 23).

## Trampas conocidas

- **Guid hex frente a decimal:** el inventario trae el guid en hex (`ASK`, `OAKO`), pero `OrA` y `EMO` lo esperan en decimal. Un objeto de guid `1a` es `26` en `OrA`.
- **Posición de hechizo en hex:** `SL` la manda en hex (`1` a `1f`), `SM` la recibe y la devuelve en decimal.
- **Canal `*` desactivado:** el servidor descarta el mensaje sin responder. La entrada avisa en lugar de enviar.
- **`M10` y antiflood:** dos mensajes rápidos en general se pierden en silencio salvo el `M10`; el antiflood local evita el caso normal.
- **El lang `es` está en francés** en muchas claves de `INFOS_`/`ERROR_`: los mensajes `Im` saldrán en francés hasta que haya traducción (anotarlo en `docs/backlog.md`, no traducir a mano aquí).
- **`cMK` con `|` en el texto:** si otro cliente no quitó los `|`, el quinto campo se desplaza; tomar `itemsData` como «todo lo que sigue al cuarto `|`» lo evita para los mensajes sin `|` y deja visible el resto en los raros que lo tengan.
- **No pintar HTML del servidor:** `cs` pasa por `sanitizeServerHtml`; nunca `dangerouslySetInnerHTML`.
- La lista virtualizada con altura variable recalcula al cambiar `--ui-scale` (misma trampa del sprint 15).

## Preguntas abiertas

| # | Pregunta | Impacto (alto/bajo) | Opción provisional |
|---|---|---|---|
| 1 | Correspondencia exacta entre grupos de filtro y letras `cC` (sobre todo el grupo 3, privado, grupo y equipo) | Bajo | La del contexto; T1 la confirma con el oráculo antes de enviar `cC` |
| 2 | ¿Chat dentro del banner (como el Dofus original) en vez de columna lateral? | Firmada (usuario, 17-oct-2026) | Ni banner ni columna: capa flotante semitransparente de 390×320 sobre el mundo, abajo a la izquierda, plegable (maqueta HUD v8) |
| 5 | Botones del menú del banner | Firmada (usuario, 20-oct-2026) | Nueve: Ficha, Hechizos, Inventario, Oficios, Misiones, Mapa del mundo, Amigos, Gremio y Opciones (se añade Oficios) |
| 3 | Número de huecos de la barra de hechizos visibles por página (el servidor admite 1 a 31) | Bajo | 20 por página, 2 páginas |
| 4 | Traducción de los textos `INFOS_`/`ERROR_` del lang (vienen en francés) | Bajo | Se muestran tal cual; tarea en el backlog del sprint 30 |
