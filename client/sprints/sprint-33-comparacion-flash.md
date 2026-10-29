# Sprint 33: comparación funcional con las capturas del Flash

| Campo | Valor |
|---|---|
| Ejecutor principal | SONNET (pares y capturas en vivo, mecánico con checks) + OPUS (revisión por pantalla: criterio de qué es un hueco y qué es diseño) |
| Revisión | OPUS final; T1 y T2 pasan directas con sus checks en verde |
| Depende de | 32 `HECHO` (`docs/flash-retirement.md` firmado, capturas del Flash en `fixtures/visual/flash/panels/`) |
| Carril | Serie |
| Acerca al modo Héroes | No directamente: comprueba que cada pantalla que usa un héroe enseña y permite lo mismo que el Flash |

## Objetivo

Al terminar, cada pantalla del cliente tiene una comparación escrita con la misma pantalla del Flash de Demonis: qué
información enseña, qué acciones permite, qué estados tiene y qué dice, con cada diferencia clasificada (hueco, error,
diseño, extra o no aplica). Los errores y huecos P0 están arreglados y el resto, en el backlog con gravedad. Se comprueba
con `docs/parity/review.md` (sección «Comparación con el Flash») sin pantallas sin revisar y `pnpm check` en verde.

**No es una comparación 1:1 ni de píxeles.** El Flash es la referencia de **qué** hace cada pantalla, no de **cómo** se
ve. El cliente se hizo desde el servidor: los datos salen del protocolo del Java de Demonis (`docs/parity/protocol.md`) y
el aspecto, de las maquetas aprobadas (`docs/maquetas/`). Una pantalla puede verse distinta y estar bien.

## Contexto mínimo

### Qué manda en cada aspecto

| Aspecto | Manda | Si el Flash difiere |
|---|---|---|
| Datos (valores, columnas, campos, listas) | El protocolo del Java de Demonis | Si el Flash enseña un dato que el servidor manda y nosotros no: hueco. Si enseña uno que el servidor no manda (lo calcula el cliente o sale del lang): hueco solo si es útil para jugar |
| Acciones (botones, menús, atajos) | El protocolo (qué paquetes C→S existen) | Acción del Flash con paquete que nosotros no mandamos: hueco con gravedad, cruzado con `protocol.md` (puede ser ya un diferido firmado del grupo B) |
| Aspecto (colores, tamaños, posición, tipografía, iconos) | `docs/maquetas/` (aprobadas por el usuario, v3 a v15) | Diferencia de diseño: se anota y no se cambia. Si la maqueta no cubre la pantalla, se acepta lo nuestro salvo que se lea peor |
| Textos | `lang-es` y las traducciones de T8 del sprint 32 | El Flash está en francés: se compara el **sentido**, no la letra. Un texto que dice otra cosa es error; uno traducido distinto, no |
| Flujo (qué se abre, qué confirma, qué cierra) | El Flash, salvo que la maqueta diga otra cosa | Un paso que falta o sobra y cambia lo que pasa en el servidor: hueco o error |

### Clasificación de una diferencia

| Clase | Significado | Qué se hace |
|---|---|---|
| `error` | Enseñamos un dato distinto con el mismo estado del servidor, o una acción hace otra cosa | Bug: test que lo reproduce y arreglo (P0 o P1) |
| `hueco` | El Flash enseña o permite algo que nosotros no, y el servidor lo soporta | Fila nueva en «Huecos» (`H54` en adelante) con gravedad P0/P1/P2; si ya existe (H01 a H53), se cita |
| `diseño` | Mismo dato y misma acción, otro aspecto u orden, por la maqueta o por decisión de un sprint | Una línea con la maqueta o el sprint que lo decide; no se toca |
| `extra` | Nosotros enseñamos o permitimos algo que el Flash no | Se anota; no se quita |
| `noAplica` | La diferencia se debe a algo que Demonis no usa | Se anota con el motivo |

Gravedad, como en el sprint 32: **P0** impide jugar o pierde datos; **P1** molesto, con alternativa; **P2** cosmético o
de uso raro.

### Las capturas del Flash

