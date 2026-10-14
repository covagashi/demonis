# Sprint 10: verificación del pipeline (oráculo FFDec, sanidad, reproducibilidad y presupuesto)

| Campo | Valor |
|---|---|
| Ejecutor principal | DEVIN (herramientas de comparación y medición con umbrales fijos) |
| Revisión | OPUS revisa los casos que superan el umbral (T5) |
| Depende de | Sprints 05 a 09 con informe `HECHO` (el 09 al menos en su parte no bloqueada) |
| Carril | B (cierra el carril) |
| Acerca al modo Héroes | Indirecto: garantiza que lo que ven los héroes es fiel y cabe en disco |

## Objetivo

Al terminar, `pnpm pipeline verify` ejecuta la batería de A §9 sobre `assets-out/` y escribe
`BUILD/verify-report.json`, con un resumen legible en `BUILD/verify-report.md`:
- comparación con el oráculo FFDec (SSIM);
- sanidad global de tamaños y orígenes;
- frames muertos y eventos;
- datos;
- reproducibilidad en limpio;
- presupuesto de tamaño por categoría;
- paridad del mapa de disco frente al mapa de red (`GD`), si el bot del sprint 04 está `HECHO`.

`pnpm pipeline all` encadena todas las etapas y termina con `verify` y `publish`. El carril B queda
cerrado y entregado.

## Contexto mínimo

Convenciones del sprint 05. `known-issues.json` (sprint 07) es la única lista de excepciones; cada
entrada lleva `{ruta, test, motivo, revisadoPor}`.

### Batería (A §9) y umbrales

| # | Test | Cómo | Umbral |
|---|---|---|---|
| 9.1 | Cobertura | Ya lo hace el censo (sprint 05); aquí se vuelve a comprobar sobre las salidas: cada SWF no excluido produjo al menos una salida | 0 ficheros sin salida |
| 9.2 | Oráculo FFDec | Muestra fija y versionada (`tools/pipeline/verify/sample.json`): 50 sprites × 3 animaciones × 3 frames, 200 suelos, 200 objetos, 50 iconos. Rasterizar nuestro resultado y el SVG de FFDec a la misma escala (2) tras normalizar los trazos finos de los dos lados, y comparar con SSIM. Muestra ampliada con 20 artworks (T1) | SSIM ≥ 0,97 en el 95 % de la muestra; el resto, en `known-issues.json`. Criterio vigente tras T5: ver "Preguntas abiertas" (2) |
| 9.4 | Sanidad global | Sobre **todas** las texturas de `assets-out`: ancho y alto > 0 y < 2.048 a escala 2 (salvo fondos); el origen dentro del rectángulo ampliado un 50 %; suelos de 53x27 ±3 con origen a ±1 px del centro; ningún PNG totalmente transparente ni totalmente negro | 0 fallos no listados |
| 9.5 | Frames muertos | Ya lo prueba el sprint 08; aquí se recuenta: suma de `deadFrames` y lista de animaciones con más del 50 % de frames muertos | Informativo |
| 9.6 | Eventos | Suma de eventos por tipo en todos los `meta.json` frente a los totales del censo | Igualdad exacta |
| 9.7 | Datos | Recuentos del sprint 06 y paridad disco/red con `GD` (ver abajo) | Igualdad |
| 9.8 | Reproducibilidad | Dos ejecuciones de `pnpm pipeline all` en limpio (`CACHE` y `OUT` borrados) y comparación de `manifest.json` | Hashes 100 % iguales |
| 9.9 | Presupuesto | Suma por categoría frente a `tools/pipeline/verify/budget.json` | Falla si una categoría supera su objetivo en más de un 10 % |

Presupuesto inicial (`budget.json`, A §9; se ajusta tras el primer build completo, con justificación en el informe):

| Categoría | Ruta en `assets-out` | Objetivo |
|---|---|---|
| Sprites, jinetes y accesorios | `sprites/`, `riders/`, `accessories/` (y `creatures/`, `auras/`) | ≤ 400 MB |
| Suelos y objetos | `tiles/` | ≤ 250 MB |
| Fondos | `backgrounds/` | ≤ 400 MB |
| Hechizos | `spells/` | ≤ 150 MB |
| Iconos, objetos y artworks | `items/`, `spellicons/`, `artworks/`, `icons/` | ≤ 150 MB |
| Audio | `audio/` | 121 MB |
| Idiomas | `lang/` | ≤ 25 MB (gzip) |
| Mapas | `maps/` | ≤ 60 MB |
| Demonis | `demonis/` | ≤ 150 MB |

### Paridad de mapas disco/red (9.7)

Si `tools/bot` existe y el sprint 04 está `HECHO`:
1. el bot entra con `dctest1`;
2. teletransporta al personaje con el comando admin a 20 mapas fijos (`verify/maps-sample.json`: 10000, 7411, 21000 y 17 más que cubran mapas con y sin `X` y mapas de Frigost);
3. en cada mapa manda `GD` y recibe el `GDM` largo (`GDM|id|date||w|h|bg|music|amb|outdoor|caps|mapData|1`, `SocketManager.java:338-349`);
4. compara su `mapData` con el del JSON de disco descifrado con la clave del `GDM` corto (`decryptMapData` del sprint 11; si el 11 no está hecho, se usa la referencia `<ART>/py/mapkeycheck.py`).

