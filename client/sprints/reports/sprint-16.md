PARCIAL

# Sprint 16: HUD (banner, chat, barras, menú contextual, minimapa y accesos rápidos)

Estado: **PARCIAL** (en curso desde el 21-oct-2026).

**Dependencias.** 14 y 15 en `HECHO`; 12 y 13 en `PARCIAL` solo por la comparación con el cliente
Flash. El usuario autorizó el 21-oct-2026 empezar este sprint y los siguientes en esas condiciones.
El oráculo con el cliente Flash no está disponible: los goldens de T1 se graban con el bot contra el
Docker y la tabla de filtros del Flash queda pendiente (se usa la del sprint, pregunta abierta 1).

| Tarea | Ejecutor | Rama y commit | Estado |
|---|---|---|---|
| T1 protocolo y estado del chat | `s16_t1` (Sonnet 5.5) | worktree, `515f757` (merge `f4eb00c`) | HECHO (sin tabla de filtros del Flash) |
| T2 modelo de mensaje | `s16_t2` (Sonnet 5.5) | `main`, `f69566c` | HECHO |
| T3 selectores del HUD, barras y menú contextual | `s16_t3` (Sonnet 5.5) | worktree, `4af7780` | HECHO |
| T4 banner | `s16_t4` (Sonnet 5.5); revisión `s16_t4-review`, ronda `s16_t4-r1` | worktree, `86a8691` (merge `5a4bbb8`); arreglos `e200a1b` | HECHO |
| T5 chat | `s16_t5` (Sonnet 5.5); revisión `s16_t5-review`, ronda `s16_t5-r1` | `main`, `23f8b0c`; arreglos `63bf326` | HECHO |
| T6 montaje, capturas y e2e | `s16_t6` (Sonnet 5.5) | worktree | en curso |

## T1: protocolo y estado del chat (HECHO)

- Parsers `cMK` (campos 1 a 3 por posición, todo lo que sigue al cuarto `|` como `itemsData`), `cME`,
  `cs`, `cC`, `Im`, `M` e `IC` en `packages/protocol/src/packets/chat.ts`; emisores `out.chat.say` y
  `out.chat.channel` en `emit/chat.ts`. `ChatState` con tope de 500 líneas, intenciones `say` (todas las
  reglas del sprint; `tooLong` rechaza en lugar de truncar) y `setChannel` (un `cC` por letra).
- Test primero: 28 en rojo en 3 ficheros; después verde con los nombres exactos.
- Goldens grabados con el bot contra el Docker (`dctest1` y `dctest2` en el mapa 10000):
  `chat/{channels,general,emote,think,whisper,whisper-offline,items,items-general,command}.jsonl` e
  `info/{cs,im}.jsonl`. Sin oráculo del Flash: no hay `filters.jsonl` y la tabla «grupo de filtro a
  letras» es la del sprint (pregunta abierta 1, en el backlog). `M10` no se provocó (el antiflood local
  lo evita).
- Hallazgos del servidor: en `*` descarta los datos de objeto (`GameClient.java:2289`, en
  `docs/server-issues.md`; el e2e de T6 enlaza el objeto por privado); `:` y `?` exigen nivel 6
  (`SocketManager.java:1313`, igual en el Kotlin); el servidor confirma `cC` con el mismo paquete; el
  `cC` inicial llega como `cC+*#!pi$:?%^@` (con `@` por ser MJ).
- Al fusionar con T3 hubo conflictos de «añadir los dos» en 8 ficheros; `INTENT_REGISTRY` (un `Record`
  completo por tipo de intención) obligó a registrar `say` y `setChannel`.

## T2: modelo de mensaje (HECHO)

`chat/{commands,inline,serverHtml,model}.ts`: `parseChatInput`, `splitMessage`, `resolveInfo`,
`sanitizeServerHtml` (tokenizador propio, sin DOM; colores y `<b>`, `<i>`, `<u>` como datos) y
`linePrefix`. `reduce` no recibe el lang: la línea guarda el texto crudo, `itemsData` y la entrada `Im`,
y `selectChatLines(state, lang)` rehace las partes con el lang (memoizado). `Im` genera una línea por
entrada. Test primero (la suite no cargaba) y después los 13 nombrados en verde. Los textos `Im` salen
en francés donde lo está el lang `es` (backlog, sprint 32).