- `fixtures/visual/flash/panels/<id>.png`: 32 de las 33 pantallas de `fixtures/visual/parity/pairs.json` (falta
  `queue`, que solo sale con jugadores esperando). Hechas el 28-oct-2026 en Windows, con el Flash 1.43.7 de
  `Demonis/03-retro` en **francés**, contra el Docker de `server/` y la cuenta `dctest1` (`Dcuno`, Yopuka nivel 200,
  MJ). `party`, `guild` y `trade` usan además `dctest2` (`Dcdos`); `nickname`, una cuenta sin apodo.
- Son capturas de la ventana del Flash (unos 1000×750, con la barra de título de Windows), no del lienzo: el tamaño
  no se compara.
- Extras que no están en `pairs.json` (se añaden en T1): `conquest`, `dual-class` (sustituye a la de
  `Demonis/docs/screenshots/`), `guild-invite`, `guild-rights`, `gladiatrool-partie`, `mount-certificate`, `park-mount`.
- Estado de partida en las capturas: `hud` y `chat` en Amakna (`TP 10000`), con «hola» en el chat; `shop` es Tek Abir
  (Astrub, taberna); `trade` es el intercambio con el PNJ Ronsha, no entre jugadores; `fight-*` es una pelea contra dos
  Piou en Astrub; `house` es la venta de una casa de Astrub; `park` y `mount` en el cercado público 8750 (-31,36).

### Nuestras capturas

Las de `pairs.json` (`ours`) son del **modo réplica**: datos de fixtures, no del mismo estado que las del Flash. Sirven
para el aspecto, pero no para comparar valores. Para los datos, T2 hace capturas en vivo contra el Docker con la misma
cuenta y el mismo personaje.

## Entregables

| Ruta | Qué es |
|---|---|
| `tools/visual/src/parityPairs.ts` (o donde viva hoy el `magick` de T3 del sprint 32) | Genera los pares Flash/propia de todas las pantallas con referencia |
| `fixtures/visual/parity/*.jpg` | Un par por pantalla con referencia (Flash a la izquierda, propia en vivo a la derecha, 720 px de alto) |
| `fixtures/visual/parity/pairs.json` | `flash` relleno, `flashPending` solo en `queue`, `live` con la captura en vivo, extras añadidos |
| `apps/desktop/e2e/parity/live.spec.ts` | Capturas en vivo del cliente contra el Docker (proyecto Playwright propio, fuera de `ui`) |
| `fixtures/visual/parity/live/<id>.png` | Salida de `live.spec.ts` |
| `docs/parity/review.md` | Sección nueva «Comparación con el Flash (sprint 33)» y huecos `H54+` |
| `docs/backlog.md` | Huecos P1 y P2 nuevos |
| `docs/visual-capture.md` | §6 y §7 reescritos: la referencia es funcional, no de píxeles |

## Tareas

### T1: pares Flash/propia y `pairs.json` (SONNET, mecánico)

- **Lectura:** `sprints/reports/sprint-32-t3.md` (cómo se hicieron los 8 pares); `fixtures/visual/parity/pairs.json`;
  `docs/visual-capture.md` §7.
- **Pasos:**
  1. Script que, para cada pantalla de `pairs.json` con fichero en `fixtures/visual/flash/panels/`, rellena `flash` con
     su ruta, quita `flashPending` y compone el par con el mismo `magick` del sprint 32 (las dos a 720 px de alto,
     `+append`, JPEG calidad 82). Si hay captura en vivo (T2), la propia es esa; si no, la primera de `ours`.
  2. Añade a `pairs.json` las extras del «Contexto mínimo» con `ours` vacío o la pantalla nuestra que corresponda
     (`conquest` y `gladiatrool-partie` pueden no tener: se anota).
  3. `dual-class`: la referencia pasa a ser `fixtures/visual/flash/panels/dual-class.png` (en el juego, no la del README
     de Demonis).
- **Checks nombrados:** `parity pairs: every flash file exists and every pair is regenerated` (test del script);
  `pnpm --filter <paquete> parity-pairs` sin errores y 32 pares.
- **Test primero:** sí para la lectura y escritura de `pairs.json` (no se pierde ninguna entrada ni campo).

### T2: capturas en vivo con el mismo estado (SONNET, mecánico)

