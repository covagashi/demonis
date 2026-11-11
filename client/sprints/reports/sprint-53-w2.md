# Sprint 53, carril w2 (`s53_w2`): H80, H82, H84, E8, E9, E12, E13 y los diseños 4 y 6

Ejecutor: SONNET (Sonnet 5.5, `high`). Rama `worktree-agent-a565b404394e16718`. Fecha: 11-nov-2026.
Las citas de AS2 y del Java son las de `sprint-53-t1.md`.

## Qué se hizo

| Id | Cambio | Ficheros principales |
|---|---|---|
| H80 | «Dar bofetada» es la primera entrada del menú propio fuera de pelea y sin tumba; manda `¡Ay!` al canal `*` con los textos `HIT_HIMSELF` y `SLAP_SENTENCE` del lang | `packages/game-core/src/selectors/actorMenu.ts` |
| H82 | Duración `mm:ss` de cada pelea empezada (`serverNow - startedAt`), refrescada cada segundo; la ventana pide `BD` si no hay `BT` | `packages/ui/src/panels/fights/FightsWindow.tsx` |
| H84 | Intención `placeCollector` (`gH`, con derecho `POSPERCO` y cupo libre; `unavailable` sin `gITM`, `limit` con el cupo lleno) y botón «Poner un recaudador» con el coste en el globo, confirmación `DO_YOU_HIRE_TAXCOLLECTOR` y aviso `NOT_ENOUGTH_RICH_TO_HIRE_TAX` (kamas del inventario menores o iguales al coste) | `intents/guild.ts`, `intents/types.ts`, `intents/index.ts`, `GuildCollectorsPane.tsx`, `GuildPanel.tsx` |
| E8 | Los regalos salen del bloque tapado y pasan a un `Dialog` propio (icono con `ItemSlot`, nombre, cantidad, «Dar a ...»); botón «Regalos» en el pie para reabrirlo | `apps/web/src/renderer/screens/CharacterSelectScreen.tsx` y `.module.css` |
| E9 | `.popup` del menú contextual con `max-height: var(--available-height)` y `overflow-y: auto` (vale también para los submenús, que usan la misma clase) | `ContextMenu.module.css` |
| E12 | La ilustración de turno pasa de artwork a retrato y de retrato a iniciales (lista de fuentes fallidas) | `TurnIllustration.tsx` |
| E13 | La etapa `cinematics` vacía el texto inicial de los campos de edición (`ffdec -swf2xml`, `-xml2swf`) antes de sacar los fotogramas y guarda en `index.json` `subtitles: [{ n, from, to, center? }]` a partir de las llamadas `onSubtitle(<campo>, n)` y de la vida de cada campo en la línea de tiempo. `CinematicOverlay` pinta `SUB.<id>.<n>` del lang (familia `subtitles` añadida a `HUD_LANG_FAMILIES`) siguiendo el reloj del vídeo; el campo `_tfCenterTitle` (n 8) va a media altura y el `_tfSubtitle` al pie | `tools/pipeline/src/data/cinematics.ts`, `CinematicOverlay.tsx`, `CinematicHost.tsx` |
| Diseño 4 | La cinemática cubre el escenario entero (1280 x 800), también el banner y el HUD | `CinematicOverlay.module.css` |
| Diseño 6 | Olvidar un hechizo pide una segunda confirmación («¿Olvidar este hechizo?», con el nombre y el aviso de que vuelve al nivel 1) | `ForgetSpellDialog.tsx` |

Etapa `cinematics` regenerada sobre `assets-out/cinematics/` (compartida por el enlace): solo se sobrescribieron `3.mp4`, `4.mp4`,
`8.mp4` e `index.json`. Los fotogramas de la 3 y la 4 no cambian (no llaman a `onSubtitle`).
`index.json` de la 8: siete campos `_tfSubtitle` (n 1 a 7, el 7 hasta el fotograma 3249) y el `_tfCenterTitle` (n 8, fotogramas
2899 a 3246, a la vez que el 7). Se comprobó con ffmpeg que los fotogramas en los segundos 0 y 25 no llevan texto.

## Pruebas en rojo antes de arreglar

Cada test se escribió antes del arreglo y falló por la razón esperada:

```
H80  actorMenu.test.ts            1 failed | 11 passed   (falta la entrada slap)
H82  FightsWindow.test.tsx        1 failed | 1 passed    (no hay "Empezada · 02:05")
H84  sprint49.test.ts (game-core) 1 failed               ("sends gH with POSPERCO and a free slot...": expected [] to deeply equal ['gH'])
H84  Sprint49.test.tsx (ui)       2 nuevos fallan        (no existe el botón «Poner un recaudador»)
E9   ContextMenu.test.tsx         1 failed | 2 passed    (expected '...min-width...' to match /max-height:\s*var\(--available-height/)
E12  Sprint51.test.tsx            1 failed | 7 passed    (la segunda imagen rota deja el <img>)
E8   CharacterScreens.test.tsx    1 failed               (no existe el dialog "Regalos de la cuenta")
D6   ForgetSpellDialog.test.tsx   1 failed               (onForget se llama con una sola confirmación)
```

Desviación (E13): el test de la etapa (`tools/pipeline/test/unit/cinematics-subtitles.test.ts`) y el del componente se escribieron
después del código, no antes; el rojo equivalente es que el `index.json` anterior no traía `subtitles` y el vídeo llevaba el
texto francés horneado (capturas del T1). La prueba con datos reales va en `cinematics.rc.test.ts` (ocho subtítulos en orden, el 8
al centro, la 3 y la 4 sin subtítulos); su `beforeAll` rehace los tres vídeos (unos 10 minutos), así que no se ejecutó entera:
se ejecutó la misma etapa por CLI y se comprobó el `index.json` resultante (arriba).

## Comandos y salida

```
pnpm -r exec tsc --noEmit                       # sin errores
pnpm check                                       # exit 0: 492 ficheros, 4140 tests pasados (knip, i18n, tokens, depcruise incluidos)
DC_RC=<retroclient> pnpm pipeline cinematics     # cinematics: 3 vídeos, 0 errores
pnpm exec playwright test --project=ui e2e/visual/sprint53-w2.spec.ts      # 10 passed
pnpm exec playwright test --project=ui e2e/visual/sprint49-guild.spec.ts e2e/visual/sprint52-world.spec.ts \
  e2e/visual/sprint53-begin.spec.ts e2e/visual/hud.spec.ts e2e/visual/preGame.spec.ts   # 18 passed, 1 cambió a propósito (abajo)
```

Solo cambió una captura existente: `sprint52-cinematic-ui-linux.png` (cinemática del teleférico), porque ahora cubre todo el
escenario y oculta el HUD (diseño 4). Se revisó la nueva y se regeneró.
No se ejecutó la prueba real de H84 con `record-sprint49.ts`: no hay Docker en esta máquina; el Java ignora `gH` en silencio con menos
de diez miembros (`GameClient.java:7926-7960`), así que sigue siendo deuda para la T2 en el servidor.
No cambió el estado de la sesión: las instantáneas de `packages/game-core/test/scenarios` no se tocaron.

## Capturas propias (modo réplica, sin Docker, sufijo `-linux`; todas leídas una a una)

En `apps/web/e2e/visual/sprint53-w2.spec.ts-snapshots/`:

| Captura | Qué se ve |
|---|---|
| `sprint53-w2-forget-1-ui-linux.png` | Diálogo «Olvidar un hechizo» con Salto (nivel 3) elegido e Intimidación (nivel 2) |
| `sprint53-w2-forget-2-ui-linux.png` | Segunda confirmación «¿Olvidar este hechizo?» sobre la primera |
| `sprint53-w2-guild-create-ui-linux.png` | Ventana «Crear un gremio» (`gn`) |
| `sprint53-w2-guild-invite-ui-linux.png` | Invitación de gremio con «Ignorar a este jugador», «Rechazar» y «Aceptar» |
| `sprint53-w2-gifts-ui-linux.png` | Regalos de la cuenta (`Ag1`, E8): dos objetos con icono, nombre, cantidad y «Dar a Dcuno»; botón «Regalos» en el pie |
| `sprint53-w2-document-book-ui-linux.png` | Libro (`dCK102_0604261732`): «La elección de los dioses», página 1 de 14 |
| `sprint53-w2-document-sign-ui-linux.png` | Cartel (`dCK139_0612131303`): «Mercado cubierto» |
| `sprint53-w2-level-ui-linux.png` | Ventana de nivel («¡Nivel 10!» con «Cerrar» y «Genial») |
| `sprint53-w2-house-guild-ui-linux.png` | Derechos de casa de gremio (mapa 7622 de `fixtures/golden/guild/house.jsonl`, `hL+` y `hG`) |
| `sprint53-w2-own-menu-ui-linux.png` | Menú del personaje propio: «Dar bofetada» primero y la lista completa de gestos dentro de la ventana (E9, H80) |
| `sprint53-w2-options-combat-ui-linux.png` y `...-end-...` | Opciones, sección Combate, con las cuatro de «Confort de jeu» (fin de combate, compacto, subida de nivel, tecla de lanzarse un hechizo) |
| `sprint53-w2-cinematic-ui-linux.png` y `...-end-...` | Cinemática 8 sin HUD con el subtítulo 1 al pie; y con el 7 al pie y el 8 al centro |