## T3: selectores del HUD, barras y menú contextual (HECHO)

Parsers `Ow`, `ILS`, `ILF`, `SL`, `SM`, `SR`, `OrA` (normal y `QS`) y `OrR`; emisores `out.hud.*`;
reducers de `As` (ahora sí), regeneración, hechizos y accesos; selectores `selectDisplayedHp`,
`selectApMp`, `selectXpProgress`, `selectBannerSheet(state, lang)` (necesita el lang para el nombre de
clase), `selectMapInfo`, `selectMinimap` (índice por superárea una vez por lang) y `selectQuickBar`;
intenciones de barra y `partyInvite`; `buildActorMenu`. Test primero (9 tests y 2 suites en rojo) y
después los 12 nombrados en verde. Desviaciones: `GTM` aún no existe (`FightState.self` preparado, test
con estado construido, sprint 17); `ILS` puede llegar antes del primer `As`; `ILF<n>` con n > 0 no cambia
nada (el cliente ya cuenta la regeneración); `SLA` y `SLo-` caen en `malformed` (backlog, sprint 17);
las entradas de PNJ, Intercambiar, Desafiar y Ver ficha salen deshabilitadas hasta sus sprints.

## T4: banner (HECHO)

`packages/ui/src/hud/{Banner,HeartGauge,QuickBar,Minimap,MapInfo,MenuButtons}/`, presentacionales (los
datos llegan ya seleccionados; el pegamento con la sesión es de T6). Tokens `--c-chat-*` y los del HUD.
Capturas como historias de Ladle (`packages/ui/visual/__screenshots__/hud--banner--*-linux.png`: `world`,
`fight`, `empty` y cuatro estados más), repetibles.

![Banner](../../packages/ui/visual/__screenshots__/hud--banner--world-linux.png)

Diferencias aceptadas con la maqueta: sin mundo ni chat detrás en la historia (eso se ve en T6), iconos
de hechizo genéricos, cifras con espacio fino («7 466 / 10 000», regla del sistema de diseño anotada en
`docs/design-system.md`, aunque el sprint escriba «10.000»), corazón SVG propio con `role="meter"`.

Revisión `s16_t4-review` y ronda `s16_t4-r1` (`e200a1b`): el tooltip de un botón deshabilitado ahora
muestra la tecla y el motivo; los tests recorren los 9 botones con sus sprints, cubren quitar arrastrando
fuera de la barra, la página 2 de hechizos, `MapInfo` y fijan las cifras literales; soltar un hechizo en
su propio hueco ya no emite `SM`.

## T5: chat (HECHO)

`packages/ui/src/hud/Chat/` (`ChatPanel`, `ChatFilters`, `ChatLog` virtualizado, `ChatInput`,
`ItemLink`, `bus.ts` con `chatInsertItem` por `sessionId`). Capturas `hud--chat--*-linux.png` (normal,
filtrado, vacío, plegado, error de envío, sin conexión, búsqueda y filtro parcial), repetibles.

![Chat](../../packages/ui/visual/__screenshots__/hud--chat--normal-linux.png)

Revisión `s16_t5-review`: cumple lo pedido (sin `dangerouslySetInnerHTML`, `cC` por letra, aviso del
general una vez, historial, contador, sin conexión); seis hallazgos menores en la ronda 1.
Ronda `s16_t5-r1` (`63bf326`): las flechas conservan el borrador; `/q` cambia al canal de
administración (visible en el menú solo con `isAdmin`); la línea local de error se ve aunque el filtro
«Errores» esté desmarcado; su hora sale de un reloj inyectable; el actualizador del campo ya no tiene
efectos laterales; cambiar filtros o búsqueda no cuenta como «Mensajes nuevos». Además, `Enter` no
envía durante la composición IME y hay test de aislamiento por sesión de `chatInsertItem`.
