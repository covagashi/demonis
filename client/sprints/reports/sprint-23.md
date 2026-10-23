HECHO

# Sprint 23: social (grupo, amigos y enemigos, gremio y chat avanzado)

Estado: **HECHO** (23-oct-2026). Hechas T1 a T11, las revisiones por tarea de T7 a T10, la conexión del menú de
jugador con el selector de T6 y la revisión final (`s23_final`, Opus 5.5) con una ronda. Los criterios de
aceptación pasan (con el filtro del e2e corregido, ver «Comandos»). Las cuatro capturas quedan a la espera de
que el usuario las vea, como en los sprints anteriores.

**Dependencias.** 22 en `HECHO`.

| Tarea | Ejecutor | Commits | Estado |
|---|---|---|---|
| T1 capturas y formatos de gremio | `s23_t1` (Sonnet 5.5) | worktree, `0534d612` (merge `afc85ed6`) | HECHO |
| T2 grupo en el núcleo | `s23_t2` (Sonnet 5.5) | worktree, `ca28c194`, `d49bafa6` (merge `09044e16`) | HECHO |
| T3 amigos y enemigos | `s23_t3` (Sonnet 5.5) | worktree, `d58bd445` (merge `3b4c0fd0`) | HECHO |
| T4 chat avanzado en el núcleo | `s23_t4` (Sonnet 5.5) | worktree, `a798fe06` (merge `1d17e30a`) | HECHO |
| T5 gremio en el núcleo | `s23_t5` (Sonnet 5.5) | worktree, `43b78795` (merge `ddddc3ed`) | HECHO |
| T6 menú de jugador y enlaces | `s23_t6` (Sonnet 5.5) | worktree, `99e2b159` (merge `2f70988a`) | HECHO |
| T6 conexión al menú del renderer | `s23_t6b` (Sonnet 5.5) | worktree, `d83dc83f` (merge `6a70ba37`) | HECHO |
| T7 panel de grupo | `s23_t7` (Sonnet 5.5); revisión `s23_t7-review` | worktree, `18753fd0` (merge `1c376bac`) | HECHO |
| T8 panel de amigos | `s23_t8` (Sonnet 5.5); revisión y ronda 1 `s23_t8-fix1` | worktree, `4f7b34ec`, `5550086e` (merges `1c31f640`, `c0aa0d3e`) | HECHO |
| T9 panel de gremio | `s23_t9` (Sonnet 5.5); revisión `s23_t9-review`; ajuste del orquestador | worktree, `272db3fa` (merge `ac92ee05`); `fa921ac1` | HECHO |
| T10 chat avanzado (UI) | `s23_t10` (Sonnet 5.5); revisión; ronda 1 del orquestador | worktree, `7f95a395` (merge `9c5e9af0`); `515ee24f` | HECHO |
| T11 e2e social | `s23_t11` (Sonnet 5.5) | worktree, `f49c94e1` (merge `3ce74fc2`) | HECHO |
| e2e del 16 y diagnóstico de `restoreWorld` | orquestador | `13fc10e1` | HECHO |
| Revisión final | `s23_final` (Opus 5.5); arreglos del orquestador | `54106516` | HECHO |

## T1: capturas

Notas completas, con la tabla de formatos de gremio campo a campo, en `sprint-23-t1.md`. Grabadas con
`tools/bot/scripts/record-sprint23.ts`; `oracle-proxy lint` da `OK 92 ficheros, 4152 registros`.

- `party/`: `invite-accept`, `invite-errors` (n y a), `follow` (con `PG`), `where`, `kick-leave`,
  `invite-8members`.
- `friends/`: `add-list-remove` (`FA%` y `FA*`), `enemy`, `online-notice`.
- `guild/`: `stats-info`, `boosts-houses-farms`, `invite-join`, `notes-profile`, `kick`.
- `chat/antiflood.jsonl`. `channels`, `private` y `private-offline` ya los cubrían `channels.jsonl`,
  `whisper.jsonl` y `whisper-offline.jsonl` del sprint 16.

Hallazgos que cambian lo que decía el sprint:
- `gIM-` no existe: salir o expulsar solo manda `gK` a los implicados; la UI vuelve a pedir `gIM`.
- `FL`/`iL`: el primer campo es el seudónimo de la cuenta; nivel y alineación solo si el amigo también te tiene.
- `iAK` lleva el nombre de login, y los errores de enemigos salen como `FDEf` (`docs/server-issues.md`).
- `Im0143` nunca llega: `Account.sendOnline` busca personajes con ids de cuenta (`docs/server-issues.md`). El
  cliente lo implementa según el Java, sin captura.