Si el bot no está listo, la prueba se marca `PENDIENTE` (no falla) y queda una línea en `docs/backlog.md`.

## Entregables

| Ruta | Qué es |
|---|---|
| `tools/pipeline/src/verify/{oracle,ssim,sanity,events,repro,budget,map-parity,report}.ts` | Etapa `verify` |
| `tools/pipeline/verify/{sample,budget,maps-sample,known-issues}.json` | Muestras, presupuesto y excepciones firmadas, versionados (los provisionales `oracle-acceptance.json` y `sanity-acceptance.json` de T1-T2 los retiró T5) |
| `tools/pipeline/src/cli.ts` | Añade `verify` y `all` |
| `tools/pipeline/test/unit/{ssim,budget}.test.ts`, `test/rc/verify-*.rc.test.ts` | Tests |
| `BUILD/verify-report.{json,md}`, `BUILD/review/verify/` | Informe y pares de imágenes de los casos fuera de umbral |
| `sprints/reports/sprint-10.md` | Informe |

## Tareas

### T1: oráculo FFDec y SSIM (DEVIN, mecánico)

- **Lectura:** este sprint (9.2); sprint 05 (FFDec en `vendor/`); sprint 07 T1 (`fixHairlines`); A §7.2.
- **Pasos:**
  1. `oracle.ts`: exportar con FFDec en lote (`-format sprite:svg` o `shape:svg`, `-selectid` con
     varios ids por invocación para no arrancar la JVM por cada uno) los elementos de la muestra.
     Las animaciones se exportan con `-sublength N` (un SVG por subframe), no con `-selectid` solo.
  2. Normalizar trazos finos en el SVG de FFDec con la misma regla de trazos finos (FFDec ya los
     ensancha a 1 px de escenario: se reajustan a `1/escala` para comparar con justicia).
  3. `ssim.ts`: SSIM sobre luminancia con ventana 8x8 (implementación propia o `ssim.js`, versión
     fijada), tras alinear los dos PNG por el origen y rellenar con transparente.
  4. Pares fuera de umbral → `BUILD/review/verify/<id>-{ours,ffdec,diff}.png`.
- **Checks nombrados:** `test/unit/ssim.test.ts` → `identical images give 1`, `one pixel shift gives below 0.99`;
  `test/rc/verify-oracle.rc.test.ts` → `oracle sample meets 0.97 ssim on 95 percent`.
- **Test primero:** sí (los dos tests de `ssim` en rojo primero).

### T2: sanidad global, eventos y datos (DEVIN, mecánico)

- **Lectura:** este sprint (9.4, 9.5, 9.6, 9.7); sprints 06 y 08 (recuentos).
- **Pasos:** recorrer los atlas (leyendo sus JSON) y los WebP sueltos; aplicar las reglas; sumar
  eventos; volver a contar los datos.
- **Checks nombrados (`test/rc/verify-sanity.rc.test.ts`):** `no texture breaks sanity rules`,
  `event totals equal census calls`, `data counts are stable`.
- **Test primero:** no.

### T3: reproducibilidad y presupuesto (DEVIN, mecánico)

- **Lectura:** este sprint (9.8, 9.9).
- **Pasos:**
  1. `repro.ts`: ejecuta `all` dos veces en directorios limpios distintos (`--out`, `--cache`) y compara `manifest.json`.
     Fuentes de no determinismo conocidas que hay que neutralizar: orden de workers, fechas,
     fuentes del sistema en resvg, orden de páginas del atlas, metadatos de WebP (`sharp` sin EXIF ni fecha).
  2. `budget.ts`: sumas por categoría (idiomas medidos tras gzip nivel 9) frente a `budget.json`.
- **Checks nombrados:** `test/unit/budget.test.ts` → `budget fails above 10 percent over target`;
  `test/rc/verify-repro.rc.test.ts` → `two clean runs produce the same manifest` (marcado como lento; se ejecuta con `npx vitest run --project pipeline-rc verify-repro`, porque `pnpm test:pipeline -- repro` no filtra).
- **Test primero:** no.

### T4: paridad de mapas disco/red (DEVIN, depende del bot)

- **Lectura:** este sprint ("Paridad de mapas"); sprint 04 (bot, `resetCharacter()`); sprint 11 (`decryptMapData`).
- **Pasos:** implementar `map-parity.ts` con el bot; si no está, devolver `PENDIENTE` con motivo.
- **Checks nombrados:** `tools/bot/e2e/map-parity.e2e.ts` → `GD mapData equals decrypted disk mapData for 20 maps` (en `pnpm test:e2e`).
- **Test primero:** no.

### T5: revisión de casos fuera de umbral (OPUS)

- **Lectura:** `BUILD/verify-report.md`, `BUILD/review/verify/`.
- **Pasos:** revisar cada caso; corregir la etapa que corresponda (con su test) o anotar en
  `known-issues.json` con motivo y `revisadoPor`. Ajustar `budget.json` con justificación medida.
