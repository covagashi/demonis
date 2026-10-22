HECHO

# Sprint 16: HUD (banner, chat, barras, menú contextual, minimapa y accesos rápidos)

Estado: **HECHO** (22-oct-2026). Hechas T1 a T6, las revisiones por tarea de T4, T5 y T6 y la revisión final (una ronda de corrección). Los tres criterios de aceptación pasan.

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
| T6 montaje, capturas y e2e | `s16_t6` (Sonnet 5.5); revisión dentro de `s16_final` | worktree, `ee15d40` (merge `7d36168`) | HECHO |
| Revisión final | `s16_final` (Opus 5.5); ronda 1 `s16_r1` (Sonnet 5.5) | `main`, `a6ef4ae` | HECHO |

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

## T6: montaje del HUD, menú contextual, capturas y e2e (HECHO)

- `apps/desktop/src/renderer/hud/`: `ActiveHud.tsx` (`ActiveHudLeft` con `MapInfo` y `ChatPanel`
  `key={sessionId}`; `ActiveBanner`), `useActorMenu.ts` (`buildActorMenu` con `AVAILABLE_INTENTS` y
  `ContextMenu.openAt`), `flagStore.ts` (bandera del minimapa por sesión), `langLookup.ts`. El clic
  derecho sobre un actor abre el menú; el izquierdo sigue como en el sprint 14. El clic sobre el chat no
  llega al mundo (el canvas solo escucha sus propios eventos y la capa del HUD no captura el puntero
  fuera de los paneles).
- Escenario `fixtures/scenarios/hud-world.jsonl` grabado con `tools/bot/scripts/record-hud-scenario.ts`.
- Capturas `apps/desktop/e2e/visual/hud.spec.ts-snapshots/`: `hud-world`, `hud-empty-bar`,
  `hud-empty-chat` y `hud-actor-menu` (`-ui-linux.png`), repetibles en tres pasadas.

![HUD sobre el mundo](../../apps/desktop/e2e/visual/hud.spec.ts-snapshots/hud-world-ui-linux.png)
![Menú contextual](../../apps/desktop/e2e/visual/hud.spec.ts-snapshots/hud-actor-menu-ui-linux.png)

Diferencias aceptadas con `16-hud-mundo.webp`: mapa y datos reales (`dctest1` nivel 1 sin XP, botones
de menú deshabilitados hasta sus sprints, iniciales en lugar de iconos de hechizo porque `assets-out` no
exporta esos iconos, franjas laterales del mapa 7411 del ajuste del sprint 12, mensajes del servidor en
francés donde lo está el lang). Estructura, medidas y posiciones coinciden.

Desviaciones: no hay captura en pelea (el estado de pelea llega en los sprints 17 y 18; el banner en
pelea está en el catálogo de `@dc/ui`); `hideHud(page)` oculta los huecos del HUD en los specs
`world-host` y `visual/move` para no regrabar las capturas de los sprints 12 y 14 (la revisión final lo
dio por bueno); el e2e deja un pan en el inventario de `dctest1` (no se puede borrar hasta el sprint
21); el `WorldPopupMenu` de objetos no se migra a `ContextMenu.openAt` (pasa al sprint 24,
`docs/decisions.md`).

E2E (`pnpm exec vitest run --project e2e sprint16`, describe `sprint16 chat between two accounts`):
general sin objeto que `dctest2` oye; privado con objeto enlazado (`itemsData` empieza por `468!`,
desviación aceptada porque el servidor descarta los objetos en `*`); privado sin objeto con `T` en el
emisor y `F` en el receptor. El fichero incluye además los bloques de grabación de goldens de T1 y de la
ronda 1 (15 tests en total).

## Revisión final (HECHO)

`s16_final` (Opus 5.5) confirmó el enrutado de clics, el menú de actores, los selectores con el lang,
el reloj de la vida y el orden de `Esc`, y dio por bueno `hideHud`. Ocho hallazgos arreglados en la ronda
1 (`s16_r1`, `a6ef4ae`):

1. El menú de actores se cierra al cambiar de mapa o de sesión y descarta la acción si la sesión activa
   ya no es la de apertura.
2. Pestaña y página del banner por sesión, `Banner` con `key={sessionId}`; `MapInfo`, `Minimap` y
   `QuickBar` llevan `sessionId` (C8).
3. `cMEf` da «<nombre> no está conectado», `M10` «Espera un momento antes de volver a escribir», e
   `IC<x>|<y>` pone la bandera del minimapa (`IC|` la borra). `reduce.ts` no enrutaba `info.server` ni
   `info.compass`.
4. Goldens reales de los paquetes de T3 en `fixtures/golden/hud/{enter,spells,items,sit}.jsonl`, con test
   de protocolo (12 tests).
5. `docs/CONTRACTS.md` con la ampliación de C8 y la de C4 de T2.
6. El chat montado recuerda el aviso del general y la hora (`hud/chatSettings.ts`, almacén C2) y muestra
   el canal de administración a un MJ.
7. `Esc` cierra el menú de canales antes que una ventana.
8. El describe del e2e se llama `sprint16 chat between two accounts`.

Además, la vida avanza con la regeneración sin paquetes nuevos (test con temporizadores falsos). Hallazgo
del servidor documentado en `docs/server-issues.md`: un segundo `eU1` no levanta al personaje sentado
(`GameClient.java:6099-6106`).

Verificación tras la ronda: `pnpm check` 1.231 tests en 185 ficheros; `pnpm test:ui -- hud` 4 de 4 más el
catálogo de `@dc/ui`; `visual/move` y `world-host` 8 de 8; e2e `sprint16` 15 de 15. Contenedores
parados.

Desviaciones de rutas de la tabla de entregables: los parsers de `info`, `spell` e `item` están en
`packets/chat.ts` y `packets/hud.ts`; los tests de protocolo en `test/packets/`.

## Pendiente

- Tabla real «grupo de filtro a letras de `cC`» grabada con el oráculo del cliente Flash.
- Captura del HUD en pelea (sprints 17 y 18) e iconos de hechizo en la barra (exportarlos en el pipeline).
- Capturas `-win32` y `-darwin` del HUD cuando se trabaje en esas plataformas.
