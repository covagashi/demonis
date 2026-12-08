# Informe del sprint 63: fallos de la primera prueba del usuario

**Estado:** HECHO (24-nov-2026). Resolución de los dieciséis puntos detectados por el usuario en su primera partida completa en el navegador el 21-nov-2026: quince de interfaz en el cliente web (pantallas previas, HUD, hechizos, mapa del mundo y logros) y uno en el servidor (mensajes automáticos periódicos). Capturas regeneradas y revisadas visualmente (aprobadas por delegación del usuario).

## Resumen por tarea

### Pantallas previas al juego

- **T1. Pantalla de servidores** (`apps/web/src/renderer/screens/ServerSelectScreen.tsx`, commit `bd41426f`):
  - **Causa:** la cuadrícula fija desbordaba al estrechar la ventana; la tarjeta «Tus personajes aquí» pintaba círculos vacíos (`AxK` solo trae el recuento, no las caras) y el primer clic reconstruía la tarjeta perdiendo el `onDoubleClick`.
  - **Arreglo:** ajuste fluido dentro de `PreGameFrame` desde `1024x640` hasta `1920x1080` sin barra horizontal, retirada de los círculos vacíos y de la pista `servers.hint`, y entrada directa en el segundo clic sobre la tarjeta. Spec `sprint63-servers.spec.ts` con capturas a `1024x640` y `1920x1080`.
- **T2. Creación de personaje** (`CharacterCreateScreen.tsx`, `ClassSpells.tsx`, commits `7f512c23` y `800f86b6`):
  - **Causa:** `ClassSpellSheet` se montaba dentro de la tarjeta empujando el contenido; `.preview` ocupaba demasiado alto; la lista separaba «Dofus» y «Demonis» con etiqueta de origen; y `classSpellIds` solo leía `lang.classes.G[id].s`, ausente en las clases modernas (21 a 27).
  - **Arreglo:** ficha del hechizo como `Tooltip` flotante sobre cada icono sin desplazar la tarjeta; vista previa reducida (`380` de alto con `70` de margen lateral) mostrando el personaje entero; lista única de las 19 clases sin cabeceras ni etiquetas de origen; y lectura prioritaria de `modernClassSpells` desde `demonis/modern/spells.json` (enseña los 22 hechizos del catálogo moderno con sus iconos).
  - **Test en rojo previo:** `ClassSpells.test.tsx` daba 2 fallos (`expected [] to have a length of 22` y ausencia de aviso flotante); tras el arreglo, 4 de 4 en verde. Capturas `sprint53-create-spells` y `sprint63-create-modern-spells`.

### HUD, hechizos y mapa del mundo

- **T3. Retrato del HUD sin cara** (`faceUrl.ts`, `useFaceUrl.ts`, `Portrait.tsx`, commit `9a718bdf`):
  - **Causa:** `ActiveHud` pedía siempre `artworks/faces/<gfx>.webp`, que no existe para los `gfx` modernos (`31405` y siguientes) y devolvía 404.
  - **Arreglo:** cadena de candidatos en `faceCandidates` con prueba de carga en `useFaceUrl`: las clases modernas usan `demonis/images/personnage/portraits/portrait-<clase>.webp` recortado por la cabeza (`data-art="portrait"`) y caen a la cara clásica si falla; las clásicas caen de `gfx` a la cara de la clase. Spec en vivo `sprint63-portrait.spec.ts` y captura `s63-portrait-modern`.
- **T4. Atajos de teclado del HUD** (`keyHints.ts`, `QuickBar.tsx`, `SideMenu.tsx`, `MapTitle.tsx`, `OptionsWindow.tsx`, commit `1d72f34a`):
  - **Arreglo:** las insignias de tecla de la columna derecha, del título del mapa y de las diez primeras casillas de la barra se ocultan por defecto y solo aparecen mientras se mantiene `Alt` o si el jugador activa el ajuste `display.keyLabels` en Opciones (nunca en dispositivos táctiles). El aviso flotante de cada botón sigue mostrando siempre su tecla. Se regeneraron las capturas del HUD afectadas.