- **Lectura:** `apps/desktop/e2e/` (cualquier spec del sprint 21 a 24 que entre con el bot en Docker); `docs/TESTING.md`
  (proyectos de Playwright); `server/README.md` (Docker).
- **Pasos:**
  1. Proyecto Playwright `parity-live` (fuera de `ui`, como `perf` y `soak`), que necesita el Docker de `server/`.
  2. Para cada pantalla de juego de `pairs.json`, entra con `dctest1`/`Dcuno` (y `dctest2`/`Dcdos` para `party`,
     `guild`, `trade`), lleva al personaje al mismo mapa que la captura del Flash (`TP` del bot), abre la misma pantalla y
     guarda `fixtures/visual/parity/live/<id>.png` a 1280×800. Sin `toHaveScreenshot`: es una captura de referencia, no
     una prueba de regresión.
  3. Pantallas que no se pueden reproducir igual (estado que no deja el bot: cola, pelea en un turno concreto) se anotan
     en el informe con el motivo y se usa la captura de réplica.
  4. Deja el mundo como estaba (`resetCharacter`), y no deja objetos ni gremios nuevos.
- **Checks nombrados:** `pnpm --filter @dc/desktop exec playwright test --project=parity-live` en verde con el Docker
  arrancado; tantos PNG como pantallas reproducibles.
- **Test primero:** no (captura de referencia).

### T3: revisión por pantalla (OPUS, criterio)

- **Lectura:** este sprint, «Qué manda» y «Clasificación»; `docs/parity/review.md` (criterios, «Revisión por pantalla» y
  «Huecos»); `docs/maquetas/README.md` (tabla de pantallas); los pares de T1.
- **Pasos:**
  1. Para cada par, mirar las dos capturas lado a lado y anotar, por este orden: **información** (cada dato del Flash:
     ¿lo enseñamos?, ¿con el mismo valor?), **acciones** (cada botón o menú: ¿lo tenemos?, ¿hace lo mismo?), **estados**
     (vacío, lleno, error, deshabilitado), **textos** (sentido) y **flujo**.
  2. Clasificar cada diferencia con la tabla de «Clasificación». Ante la duda entre `diseño` y `hueco`, mira la maqueta:
     si la maqueta lo quitó, es `diseño`.
  3. Comprobar en el código (`packages/ui/src/panels/...`) y en `protocol.md` antes de llamar `hueco` o `error` a algo:
     puede que lo tengamos en otra pestaña o tras un clic, o que el servidor no mande el dato.
  4. Escribir la sección «Comparación con el Flash (sprint 33)» en `review.md`: una tabla por pantalla con
     `| Diferencia | Clase | Gravedad | Hueco |`, y una línea de resumen arriba (n diferencias por clase). Pantallas sin
     diferencias que importen: una línea diciendo «sin diferencias funcionales».
  5. Columna «Ref. Flash» de «Revisión por pantalla»: la ruta de la captura en vez de `pendiente`.
  6. Huecos nuevos `H54` en adelante en «Huecos»; los P1 y P2, también en `docs/backlog.md` («Sprint 33: comparación
     con el Flash»).
  7. Si hay más de 10 `error` o P0, o alguno necesita más de un día: para y escala al usuario con la lista.
- **Checks nombrados:** ninguna pantalla de `pairs.json` con referencia sin su tabla en `review.md`; `node
  sprints/_decisiones.cjs . --check`.
- **Test primero:** no (revisión).

### T4: arreglar errores y P0 (SONNET, por hueco)

- **Lectura:** la fila del hueco en `review.md`; el panel afectado; su sprint de origen (21 a 29).
- **Pasos:** por cada `error` y cada P0 de T3, test que lo reproduce en rojo, arreglo, test en verde, y la captura de
  réplica regenerada y revisada si cambia. Una rama por grupo de huecos, como T4.1 a T4.3 del sprint 32.
- **Checks nombrados:** los tests nuevos; `pnpm check`; el proyecto `ui` completo en verde.
- **Test primero:** sí.

### T5: documentación de la referencia visual (SONNET, mecánico)