Además `fixtures/visual/parity/live/options-comfort.png` (copia de la de Combate; `options-comfort` no tiene id propio en
`pairs.json`, así que no se regeneró ningún par y `pnpm parity-pairs` no se ejecutó, para no tocar los demás).

Notas de las capturas: el arnés oculta la ventana de nivel por defecto (`DC_UI_LEVEL_POPUP`); el spec la deja como en el juego
(si no, la opción de Combate salía activada y la ventana nunca aparecía). La cinemática se capturó fijando `currentTime` del
vídeo (el vídeo decodifica, pero la réplica no lo hace avanzar a tiempo real); en el segundo 150 el fotograma real es negro,
por eso el subtítulo se ve sobre el último fotograma pintado.

## Desviaciones y dudas

1. Los subtítulos de la 8 se pintan en blanco con sombra, tamaño 26 u, al pie y al centro según el campo; no se ha comparado con
   la captura del Flash (no hay Proton en esta sesión).
2. La cinemática del teleférico (3 y 4) ahora ocupa los 1280 x 800 y deja las franjas del propio vídeo arriba y abajo; en el Flash
   la película ocupa el área del mapa. Si el usuario prefiere pantalla completa solo para la 8, es un cambio de una línea.
3. H84: el aviso de kamas sigue al Flash (coste menor que las kamas para confirmar; con kamas iguales al coste avisa). El servidor
   decide el resto (diez miembros, mapa con sitio).
4. Los textos nuevos (regalos, recaudador, segunda confirmación de olvidar) están en `es.json` y `fr.json`.

## Líneas de backlog

- RESUELTO (11-nov-2026, sprint 53; `actorMenu.test.ts`, captura `sprint53-w2-own-menu`) H80 (P2)
- RESUELTO (11-nov-2026, sprint 53; `FightsWindow.test.tsx` con reloj falso) H82 (P2)
- RESUELTO (11-nov-2026, sprint 53; `sprint49.test.ts`, `Sprint49.test.tsx`; sin prueba real con el servidor, ver arriba) H84 (P1)
- RESUELTO (11-nov-2026, sprint 53; `CharacterScreens.test.tsx`, captura `sprint53-w2-gifts`) E8 (P1)
- RESUELTO (11-nov-2026, sprint 53; `ContextMenu.test.tsx`, captura `sprint53-w2-own-menu`) E9 (P1)
- RESUELTO (11-nov-2026, sprint 53; `Sprint51.test.tsx`) E12 (P2)
- RESUELTO (11-nov-2026, sprint 53; `cinematics-subtitles.test.ts`, `cinematics.rc.test.ts`, `Sprint52.test.tsx`, capturas `sprint53-w2-cinematic`) E13 (P2)
- RESUELTO (11-nov-2026, sprint 53; `Sprint52.test.tsx`, captura `sprint53-w2-cinematic`, `sprint52-cinematic`) Diseño 4: cinemática sin HUD
- RESUELTO (11-nov-2026, sprint 53; `ForgetSpellDialog.test.tsx`, capturas `sprint53-w2-forget-1` y `-2`) Diseño 6: segunda confirmación al olvidar un hechizo
- RESUELTO (11-nov-2026, sprint 53; capturas del carril w2) Capturas propias pendientes: olvidar hechizo, crear gremio, regalos, libro y cartel, «Ignorar a este jugador», derechos de casa de gremio, ventana de nivel y Combate de Opciones
