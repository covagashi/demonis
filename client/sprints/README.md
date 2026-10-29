# Sprints del cliente Demonis sin Flash

Lee antes `../AGENTS.md` (reglas, ejecutores, definición de HECHO), `../docs/ARCHITECTURE.md`,
`../docs/TESTING.md` y `../docs/CONTRACTS.md` (interfaces congeladas entre sprints). La investigación de base está en `../docs/research/`:

| Fichero | Contenido |
|---|---|
| `01-protocolo.md` | Transporte, login, entrada al juego, catálogo de paquetes, formato de celdas |
| `02-funciones-demonis.md` | Funciones propias de Demonis y modo Héroes actual |
| `03-pipeline-assets.md` | Estructura real de los SWF y diseño del pipeline |
| `04-reglas-cliente.md` | Rejilla, caminos, combate, actores, chat y soporte de Héroes en el servidor |

## Carriles

Hay dos carriles independientes que pueden avanzar a la vez, porque no comparten
interfaces hasta el sprint 12:

- **Carril A (protocolo y núcleo):** 00 → 01 → 02 → 03 → 04 → 11.
- **Carril B (pipeline de assets):** 05 → 06 → 07 → 08 → 09 → 10 (necesita 00 hecho).

A partir del sprint 12 se sigue en serie, en orden numérico.

## Tabla de sprints

| # | Sprint | Ejecutor principal | Acerca a Héroes |
|---|---|---|---|
| 00 | Monorepo, calidad y CI local | DEVIN | Base |
| 01 | Oráculo: proxy grabador, cuentas de test y golden packets | DEVIN | Base |
| 02 | Protocolo base: framing, cifrado de login, registro tipado de paquetes | OPUS (contrato) + DEVIN | Base |
| 03 | Transporte Electron: SessionHost multisesión, IPC tipado y bot headless | OPUS (contrato IPC) + DEVIN | **Sí**: N sockets desde el inicio |
| 04 | Login, selección de personaje y entrada al mundo (núcleo + e2e) | DEVIN | **Sí**: e2e con 2 cuentas a la vez |
| 05 | Pipeline: censo, clasificación y manifest de los 26.416 SWF | DEVIN | No |
| 06 | Pipeline: evaluador AVM1 de datos (lang y mapas a JSON) | DEVIN | No |
| 07 | Pipeline: formas estáticas (suelos, objetos, iconos) a SVG, PNG y atlas WebP | DEVIN | No |
| 08 | Pipeline: sprites animados con zonas de color, accesorios y eventos | OPUS | No |
| 09 | Pipeline: hechizos horneados y catálogo de procedurales | OPUS | No |
| 10 | Pipeline: verificación visual (JPEXS, SSIM, presupuestos) | DEVIN | No |
| 11 | Núcleo del mapa: rejilla, celdas, caminos y codificación de rutas | DEVIN (test primero) | Base |
| 12 | Renderer del mundo: capas, fondo, máscara, profundidad, cámara y picking | OPUS | Base |
| 13 | Actores: sprites teñidos, accesorios, animación y nombres | OPUS | Base |
| 14 | Movimiento, interacción con el mapa y cambio de mapa | SONNET | Base |
| 15 | Sistema de diseño React, shell de la app y pantallas de login y personaje | OPUS | Base |
| 16 | HUD: banner, chat, barras de vida/PA/PM y menú contextual | SONNET | Base |
| 17 | Combate en el núcleo: máquina de estados, línea de visión, zonas y alcance | SONNET (test primero) | **Sí** |
| 18 | Combate en pantalla: colocación, turnos, previsualización y efectos | OPUS | **Sí** |
| 19 | **Héroes I**: multisesión, roster, equipos guardados y cambio de héroe | OPUS + SONNET | **Objetivo** |
| 20 | **Héroes II**: grupo, seguir al maestro, pelea compartida y transferencias | OPUS | **Objetivo** |
| 21 | Personaje: inventario, ficha, características y hechizos | SONNET | Indirecto |
| 22 | PNJ, diálogos, tiendas, intercambio y banco | SONNET | Indirecto |
| 23 | Social: grupo, amigos y enemigos, gremio y chat avanzado | SONNET | Indirecto |
| 24 | Sistemas del mundo: zaap y zaapi, oficios y artesanía, monturas, casas y cercados | SONNET | No |
| 25 | Demonis: HDV moderno | SONNET | No |
| 26 | Demonis: forjamagia moderna | SONNET | No |
| 27 | Demonis: logros, bestiario y enciclopedia | SONNET | No |
| 28 | Demonis: clases modernas, doble clase, Prestige y equipamientos rápidos | SONNET + OPUS | No |
| 29 | Demonis: Frigost, misiones, compañeros, SmartLoot y Gladiatrool | SONNET | No |
| 30 | Audio, ajustes, atajos de teclado e i18n | SONNET | Indirecto |
| 31 | Empaquetado para Windows, macOS y Linux, distribución de assets y actualización | SONNET | No |
| 32 | Paridad final y retirada del cliente Flash | OPUS (revisión) + SONNET | Cierre |
| 33 | Comparación funcional con las capturas del Flash (referencia, no 1:1) | SONNET + OPUS (revisión) | No |
| 34 | Modo táctico en pelea | OPUS + SONNET | Sí |

Primer corte de producto: **fin del sprint 18** (login, mapa, movimiento y pelea en la app).
Corte del objetivo: **fin del sprint 20** (equipo de héroes jugando en una sola ventana).

## Cómo está escrito cada sprint

Todos siguen `_PLANTILLA.md`. Cada tarea indica su ejecutor, su lista de lectura y sus checks
nombrados. Quien implementa una tarea lee solo la cabecera del sprint, su tarea y la lista
de lectura de esa tarea.

## Decisiones

Las preguntas abiertas de todos los sprints se reúnen en `../docs/decisions.md`. Tras cambiar una
fila de "Preguntas abiertas" de un sprint, se regenera con `node sprints/_decisiones.cjs .` desde
la raíz del repo. Una fila con impacto `Firmada (...)` o `Resuelta (...)` ya no está pendiente.
`docs/decisions.md` no se edita a mano: la fuente son las tablas de los sprints, y una fila escrita
solo en `decisions.md` se pierde al regenerar. `node sprints/_decisiones.cjs . --check` falla si
`decisions.md` no coincide con las tablas.

## Informes

`reports/sprint-XX.md`, con estado `HECHO`, `PARCIAL` o `BLOQUEADO` en la primera línea.