- `FAEy` es inalcanzable (añadirte a ti mismo da `FAEf`).
- Las líneas de Java del texto del sprint eran de la 1.8.60; el código cita la 1.8.102.

**Del Java, sin captura** (preguntas 7 y 8): `PIEf`, `FS`, `iDE`, `Im0143`, `gJEo`, `gCEae`, `Im155` y
`gIF`, `gIH`, `gITM`, `gITp`, `gITP`, `gT` con datos. Tienen test de parser con líneas sintéticas.

## Test primero

- **T4 (reglas de chat y saneado):** se hizo con test primero en su tarea; la salida en rojo no quedó en este
  informe.
- **Revisión final:** los dos tests nuevos dieron rojo antes del arreglo:
  ```
  × say intent > say: party channel needs a party, not just a pending invite
  × party intents > refuse clears local invite
  Tests  2 failed | 25 passed (27)
  ```
  y verde después (27 de 27).

## Núcleo

- **Grupo (T2):** amplía el `PartyState` del sprint 20 con `following`, `invite` y `locations`; la brújula sigue
  en `ChatState.compass` (pregunta 5). Trampas cubiertas: `PR` con `PCK` es aceptación, `IH` sin grupo no toca
  el estado, colores de `PM` en decimal.
- **Amigos y enemigos (T3):** `SocialState.friends`/`enemies` por cuenta, `notifyOnConnect`, aviso `Im0143` como
  línea del canal `e` sin HTML.
- **Chat (T4):** `validateOutgoing` con longitud, caracteres prohibidos y antiflood por canal; privados por
  conversación, no leídos por pestaña, `sanitizeServerHtml` para `cs`.
- **Gremio (T5):** `gS` en base 36, `gIM` en decimal, derechos `G_*` de `Constant.java:602-618` y `can()` con la
  regla «derechos == 1 lo puede todo». La invitación vive en `SocialState.guildInvite` (llega sin gremio). Las
  intenciones sin derecho se rechazan en local con `noRights`.
- **Menú de jugador (T6):** `selectPlayerActions` (en combate solo susurrar; nada sobre uno mismo; invitar al
  gremio solo con `INVITE`) ya alimenta el menú contextual de jugador del renderer. `parseChatLinks` existe
  pero el chat sigue con `splitMessage` (backlog).

## Paneles y capturas (Linux)

| Panel | Captura | Revisión |
|---|---|---|
| Grupo (T7) | `sprint23-party`, `sprint23-party-invite` | Sin hallazgos |
| Amigos (T8) | `sprint23-friends`, `sprint23-friends-error` | 3 hallazgos, corregidos en una ronda |
| Gremio (T9) | `sprint23-guild`, `sprint23-guild-invite` | Sin hallazgos |
| Chat (T10) | `sprint23-chat`, `sprint23-chat-private`, `sprint23-chat-links` | 2 hallazgos, corregidos en una ronda; 1 aceptado |

- **T8, ronda 1:** los errores de enemigos (`FDEf`) ya se ven en la pestaña Enemigos; tras `iAK` se pide `iL`
  para recuperar la clave canónica y poder quitar; `*cuenta` en Enemigos va por la nueva `addEnemyByAccount`
  (`iA*`, `GameClient.java:8381-8389`).
- **T10, ronda 1:** cerrar una privada que no es la activa ya no lleva a General; volver a General devuelve el
  selector a `/s` si lo había fijado la pestaña anterior. Aceptado: cerrar una privada solo oculta la pestaña.
- **T9:** un miembro de rango 1 se trata como líder al editar derechos (mejora de la revisión).

Diferencias aceptadas frente a la maqueta o al texto:
- **Grupo:** el mapa de cada miembro sale de la última respuesta `IH` a `PW` (pregunta 9); el menú propio añade
  «Localizar» y «Salir del grupo».
- **Amigos:** ventana 620×540 (maqueta v13); «Ignorados» y «Unirse» deshabilitados (el servidor no los tiene);
  sin mapa ni «hace N» (el `FL` no los trae).
- **Gremio:** pestañas Miembros, Recaudadores y Rangos y derechos (maqueta v13, sin General, Casas ni
  Cercados); emblema de 64 con iniciales (pregunta 3); derechos por miembro (`gP`); recaudadores sin kamas,
  pods, XP ni «Defender».
