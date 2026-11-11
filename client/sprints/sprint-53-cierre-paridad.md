# Sprint 53: cierre de la paridad y puerta de lanzamiento

**Estado:** HECHO (11-nov-2026; firma del usuario el mismo día: la interfaz vale si es funcional, las diferencias de diseño le dan igual. `test:ui` en Windows y macOS no aplica: el juego es solo web y las capturas las genera Chromium en Linux; la pasada a mano de navegadores sigue en `../docs/qa-release.md`. Informe en `reports/sprint-53.md`). Redactado el 10-nov-2026. Fase W11. **Depende de:** sprints 47 a 52.
**Ejecutor:** OPUS para la auditoría y la firma (T1 y T5); SONNET para las pruebas reales y las
capturas; HAIKU para la limpieza de documentación.

## Objetivo

Demostrar que la interfaz está completa antes de publicar. Repetir la auditoría del sprint 32 contra
el Flash, pagar las pruebas reales que quedaron pendientes, revisar el servidor y dejar
`exclusions.json` solo con lo que el servidor no manda. Al acabar, el sprint 43 (VPS) y el 42
(pago real de Ko-fi) pueden publicar.

## Reglas

Las del sprint 47. Ningún hueco nuevo se aplaza: si la auditoría encuentra uno, se arregla en este
sprint o se abre el sprint 54 y la puerta de lanzamiento espera. `AS2/` abrevia
`client/.pipeline-cache/loader_as/scripts/__Packages/dofus/`.

## Lectura

- `../docs/parity/review.md` (auditoría del sprint 32) y `../docs/parity/exclusions.json`.
- `../docs/backlog.md`, apartado «Sprint 32: huecos de paridad».
- `../tools/oracle-proxy/CAPTURAS.md` §4 (Flash con Proton en la Ally para el oráculo).
- `../docs/qa-release.md`.

## Tareas

- **T1. Auditoría contra el Flash (T9 del sprint 47).** Recorrer cada ventana de
  `AS2/graphics/gapi/ui/` y comparar con su pantalla, con capturas del Flash por Proton y del
  navegador. Rehacer las tablas de `review.md` con el estado final.
- **T2. Pruebas reales pendientes.** Las que quedaron como «sin prueba real» en el backlog: H04
  (dar la orden `UNLSPELL` al grupo MJ de `dctest1` o probar con otra cuenta), H22 (botín del
  recaudador), H38 (objetos vivos; antes se implementa el bloqueo `Ol`, que falta), H60 (trueque
  con PNJ) y H67. Un script del bot por cada una, con la captura guardada en `fixtures/golden/`.
  Captura en el navegador de los objetos del suelo (H25).
- **T3. Capturas propias (H52).** Capturas de `test:ui` del apodo en modo réplica, la cola y la
  pantalla de carga.
- **T4. Caídas de caso del servidor (T10 del sprint 47).** Buscar en el Java todo `case` con cuerpo
  y sin `break` que siga en el siguiente y comprobar que el Kotlin hace lo mismo. Cada diferencia se
  arregla en el servidor y se documenta en `../docs/server-issues.md` con `archivo:línea` del Java.
- **T5. Firma de la interfaz completa.** `exclusions.json` solo con lo que el servidor no manda,
  cada entrada con su cita. `pnpm test:ui` en las tres plataformas (Linux en la Ally, Windows por
  `ssh windows`, macOS a mano según `../docs/qa-release.md`). Informe con la lista de huecos
  cerrados y la firma del usuario para pasar al sprint 43.

## Comprobaciones

- `pnpm check`, `pnpm test:golden`, `pnpm test:e2e` y `pnpm test:ui` en verde.
- `./gradlew build detekt` en verde en `server/` si T4 cambia el servidor.
- Ningún `H` abierto en el backlog salvo los que el usuario firme como fuera del lanzamiento.
- Sprint 47 a 53 marcados HECHO en `README.md`.

## Preguntas para el usuario al acabar

1. Firma de la interfaz completa para abrir la publicación (sprint 43, VPS Netcup aún sin
   contratar).

## Preguntas abiertas

Decididas por heurística con el usuario ausente (11-nov-2026), en `../docs/decisions.md` (53-1 a 53-6):
el `Ol` de Demonis (vincular o desvincular), `AC`, `Em` y `r` a `exclusions.json`, la confirmación de
«Bloquear espectadores», las cinemáticas a pantalla completa, la barra de bonificaciones oculta en pelea y el
diseño que se queda como la maqueta. Queda para el usuario la firma de la pregunta 1.
