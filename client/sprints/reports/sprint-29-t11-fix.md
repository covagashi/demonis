# Sprint 29, T11-fix: mapas de Frigost 20605 y 20620

Ejecutor: OPUS (`s29_t11-fix`). Estado: BLOQUEADO (la regla está encontrada con certeza, pero no es una elección de fichero: el arreglo necesita una etapa nueva del pipeline y soporte en el renderer; ver «Propuesta»).

## Resumen

La hipótesis de T11 (el Flash carga la variante «Frigost - Carte <id>») es falsa. El Flash carga exactamente el mapa que pide el `GDM` del servidor, `20605_121026m85.swf`, con el mismo `mapData` de la BD y del fixture. Lo que cambia es con qué dibuja sus celdas: 20605 y 20620 son mapas «modernos» de la 1.8.102 y el loader de Demonis sustituye la biblioteca global de tiles por un banco propio del mapa. Nuestro renderer interpreta los números de suelo y objeto de esos mapas como tiles de la biblioteca global y por eso salen suelos y objetos de selva.

No se ha cambiado código ni capturas: cambiar el fichero del mapa a «Frigost - Carte» sería inventar (el Flash nunca lo pide y su geometría de 479 celdas no coincide con la del servidor, 595).

## La regla, con citas

Desensamblado de `Demonis/03-retro/resources/app/retroclient/loader.swf` con `tools/pipeline/src/avm1/disasm.ts` sobre `allActions(parseSwf(...))` (script temporal, borrado; salida en `/tmp/s29_t11f-work/loader.asm`, 4.297 bloques).

1. **Nombre del fichero del mapa**: `dofus.managers.MapsServersManager.prototype.loadMap(sID, sDate, sKey)` (offset `0x077d` de su bloque) llama a `loadData(sID + "_" + sDate + (this._aKeys[sID] == undefined ? "" : "X") + ".swf")`; `_aKeys[sID]` solo existe si `sKey.length > 0`. Demonis envuelve `loadMap` con `DemonisMapPrefetch1863` (bloque con `maps.load = maps.loadMap`, offset `0x2211`), que solo precarga y no cambia el nombre. En todo el loader no aparece la cadena «Frigost - Carte». El servidor manda `GDM|20605|121026m85|` con clave vacía (`server/game/src/common/SocketManager.kt:370-373`, `PlayerPackets.kt:73`; BD: `maps.date = '121026m85'`, `length(key) = 0`), así que el Flash carga `20605_121026m85.swf`. Lo confirma el registro de Demonis: «Pilote20600: Ajout du nom sans X demandé par le chargement client à clé vide» (`Demonis/CHANGEMENTS-DEPUIS-LE-PACK-2026-10-06.md:277`).
2. **Dibujo de los mapas modernos**: Demonis sustituye `ank.battlefield.MapHandler.prototype.build` (bloque de `_global.DemonisModernTerrain`, offset `0x31ad33`):
   - `DemonisModernTerrain.admit(map)` (offset `0x31a8ff`) admite el mapa si hay entrada en `DemonisModernTerrain.maps[id]`, `width == 15`, `height == 21`, `data.length == 595` y, en cada celda, `layerGroundNum == graphics[i][0]`, `layerObject1Num == 0` y `layerObject2Num == graphics[i][1]`.
   - Si lo admite, antes de llamar al `build` original fija `Constants.STREAMING_GROUNDS_DIR = root + map.id + "/g/"` y `STREAMING_OBJECTS_DIR = root + map.id + "/o/"` (offsets `0x0380` a `0x03d4` del `build`), con `root = "clips/gfx/modern-native/"`; después añade los soles `demonisModernSun` en `Object2` y carga `root + map.id + "/foreground.swf"` (offset `0x0846`). `modern-resource-store.cjs` (Electron) sirve esas rutas desde los bancos `clips/gfx/modern-packs/<id>.dmp` (formato `DMR1`, entradas `g/<n>.swf`, `o/<n>.swf`, `ground.swf`, `objects.swf`, `foreground.swf`).
   - Es la misma condición que ya usa `game-core` para la altura y la caminabilidad (`rules/modernTerrain.ts`, sprint 17 T3b, desde `ModernTerrainCells.admits`): 1.685 mapas, revisiones `121026m85` y `131026m87`.

Prueba de que los números del `mapData` son índices del banco del mapa (script temporal sobre `fixtures/maps/<id>.json` y la cabecera del `.dmp`):