- **Chat:** 390×320 fijo de la maqueta v8, sin redimensionado; General muestra todo; tooltip de objeto del 16.

## Revisión final

1. **Rechazar la invitación de grupo dejaba la tarjeta para siempre.** El servidor solo avisa al invitador
   (`GameClient.java:9676-9688`); `refuseParty` ahora borra la invitación en local, como ya hacía el gremio.
2. **`$` pasaba la regla «exige grupo» con solo una invitación pendiente.** `hasParty` exige ahora un grupo con
   jefe.

Entregables: están todos los tests nombrados con su nombre exacto, las cuatro capturas y el e2e. Falta
`fixtures/scenarios/sprint23-social.jsonl`: las capturas montan su escenario en memoria sobre
`sprint21-character.jsonl`, `hud-world.jsonl` y los goldens, como en el sprint 22.

## e2e

`tools/bot/e2e/sprint23-social.e2e.ts` (`sprint23 social flow`), con Dcuno y Dcdos en el mapa 10298 y solo
intenciones del núcleo (más `BACREATEGUILD`):
- grupo: invitar, aceptar, seguir con `IC`, dejar de seguir y salir;
- amistad: añadir por nombre, `FL` con el amigo conectado y borrar;
- privado de ida y vuelta (`T` y `F` en las conversaciones de cada uno);
- gremio: crear el de test, invitar, aceptar, `gIM` con dos miembros y deshacerlo (pregunta 6);
- restaura el mundo y compara por SQL amigos, enemigos, gremios y miembros: sin cambios.

**e2e del sprint 16.** El antiflood local de `^` (T4) frena ya el segundo mensaje antes de salir; el test
comprueba ese `tooFast` y manda la línea en crudo para seguir viendo el `Im0115` del servidor. 15 de 15.

## Comandos y salida

```
pnpm check                                          # 301 ficheros, 2237 tests, exit 0 (tras la revisión final)
pnpm exec vitest run packages/game-core/test/state/party.test.ts packages/game-core/test/chat/say.test.ts
                                                    # 27 passed tras la revisión final
pnpm test:e2e sprint23                              # 1 passed (tres pasadas de T11 y una en la serie completa)
pnpm test:e2e sprint16                              # 15 passed
pnpm exec playwright test --project=ui sprint23-{party,friends,guild,chat}   # 2, 2, 2 y 3 passed (por tarea)
node sprints/_decisiones.cjs . --check              # al día
```

- El criterio `pnpm test:e2e -- sprint23` no filtra (el `--` llega a vitest como separador) y lanza todos los
  e2e; el filtro bueno es `pnpm test:e2e sprint23` (backlog).
- **Serie e2e completa** (`pnpm test:e2e`, 16 ficheros): 11 pasan y 5 fallan (`sprint17-fight`,
  `sprint20-fight`, `sprint20-quest`, `sprint20-transfer`, `sprint22-exchange`), que pasan sueltos. Tras un
  `restoreWorld` sigue distinta la huella `objects` (filas nuevas de `world.entity.objects` creadas por el game);
  no es la parte social del sprint. `restoreWorld` dice ahora qué parte no cuadra. Queda en el backlog.
- Con varios agentes a la vez, algunas pasadas de `pnpm check` en los worktrees dieron timeouts de UI de 5 s
  ajenos, que pasan al repetirlos.

## Desviaciones

- Los reducers están en `reducers/{party,social,guild}.ts` y `chat/reducer.ts`, no en `state/*.ts`.
- El panel de chat está en `packages/ui/src/hud/Chat/`, no en `panels/chat/`.
- El parser de `cMK` es el del sprint 16; los objetos se trocean en `game-core`.
- `sanitizeServerHtml` devuelve los saltos como `\n` dentro del texto en vez de `{br:true}`.
- No hay `fixtures/scenarios/sprint23-social.jsonl` (ver «Revisión final»).

## Pendiente

- Que el usuario vea las cuatro capturas de grupo, amigos, gremio y chat.
- Capturas de Windows y macOS (regla 10).
- Serie e2e completa con la huella `objects` (backlog).
- `parseChatLinks` sin consumidor; nombres de jugador clicables en el chat (backlog).
- Mejoras opcionales de las revisiones: no pedir `PW` en combate, no contar como no leídos mis propios
  mensajes en las pestañas, ofrecer «Invitar al gremio» solo con `gIM` cargado, unificar `{br:true}` en
  `CONTRACTS.md`.