- **T5. La barra inferior bloqueaba el mapa** (`QuickBar.tsx`, `QuickBar.module.css`, commit `3fa63130`):
  - **Causa:** el contenedor `.bar` de `QuickBar` recibía `pointer-events: auto` de `FloatingHud` en toda su superficie, tapando las celdas de la última fila del mapa y el sol de cambio de mapa inferior.
  - **Arreglo:** primera opción del sprint (`data-passthrough` en PC): `.bar`, `.slots`, `.spacer`, `.hidden`, `.controlled` y `.slot[data-empty]` pasan a `pointer-events: none`, mientras que las casillas ocupadas, el arma, las pestañas y el selector de página conservan `pointer-events: auto`. Al iniciar un arrastre (`dragstart`, `data-dragging`), las casillas vacías vuelven a recibir eventos para poder soltar hechizos u objetos.
  - **Test en rojo previo:** `sprint63-bar-clicks.spec.ts` falló en los dos casos antes del CSS (`expect(walked).toBe(true) -> false` y `0` envíos `YED` sobre la celda `456`); con el arreglo pasan ambos (`GA001` y `YED`).
- **T6. Subir el nivel de los hechizos** (`SpellsPanel.tsx`, commit `275bf206`):
  - **Arreglo:** la ficha del hechizo muestra de forma explícita «Puntos de hechizo: N · Subir a nivel L cuesta C» (`data-testid="upgrade-info"`) junto al botón «Subir a nivel N» (que explica el motivo en su `title` cuando está deshabilitado), y en las clases de subida automática muestra la nota aclaratoria (`data-testid="upgrade-auto"`). Spec `sprint63-spells.spec.ts` y captura `s63-spells-upgrade`.
- **T7. Mapa del mundo con las imágenes reales como el Flash** (`worldmap-tiles.ts`, `WorldMapWindow.tsx`, `draw.ts`, commits `16e20d05` y `3ea8fa90`):
  - **Causa:** el cliente pintaba una cuadrícula esquemática por colores de zona en lugar de los bitmaps de `clips/maps/0.swf` que dibuja `MapExplorer.showMapSuperArea` en el Flash.
  - **Arreglo:** etapa nueva `worldmap-tiles` del pipeline (135 piezas WebP de `600x345` con `15x15` mapas de `40x23` px a zoom 100 %, vista general `overview.webp` a un cuarto e índice, publicada también en `assets-web`). `WorldMapWindow` abre al 50 % con zoom de 10 a 100 %, usa `overview.webp` a zoom 25 % o menor y carga bajo demanda las piezas visibles con tope de 40 en memoria, pintando el aviso «x, y» o «x, y (lugar)» sobre la casilla como `MapNavigator.refreshMapTooltip`.
  - **Test en rojo previo:** `worldMapTiles.test.ts` dio 5 fallos de 8 antes de implementar la geometría y 8 de 8 en verde después. Spec `sprint63-worldmap-preview.spec.ts`.

### Logros y servidor

- **T8. Ventana de logros con estilo W12 y traducción completa al español** (`achievements-i18n.ts`, `demonis-achievements.es.json`, `achievementTexts.ts`, `AchievementsWindow.tsx`, `AchievementsHost.tsx`, `ActiveHud.tsx`, commits `e8e87f17`, `a7f15c5c` y `fd845136`):
  - **Estilo:** `AchievementsWindow` y `AchievementDialogs` pasan al sistema visual W12 (filas de pergamino, borde naranja en la selección, versalitas, barras de progreso finas y chips de estado).
  - **Traducción:** etapa `demonis-achievements-texts` con la tabla `demonis-achievements.es.json`, que traduce los 327 logros del catálogo de la `1.14.8` (`1.276` textos, `10` categorías, `0` errores) y genera `demonis/achievements/texts.es.json`. Además, `createAchievementChatLocalizer` traduce en el cliente el aviso del servidor `Logro desbloqueado : <nombre>` del chat y `translateAchievementQuery` convierte las búsquedas en español de la ventana al término francés que busca el servidor sin alterar el texto visible en el buscador.