```
20605: cells=595 ground=211 (sin g/ en banco: 0) obj1=0 obj2=59 (sin o/ en banco: 0) | banco g=211 o=60
20620: cells=595 ground=209 (sin g/ en banco: 0) obj1=0 obj2=71 (sin o/ en banco: 0) | banco g=209 o=71
```

Cada número de suelo distinto tiene exactamente su `g/<n>.swf` en el banco y ninguna celda usa la capa 1. La captura `Demonis/docs/screenshots/frigost.png` (coordenadas -78,-41, que en la BD son 20605, `mappos = -78,-41,800`) muestra el arte de Frigost de Dofus 2 de esos bancos.

## Qué son las variantes de `assets-out/maps/`

Censo sobre `assets-out/maps/index.json` y los JSON:

| Dato | Valor |
|---|---|
| Mapas con JSON | 12.140 |
| Mapas con más de una fecha | 1.390 |
| Ficheros `X` | 13.298 |
| `X` con gemelo sin `X` | 2.583, todos con el mismo `mapData` |
| Mapas con variante «Frigost - Carte <id>» | 141 |

- `X`: el nombre que pide el Flash cuando el `GDM` trae clave. En los 2.583 pares, mismo `mapData`: la elección por clave no cambia el dibujo, así que no hay nada que corregir ahí.
- «Frigost - Carte <id>»: la versión histórica de 479 celdas (15x17, `backgroundNum` igual al id, fondos de `clips/gfx/frigost_backgrounds`) que Demonis conserva para volver atrás («Le PNG de fond historique, conservé pour retour», `CHANGEMENTS-DEPUIS-LE-PACK-2026-10-06.md`, 1.8.123). Con el servidor actual nunca se pide.
- Fixtures: `fixtures/maps/20605.json` y `20620.json` tienen el mismo `mapData` que `20605_121026m85.json` y `20620_121026m85.json` (comprobado: `true` en los dos). Son correctos y no se reexportan.

## Por qué no se ha corregido aquí

El arreglo fiel requiere:

1. Una etapa del pipeline que lea los 1.685 bancos `DMR1` (6,8 GB; 20605 trae 272 SWF) y rasterice sus tiles por mapa (`g/`, `o/`, `foreground.swf`), con su manifiesto.
2. Que el renderer del mundo (`packages/world`) use una biblioteca de tiles por mapa cuando `admit` es cierto, más la capa de primer plano y los soles.
3. Posiblemente `clips/gfx/modern-context/` (decorado estático de los mapas vecinos en los márgenes, 1.8.129), ya anotado en `docs/backlog.md`.

Es trabajo de sprint, toca `packages/world` (donde trabaja T8) y no cabe en esta tarea. No hay test en rojo porque no hay implementación que lo ponga en verde; las capturas de regresión de 20605 y 20620 siguen fijando el dibujo actual (incorrecto) como detección de cambios, como dejó T11.

## Propuesta

Tarea nueva (OPUS para el contrato del renderer, SONNET para la etapa del pipeline): «decorados de los mapas modernos», con la regla de arriba, `admit` compartido con `rules/modernTerrain.ts` y verificación contra `frigost.png`. Anotada en `docs/backlog.md` (sección «Pipeline y pack 1.8.102»). Al terminarla hay que borrar y regenerar `frigost-20605` y `frigost-20620` en `apps/desktop/e2e/visual/sprint29-frigost.spec.ts-snapshots/` y medir el SSIM informativo del 20605.

## Comandos

```
pnpm exec tsx s29_t11f-dump.ts .../retroclient/loader.swf /tmp/s29_t11f-work/loader.asm   # 4297 bloques
grep -n "'loadMap'\|_demonisModernTerrain\|modern-native" /tmp/s29_t11f-work/loader.asm
docker exec demonis-mariadb mariadb ... -e "select id,date,length(`key`),width,heigth,mappos from maps where id in (20605,20620)"
pnpm exec tsx s29_t11f-check.ts fixtures/maps/20605.json .../modern-packs/20605.dmp
```

Sin cambios de código: no se han ejecutado las specs de Playwright ni regenerado capturas. SSIM informativo del 20605: sin cambios (0,1631, el de T11).

## Ficheros

- `client/sprints/reports/sprint-29-t11-fix.md` (este informe).
- `client/docs/backlog.md`: línea nueva del pendiente.