- **Lectura:** `docs/visual-capture.md` §6 y §7; `fixtures/visual/known-diffs.json`; informe del sprint 18.
- **Pasos:**
  1. §6 (pelea) y §7 (pantallas): la comparación con el Flash es la revisión de T3, no `pixelmatch` ni SSIM. Quitar el
     criterio de «como mucho 6 %» de las peleas.
  2. Paso 8 de T4 del sprint 18 (comparación de la pelea, `BLOQUEADO` por falta de capturas): queda cubierto por T3
     (`fight-placement`, `fight-turn`, `fight-result`). Se anota en el informe del sprint 18 y en este; el sprint 18 pasa
     a `HECHO` si T3 no encuentra P0 en la pelea.
  3. Los 6 tests saltados del proyecto `ui` que comparan por SSIM con el Flash: la pregunta 2 decide si se borran o
     quedan saltados.
- **Checks nombrados:** `pnpm check` (Biome y knip sobre lo que se quite).
- **Test primero:** no.

## Tests obligatorios

| Test | Fichero | Qué comprueba |
|---|---|---|
| `parity pairs: every flash file exists and every pair is regenerated` | test del script de T1 | Rutas de `pairs.json` válidas y un par por pantalla con referencia |
| Uno por cada `error` y P0 de T3 | el paquete del panel | El fallo, en rojo antes del arreglo |

## Criterios de aceptación

```bash
pnpm check
cd server && docker compose up -d && cd ../client
pnpm --filter @dc/desktop exec playwright test --project=parity-live
cd apps/desktop && xvfb-run -a pnpm exec playwright test --project=ui
node sprints/_decisiones.cjs . --check
```

Y en `docs/parity/review.md`, todas las pantallas con referencia del Flash revisadas, sin `error` ni P0 abiertos.

## Fuera de alcance

- Hacer que el cliente se parezca píxel a píxel al Flash: el aspecto lo deciden las maquetas.
- Implementar los huecos P1 y P2 que salgan: van al backlog (y a los diferidos firmados del sprint 32 si ya estaban).
- La pantalla de cola (`queue`): sin captura del Flash.
- Las pantallas modernas de Demonis que ya tenían referencia (`hdv`, `fm`, `encyclopedia`, `achievements`, `heroes`,
  `create-character`, `frigost`): ya se revisaron en el sprint 32 T3 y no se repiten, salvo `dual-class`, que tiene
  captura nueva.

## Trampas conocidas

- El Flash está en francés y nosotros en español: «Caractéristiques» frente a «Características» no es una diferencia.
- Las capturas del Flash y las de réplica no tienen el mismo estado: un valor distinto en réplica no es un `error`.
  Compara valores solo con las de T2.
- Dcuno tiene objetos y kamas de pruebas de MJ (96 millones de kamas, guildalogemas, un certificado de montura): no son
  datos que deba tener un personaje normal.
- Varios menús del Flash dicen «Pour accéder à cette interface, il faut…» porque el personaje no cumple la condición; no
  es un fallo del Flash ni algo que haya que copiar.
- El Docker de pruebas anuncia `127.0.0.1` al login: el Flash solo funciona en la misma máquina que el Docker, salvo que se
  cambie `server.host` de `server/game/config.properties` (ver `tools/oracle-proxy/CAPTURAS.md`).

## Preguntas abiertas

| # | Pregunta | Impacto (alto/bajo) | Opción provisional |
|---|---|---|---|
| 1 | ¿Se acepta cerrar la comparación sin la pantalla de cola? | Bajo | Sí: la pantalla existe y tiene test; sin jugadores en espera no se puede capturar |
| 2 | Los 6 tests saltados del proyecto `ui` que comparan por SSIM con el Flash, ¿se borran o quedan saltados? | Bajo | Se borran: la referencia ya no es de píxeles; lo que comprobaban queda en la revisión de T3. Aplicada el 29-oct-2026 por `s33_t5`: borrados los 6 `sprint29-frigost <id>: SSIM contra el Flash` de `apps/desktop/e2e/visual/sprint29-frigost.spec.ts` |
| 3 | Si T3 encuentra que la maqueta quitó algo que el Flash tiene y que es útil para jugar, ¿se trata como `diseño` o como `hueco`? | Bajo | `diseño` con una nota en la tabla para que el usuario lo vea; no se cambia la maqueta sin preguntarle |
