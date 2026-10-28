# Sprint 32, T3: revisión de paridad por pantalla y decisión de huecos

Fecha: 28-oct-2026. Ejecutor: `s32_t3` (Opus). Estado: HECHO la revisión; escala por el paso 4 (11 P0, uno más del
límite de 10), así que el sprint queda `PARCIAL` por esta tarea hasta que T4 cierre los P0 (plan en
`docs/parity/review.md`, «Plan de T4»).

## Qué se hizo

- `docs/parity/panels-map.json` completo (paso 1): las 185 clases revisadas, ninguna con la nota automática de T2. Resultado
  84 `hecho`, 19 `parcial`, 38 `falta`, 44 `noAplica`, cada una con pantalla nuestra, sprint y motivo. Base de la decisión:
  quién carga cada clase en el AS2 del loader (`loadUIComponent`), qué paquetes manda (`send(`) y si el Java llega a mandar
  el paquete que la abre. `docs/parity/panels.md` regenerado con `pnpm pipeline panels-map` (la etapa conserva las filas
  editadas).
- `docs/parity/review.md` (paso 2 y 3): criterios, tabla por pantalla con la lista de comprobación (estados, teclado,
  tooltips, español y cambio de héroe), 53 huecos numerados (11 P0, 15 P1, 27 P2), gravedad o exclusión de cada fila
  `falta` y `desconocido` de `protocol.md`, lista de capturas del Flash para el usuario y «Plan de T4».
- `docs/parity/exclusions.json`: 64 exclusiones nuevas con motivo y `signedBy: null` (conquista y prismas, panel `w*`
  heredado, `X*`, y once sueltas que el loader no manda o el Java no envía). Respuesta a la pregunta 3 del sprint.
- `tools/bot/scripts/parity/catalog.ts`: filas `YRC`, `dCK` y `TC` en `EXTRA_ROWS` (S→C que el Java manda en juego normal y
  P y D no listan). Con ello `protocol.md` ya no tiene «Líneas unknown sin fila». `server-packets.json` y `protocol.md`
  regenerados con `pnpm parity`.
- `fixtures/visual/parity/`: `pairs.json` con las 41 pantallas revisadas (captura propia aprobada en modo réplica,
  referencia del Flash o ruta donde se espera) y 8 pares Flash/propia en JPEG a 720 px de alto (`hdv`, `fm`,
  `encyclopedia`, `achievements`, `dual-class`, `heroes`, `create-character`, `frigost`), de 200 a 340 KB cada uno.
- `docs/visual-capture.md` §7: guion para que el usuario capture las 33 pantallas que no tienen referencia del Flash.
- Pregunta 5 nueva en el sprint (impacto Bajo) y dos decisiones provisionales en `docs/decisions.md`.

## Comandos ejecutados

```
pnpm parity                    (antes)  parity: 425 filas; 244 ok, 34 sinGolden, 131 falta, 6 excluido, 10 desconocido
                                        error: 1 prefijos unknown sin fila en el catálogo
pnpm parity                    (después) parity: 428 filas; 244 ok, 34 sinGolden, 68 falta, 71 excluido, 11 desconocido
                                        error: 79 filas falta o desconocido sin excluir   (código 1, esperado: los arregla o
                                        difiere T4/T7)
DC_RC=<03-retro>/resources/app/retroclient DC_CACHE=<client principal>/.pipeline-cache pnpm pipeline panels-map
                                        panels-map: 185 filas (hecho 84, parcial 19, falta 38, noAplica 44)
magick <Flash> -resize x720; magick <propia> -resize x720; +append -quality 82   (8 pares)
git merge main                          avance rápido hasta fd36a81b (T8a), sin conflictos
pnpm check                              verde: 448 ficheros, 3632 tests
```

Checks nombrados: `review.md` sin pantallas sin revisar (las 185 clases con estado y motivo, más las 5 ventanas de
Demonis sin clase AS2); cada P0 con subtarea en T4 (T4.1 y T4.2); capturas emparejadas en `fixtures/visual/parity/`
(8 pares con referencia y manifiesto con las 41).

## Desviaciones y decisiones

- **Gravedad de los `unknown`**: los 11 S→C que acaban en `unknown` cuentan como P0 aunque no impidan jugar, porque seis
  llegan en cada conexión o cambio de mapa y bloquean «0 unknown» de la prueba de resistencia de T6 y `pnpm parity`. Su
  parte visible va como P1 o P2. Anotado en `docs/decisions.md`.
- **Escalada del paso 4** aplicada como pide el orquestador: clasificado todo, P0 ordenados y repartidos en T4.1 (seis
  paquetes de entrada al juego y al mapa) y T4.2 (cinco del mundo), cada una para un agente SONNET y menos de un día.
- **Las faltas P1 y P2 no se excluyen**: siguen `falta` y `pnpm parity` seguirá en 1 tras T4 hasta que el usuario decida
  en T7 (pregunta 5). Opción conservadora: no esconder huecos reales tras exclusiones sin firma.
- **`hecho` sin referencia del Flash**: en esta máquina no hay cliente Flash; las pantallas con función completa y captura
  propia aprobada son `hecho` y la comparación visual queda en la lista para el usuario, como en los sprints anteriores.
- **Capturas propias**: se reutilizan las aprobadas en cada sprint (modo réplica), sin regenerarlas; tres pantallas
  (apodo, cola y carga) no tienen y quedan como hueco P2 (H52).
- **Pares en JPEG** y no PNG, para no meter 15 MB de capturas a tamaño completo en el repo; las originales siguen en
  `Demonis/docs/screenshots/` y en los `*-snapshots`.
- No arreglé ningún hueco (es T4). No hay `TODO` nuevos.

## Dudas

- `GameOver` se marca `noAplica` porque solo sale con `HEROIC`; si el servidor de Pippop corre en modo heroico, pasa a
  `falta` P0 (muerte definitiva sin pantalla).
- Los huecos H17 (minijuego del PNJ de pago) y H04 (Dopeul) dejan al personaje en un estado de intercambio hasta
  reconectar; los dejo en P1 porque reconectar lo arregla, pero el usuario puede subirlos.

## Para las tareas siguientes

- T4: «Plan de T4» de `docs/parity/review.md` (ficheros, test que fallará y check de T4.1 y T4.2); después, copiar los P1 y
  P2 de la tabla «Huecos» a `docs/backlog.md` con su número y gravedad.
- T6: con T4 hecho, la prueba de resistencia no debería ver `unknown` de entrada al juego ni de mapa; si ve otros, basta
  con meter su `.jsonl` en `fixtures/scenarios/` y `pnpm parity` los cuenta.
- T7: `exclusions.json` (71 filas, todas `signedBy: null`), pregunta 5 y la lista de capturas del Flash
  (`fixtures/visual/parity/pairs.json`, campo `flashPending`).
- Interfaces que dejo: `fixtures/visual/parity/pairs.json` (`{ schema: 1, note, screens: [{ id, flashClasses, ours[],
  flash, flashPending, pair }] }`) y los números de hueco `H01` a `H53` de `review.md`.