- **T9. «Recuperar todo» en recompensas de logros** (`intents/achievements.ts`, `AchievementsWindow.tsx`, commit `bb81651b`):
  - **Causa:** el servidor reclamaba bien (`.succes lot ...`), pero tras el lote el cliente no reencolaba la vista actual (`ZHA|L2`), y al reclamar una fila suelta desde el cofre (`.succes recuperer`) tampoco volvía a pedir `.succes recompenses` (`ZHA|R`).
  - **Arreglo:** `achievementClaimAllIntent` vuelve a pedir la lista actual tras el lote y `onClaim` del cofre pide detrás `.succes recompenses`.
  - **Test en rojo previo:** `sprint63-claim-all.spec.ts`, `sprint63-claim-all.e2e.ts` y el test unitario `claim all requeues current list` fallaron en rojo antes del cambio y quedaron en verde tras él.
- **T10. Mensajes automáticos en español** (`server/game/src/game/scheduler/entity/WorldPub.kt`, `server/docker/db-init/20-migrations.sql`, commit `d4a5f900`):
  - **Arreglo:** prefijo cambiado a `(Mensaje automático)` en `WorldPub.kt` y migración SQL idempotente que sustituye los tres anuncios en francés de Demonis en `demonis_login.pubs` por tres anuncios en español propios de Pippop (recordatorio de `.fightdeblo` y dos enlaces al Discord oficial `https://discord.gg/3XDhuAxR9V`). Comprobado con `./gradlew build detekt` y reconstruyendo `demonis-game` contra la base del Docker.

## Comprobaciones

```text
server: ./gradlew build detekt                      BUILD SUCCESSFUL
pipeline: demonis-achievements-texts                1276 textos, 10 categorías, 0 errores
pipeline: publish + asset-indexes + web-publish     41087 rutas, 39760 objetos (138 nuevos en assets-web)
vitest pipeline-rc (french-guard + achievements)    en verde
pnpm test:e2e sprint63-claim-all                    1 passed (3,0 s): cofre y relista vacíos tras el lote
pnpm test:e2e sprint27-achievements                 1 passed (61,1 s; en una pasada previa junto a otro test dio 549 ms frente a 550 ms)
pnpm check                                          522 de 522 ficheros, 4438 de 4438 tests en verde
pnpm --filter @dc/ui test:visual                    121 de 121 historias de Ladle en verde (17,8 s)
playwright specs del sprint 63 + solapados          22 en modo réplica + 4 en vivo contra el Docker en verde
```

## Capturas nuevas y regeneradas (aprobadas por delegación del usuario)

- `sprint63-servers-1024x640-ui-linux.png` y `sprint63-servers-1920x1080-ui-linux.png` (T1).
- `sprint53-create-spells-ui-linux.png` y `sprint63-create-modern-spells-ui-linux.png` (T2).
- `s63-portrait-modern-ui-linux.png` (T3).
- 147 capturas del HUD sin etiquetas de tecla fijas (T4).
- `s63-spells-upgrade-ui-linux.png` (T6).
- `sprint63-worldmap-preview-ui-linux.png`, `sprint24-worldmap-ui-linux.png` y `sprint52-places-ui-linux.png` (T7 + T4).
- `sprint27-achievements-{synthesis,category,rewards,pinned}-ui-linux.png` y `sprint63-achievements-detail-ui-linux.png` (T8 + T4).

## Decisiones aplicadas por heurística

Anotadas en `docs/decisions.md` (filas del sprint 63):
- **T2:** enseñar los 22 hechizos reales del catálogo de las clases modernas (el enunciado estimaba 21).
- **T4 y T5:** atajos visibles con `Alt` o con `display.keyLabels`; primera opción de la T5 (`pointer-events: none` en el fondo y casillas vacías de la barra en PC, reactivadas durante `dragstart`).
- **T7:** fidelidad al Flash dibujando las piezas reales de `clips/maps/0.swf` con `overview.webp` a zoom bajo y aviso `x, y` sobre la casilla.
- **T8:** nombres de los rangos de nivel con categorías deportivas («Polluelo», «Benjamín», «Alevín», «Cadete»…) y localización en el cliente tanto del aviso de logro desbloqueado en el chat como de las consultas de búsqueda en español.
- **T10:** mantener tres avisos útiles en español con el Discord de Pippop en lugar de dejar vacía `demonis_login.pubs`.

## Pendiente fuera de este sprint

- Pasada manual en Safari de macOS (sprint 54) y en iPhone y Android reales (sprint 55).
- Contratación de la VPS y prueba real de Ko-fi en enero de 2027 (sprints 43 y 42).