- **Checks nombrados:** `pnpm pipeline verify` termina con `verify: OK` y 0 fallos no listados.
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `identical images give 1`, `one pixel shift gives below 0.99` | `tools/pipeline/test/unit/ssim.test.ts` | SSIM |
| `budget fails above 10 percent over target` | `tools/pipeline/test/unit/budget.test.ts` | Presupuesto |
| `oracle sample meets 0.97 ssim on 95 percent` | `tools/pipeline/test/rc/verify-oracle.rc.test.ts` | Fidelidad (9.2) |
| 3 tests de sanidad | `tools/pipeline/test/rc/verify-sanity.rc.test.ts` | 9.4, 9.6, 9.7 |
| `two clean runs produce the same manifest` | `tools/pipeline/test/rc/verify-repro.rc.test.ts` | 9.8 |
| `GD mapData equals decrypted disk mapData for 20 maps` | `tools/bot/e2e/map-parity.e2e.ts` | 9.7 (red) |

## Criterios de aceptación

```bash
pnpm check
pnpm pipeline all                   # todas las etapas + verify + publish; termina con "verify: OK"
pnpm test:pipeline                  # verde (el de reproducibilidad con -- repro)
pnpm test:e2e -- map-parity         # verde, o PENDIENTE documentado si el bot no está
```

## Fuera de alcance

- Rendimiento en runtime (test 9.10: mapa con 20 sprites animados y 3 hechizos a 60 fps): se mide en
  el sprint 13 (actores) y se repite en el 18 (combate), porque necesita el renderer.
- Distribución de `assets-out` y descarga diferencial: sprint 31.

## Trampas conocidas

- **JVM por cada símbolo**: lanzar FFDec una vez por id convierte la muestra en horas. Agrupar `-selectid`.
- **Comparar trazos sin normalizar** da SSIM bajos falsos en todos los personajes: FFDec y arakne
  tratan distinto los trazos de 1 twip.
- **La reproducibilidad en dos máquinas** puede romperse por versiones distintas de `sharp`/libvips.
  Las versiones están fijadas; si aun así difiere, se anota y se compara solo en la misma máquina.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
|---|---|---|---|
| 1 | ¿Hay que recodificar la música a Opus para cumplir el presupuesto de distribución? | Bajo | No mientras el total quepa; decisión en el sprint 31 con el tamaño real |
| 2 | 9.2: ¿cómo se cierra el criterio del oráculo (95 % con SSIM >= 0,97) si recomponer los sprites desde piezas cuesta unos 0,04 de SSIM en casi todos? | Bajo | Umbral por categoría: sprites 0,93 (coste medido: `ours~arakne` mediana 0,952 con `arakne~ffdec` 0,995), el resto 0,97. Todo caso por debajo se firma en `tools/pipeline/verify/known-issues.json` con motivo, `revisadoPor` y `ssimMin` (si el caso baja de ese mínimo vuelve a fallar); el 9.2 pasa con 0 casos sin firmar y 0 sin comparar, y la proporción sobre el umbral es informativa. No se sube `res` de las piezas: medido en 1003, 1195 y 1629, el WebP crece x2,03-2,14 y el SSIM baja (0,916 a 0,808 en 1003). Decisión provisional del orquestador (T5) |
| 3 | 9.2: casos en que arakne y FFDec discrepan (2529, 2624, 2667, 2718...) | Bajo | 2667 y 2718 eran cuerpos de bitmap que arakne dejaba vacíos: corregido en 50 sprites (`sprites/bitmap-pieces.ts`). En 2529, 2624, 1175 y 6001 FFDec sincroniza las sublíneas con el frame del padre y el pipeline sigue el modelo de edad de Flash (sprint 08): firmados. Decisión provisional del orquestador (T5) |
| 4 | 9.4: ¿se corrigen o se firman los 498 fallos de sanidad? | Bajo | Se corrigen los 86 artworks vacíos (sprites sin `ShowFrame`, `shapes/swf-patch.ts`; los dibujos enormes se rasterizan a menos de 2.048 px) y los 23 objetos con botones (tejados de `o2654` a `o2663`). Se firman por sprite y regla (`regla` en `known-issues.json`) los de tamaño (sprites 151, hechizos 15: caben en la página de 4.096) y origen (246 frames horneados recortados a su contenido), y el artwork `9058` (marcador invisible). Decisión provisional del orquestador (T5) |
| 5 | 9.9: ¿calidad, escala o presupuesto? | Bajo | Sin cambiar calidad ni escala del WebP en el sprint 10: `adjusted` en `budget.json` = lo medido redondeado (sprites 750, suelos y objetos 300, hechizos 272, mapas 105) con su justificación y las palancas medidas; el total (1.885 MiB) queda un 10,5 % por encima de la suma de A §9.9 (1.706), porque lo que sobra en esas cuatro categorías lo compensan fondos, iconos, Demonis e idiomas. Brotli en metas y mapas, pistas compartidas y q85 se deciden en el sprint 31 junto con la pregunta 1. Decisión provisional del orquestador (T5) |
