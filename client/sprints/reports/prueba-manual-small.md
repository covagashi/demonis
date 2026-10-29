# Prueba manual: arreglos pequeños (29-oct-2026)

Ejecutor: `pm_small` (Opus 5.5 por encargo del orquestador). Rama `pm-small`, desde `main` (`fe522515`). Hallazgos de `hallazgos-pm.md`: 2, 4, 6, 7, 8, 10 y 12. Fuera de encargo: 1, 3, 5, 9, 13 y 14. El servidor no se ha tocado.

## Qué se hizo y causa raíz

| Hallazgo | Causa raíz | Arreglo |
|---|---|---|
| 2 título con «//» | `mapZoneTitle` no aplicaba `MapsServersManager.as:55` (`_loc6_.indexOf("//") != -1`, sin subzona) y el mapa del mundo no aplicaba `MapExplorer.as:699-704` (`_loc5_.substr(0,2) != "//"`) | `mapZoneTitle` omite la subzona que contiene «//». Nuevo `explorerSubareaName` (solo prefijo «//»); `WorldMapWindow.tsx` enseña solo el área si la subzona está oculta |
| 6 líneas «sale del estado» | E5 miraba `state.actors` al pintar. El `GA;950` llega antes del `GM` (`pvm.jsonl:10-13`) y el Flash busca el sprite en ese momento (`GameActionsEx.as:389-400`); al pintar, el luchador ya tiene nombre | `applyFightAction` (`fight/actions.ts`) no guarda el evento de `GA;950` si el actor no existe cuando llega. Misma regla para todos los estados, no por nombre. El `eventSeq` baja en 4 en los snapshots de `fight-duel` y `fight-pvm` (solo cambia ese número) |
| 7 «estado estado 3360» | `stateName` devolvía «estado <id>» y el texto ya llevaba «estado». El Flash usa `ST[id].n` (`DofusTranslator.as:29937`) sin respaldo | `stateName` devuelve `""` sin nombre y `fightLog` calla la línea (los estados modernos de `ModernStateProtocol.java:29` no están en `states.json`). Decisión de impacto bajo |
| 8 línea de turnos | `portraitUrl` usaba `artworks/mini/<gfx>` para jugadores y `artworks/big/<gfx>` para el resto; no existe `mini` de las clases modernas (gfx 31405...) ni siempre `big` | `TimelineRow.portraitPath` (game-core): clase clásica `artworks/mini/<gfx>`, clase moderna `demonis/images/personnage/portraits/portrait-<clase>.webp`, monstruo `demonis/bestiary/portraits/<gfx>.webp` (1430 de 1440 monstruos), resto `artworks/big`. Sin fichero, la UI sigue cayendo a las iniciales |
| 10 alcance con `line:true` | La fila del catálogo moderno que sale del loader trae siempre `false` en línea (`row[7]`), casilla libre (`row[9]`) y PO modificable (`row[10]`) para los 424 rangos (83 de ellos son de línea en el servidor) y no tiene diagonal. El servidor usa `ModernPortalCastData.Rank` (`SpellGrade.java:81-85`, `Fight.java:3515-3528`, `ModernCastPolicy.java:26-62`). Además la vista previa ignoraba la línea con PO 63 | Tabla `spells/modernCastRules.ts` (212 rangos con alguna regla, copiada de `ModernPortalCastData.java:9-435`); `spellGrade` la aplica y añade `diagonal`; `castDistance` (`rules/spellCast.ts`) decide dirección y distancia (diagonal en coordenadas) y lo usan `checkSpellCast` y `selectSpellPreview` |
| 12 botín con «?» | `FightResultHost` no pasaba `itemIcon` a las ventanas | `FightPanels` y `FightResultHost` reciben `assetsBaseUrl` y usan `useItemIconResolver`, el mismo resolutor del inventario |
| 4 resaltado del inventario | No es un fallo. Con `Dcdos` en vivo, tras equipar con doble clic solo queda `aria-pressed` en el sombrero (ya en el muñeco, con el borde de selección) y la casilla del grid resaltada es `:hover` bajo el puntero quieto («Capa del Aventurero») | Sin cambio. La selección ya sigue al objeto (se guarda por guid) |

## Tests en rojo antes de implementar

```
hud.test.ts   AssertionError: expected 'Incarnam (//Salida del templo)' to be 'Incarnam'
hud.test.ts   TypeError: (0 , explorerSubareaName) is not a function            (2 failed | 28 passed)
reducer.test.ts  fight: a GA;950 before the GM of its fighter leaves no chat event
                 AssertionError: expected [ { seq: 1, at: 5000, …(2) } ] to deeply equal []
fightView.test.ts fightLog says nothing for a state without a name in the lang
                 AssertionError: expected [ Array(1) ] to deeply equal []
fightView.test.ts selectSpellPreview: a modern spell with line:true only offers cells in line
                 AssertionError: expected false to be true
fightView.test.ts selectSpellPreview: a diagonal-only modern spell offers the diagonals
                 AssertionError: expected 4 to be 1
panels.test.tsx  FightResultHost: the loot shows the item icon, not the placeholder
                 → expected [ Array(1) ] to include 'data:image/png;base64,ICONO7'
fightView.test.ts selectTimeline (con portraitPath anulado a null, en rojo comprobado después)
                 → expected null to be 'demonis/images/personnage/portraits/p…' ; expected [ null, null, null ] to deeply equal [ …(3) ]
```

El de la línea de turnos se escribió junto con el código y se vio en rojo después, anulando `portraitPath`; el resto, antes.

## Comandos

- `pnpm check` desde `client` (tras `git merge main`, que ya estaba al día): en verde, 460 ficheros y 3731 tests; biome, tokens, i18n, tsc, dependency-cruiser y knip sin errores.
- `xvfb-run -a pnpm exec playwright test --project=ui e2e/visual/fightHud.spec.ts e2e/visual/fight.spec.ts e2e/visual/sprint24-worldmap.spec.ts` (desde `apps/desktop`): 10 pasan, sin regenerar capturas.
- Prueba en vivo (build con `electron-vite build`, Xvfb :89, CDP 9334, `--dc-user-data` propio porque el bloqueo de instancia única cerraba la app): login `dctest2`, entrada con `Dcdos` y comprobación del hallazgo 4 por DOM (`aria-pressed` y `:hover`). Electron y Xvfb cerrados por PID; el sombrero quedó otra vez sin equipar.

## Desviaciones y dudas

- No hay Forjalanza en `dctest2` (la usa el otro agente con `dctest1`) ni forma de llegar a un monstruo con `Dcdos` sin ser MJ, así que 6, 7, 8, 10 y 12 no se han visto en una pelea real: están cubiertos por tests y, el 8, por la existencia de los ficheros de retrato en `assets-out`. Conviene que el orquestador los confirme con la Forjalanza.
- El hallazgo 10 usa una tabla copiada del Java en vez de arreglar el pipeline, porque `assets-out` es de solo lectura aquí. Lo correcto a largo plazo es que la etapa `demonis-modern-spells` lea `ModernPortalCastData.java` y escriba esos campos en la fila; mientras tanto, si el servidor cambia un rango, hay que regenerar la tabla. Se ha deferido también `taken` (el hechizo necesita un luchador en la casilla), que no se comprueba.
- La lista de estados de la ficha del luchador (`fighterData.ts`) sigue escribiendo «estado <id>» para un estado sin nombre; no estaba en el encargo.
- El cliente no distingue en la línea de turnos las invocaciones (`double`): usan su `classId` como un jugador.
