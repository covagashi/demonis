# Plan de retirada del cliente Flash

> Nota (sprint 43): el paquete de escritorio (Electron) y el escáner `/release` de este plan se retiraron en el sprint 43; el cliente publicado es el web (`docs/release.md`).

Sprint 32, T7. Fecha: 28-oct-2026. Ejecutor: `s32_t7` (Opus). **Estado: sin firma.** El usuario está ausente;
este documento deja los criterios medidos, los pasos y la propuesta de cada decisión, y la sección «Para firmar»
reúne todo lo que necesita su firma. Hasta entonces el sprint 32 queda `PARCIAL` (T7 paso 3), no se rellena
ningún `signedBy` y no se crea la etiqueta `v1.0.0` (paso 4).

**Firmado el 28-oct-2026** por delegación del usuario («toma la decisión heurísticamente»), con las
recomendaciones de T7 y un dato nuevo: el servidor no tiene ni ha tenido jugadores. Detalle en «Firmas» al final
de «Para firmar».

Fuentes: `docs/parity/protocol.md` y `exclusions.json` (T1 y T3), `docs/parity/review.md` y `panels.md` (T2 y T3),
`docs/parity/performance.md` y `perf-baseline.json` (T6), informes `sprints/reports/sprint-32-t*.md`,
`docs/release.md` (sprint 31) y D §2.7 (persistencia del Héroes Flash).

## 1. Criterios de salida

Cada criterio se comprueba con un comando o un documento. «Estado» es lo medido el 28-oct-2026 en la ROG Ally
(Linux). T7 midió sobre `main` en `49096fbb` (T1 a T6 y T8 fusionados; T4.3 en su worktree); la revisión final
(ronda 1) repitió C1, C6, C8 y C9 sobre `5551b30e` (con T4.3) más sus arreglos y pasó a C5 la ejecución final de T4.3.

| # | Criterio | Cómo se comprueba | Estado medido | ¿Cumple? |
|---|---|---|---|---|
| C1 | Protocolo sin bloqueos | `pnpm parity` termina con código 0 | Revisión final: `428 filas; 257 ok, 33 sinGolden, 67 falta, 71 excluido, 0 desconocido`; `error: 67 filas falta o desconocido sin excluir`, código 1 (T7 midió 68 `falta`: T4.3 implementó `Gf` S→C y dio golden a `OC`) | Sí tras la firma: `428 filas; 257 ok, 33 sinGolden, 0 falta, 138 excluido, 0 desconocido`, código 0 |
| C2 | Exclusiones firmadas | `exclusions.json` sin `signedBy: null` | 72 entradas (71 filas de `protocol.md` más `HT`, que no tiene fila), las 72 con `signedBy: null` | Sí: las 72 firmadas y los 67 diferidos del grupo B añadidos con firma (139 entradas) |
| C3 | Sin P0 abiertos | `docs/parity/review.md`, tabla «Huecos» | Los 11 P0 (H01 a H03, H05 a H10, H13, H14) cerrados por T4.1 y T4.2 con test en verde; `protocol.md` con 0 `desconocido` | Sí |
| C4 | Rendimiento | `pnpm perf -- --compare` | Código 0 (T6, xvfb a 1920x1080): fotograma p95 de 8,4 ms en los cuatro escenarios, cambio de héroe 7,3 ms (tope 150), 1.148 MB con 8 sesiones (tope 1.536), arranque 787 ms (tope 3.000). Cambio de mapa p95 256,1 ms frente a 250: pasa solo por la firma provisional de `waivers` | Sí con la firma del grupo C (firmada). Falta medir en el PC de referencia del usuario (Windows) |
| C5 | Resistencia | `pnpm soak -- --heroes 8 --minutes 30` da `0 unknown, 0 malformed, 0 disconnects` | T4.3, ejecución 6 (con `OC\|`, `Gf` y el segmento vacío de `parseItemEffects`): `0 unknown, 0 malformed, 0 disconnects`; 153.887 paquetes, 132 de 132 mapas, 13 peleas, 59 cambios de héroe, 0 errores del `main` y del renderer; memoria del renderer +6,1 % (tope +10 %); `1 passed (31.0m)`. T6, ejecución 4, había dado `11 unknown` (`OC\|` 8 y `Gf` 3) | Sí |
| C6 | Paquete sin Flash | `pnpm --filter @dc/release start scan-package --dir apps/desktop/dist/linux-unpacked` | Revisión final, construcción nueva (`pnpm release:build`, 28-oct 12:58, `5551b30e` con los arreglos de la revisión; AppImage, `deb` y `linux-unpacked`): `scan-package --all` da `OK 290 ficheros, 303827155 bytes`, código 0 | Sí en Linux. Windows y macOS pendientes (sprint 31, T9) |
| C7 | Importador probado con datos reales | Importar la carpeta real del Héroes Flash del usuario desde el panel Héroes («Importar desde el Héroes anterior») y revisar el informe | No hay datos reales en esta máquina (T5: el Héroes Flash guarda junto a su código, `app-main.cjs:36,38,151`); tests con ficheros sintéticos en verde | No aplica: el servidor no tiene jugadores, así que no hay carpetas del Héroes Flash que importar (firma D). Tests con ficheros sintéticos en verde |
| C8 | Calidad del repo | `pnpm check` | Revisión final: código 0; 459 ficheros de test, 3.710 tests; Biome con 42 avisos (los mismos que antes), knip y dependency-cruiser limpios | Sí |
| C9 | e2e del bot y de la app | `pnpm test:e2e` y `pnpm test:ui` | Revisión final: `pnpm test:e2e` completo, 23 ficheros y 56 tests en verde (18,3 min; antes hubo que quitar del inventario de Dcuno tres pilas que habían dejado ejecuciones interrumpidas). `pnpm test:ui`: proyecto `ui` completo, ver `sprints/reports/sprint-32-final.md` (UI2: 142 passed, 6 skipped) | Sí |

Lo que **no** es criterio de salida (no bloquea, queda en el backlog o para el usuario): las capturas del Flash de
las 33 pantallas sin referencia (`fixtures/visual/parity/pairs.json`, `flashPending`), la medida del Héroes Flash
con `measure-processes.ts` y los huecos P1 y P2 que el usuario firme como diferidos.

Con C4 y C6 en verde en Linux, la retirada empieza cuando C1, C2, C5, C7 y C9 estén en verde y C4 y C6 se hayan
repetido en la plataforma de la mayoría de los jugadores (Windows).

## 2. Pasos fuera de este repositorio

Para el equipo de Demonis. Ninguno se hace desde este repo ni por un agente: cada paso lo aprueba el usuario por
separado (casilla) y lo ejecuta quien administre la web o el Discord. Nada de `../Demonis` se toca sin permiso
(regla 3 de `client/AGENTS.md`); el servidor no cambia para la retirada (los dos clientes hablan el mismo
protocolo 1.43.7).

| Paso | Qué se hace | Cuándo | Aprobado |
|---|---|---|---|
| E1 | Elegir la base pública de descarga (`https://`, ficheros estáticos con `Range`) y fijarla en `DC_UPDATE_BASE_URL` al construir | Antes de la fase 0 | [x] |
| E2 | Construir en cada sistema (`pnpm release:build`), pasar `scan-package` y publicar con `pnpm release:publish ... --channel beta` (`docs/release.md`); subir la carpeta a la base | Fase 0 | [x] |
| E3 | Abrir en el Discord un canal de pruebas del cliente nuevo (enlace de la beta, cómo informar de un fallo, plantilla con sistema, versión y pasos) | Fase 0 | [ ] |
| E4 | Publicar en el canal `stable` y añadir en la web de descarga los tres instaladores nuevos (Windows, macOS, Linux) **encima** de la descarga del Flash, marcados como recomendados | Inicio de la fase 1 | [x] |
| E5 | Textos de ayuda de la web: instalación por sistema (aviso de SmartScreen en Windows, «Abrir» en macOS, AppImage o `deb` en Linux, tal como los resume `docs/release.md`), importar el equipo del Héroes anterior y aviso de que las contraseñas no se importan | Inicio de la fase 1 | [x] |
| E6 | Anuncio a los jugadores (apartado 5) en la web y en el canal de anuncios del Discord; mensaje fijado con los enlaces | Inicio de la fase 1 | [ ] |
| E7 | Mover la descarga del Flash a una página secundaria («Cliente anterior») con un aviso de que dejará de ofrecerse en una fecha dada; la portada solo enseña el cliente nuevo | Inicio de la fase 2 | No aplica (sin convivencia) |
| E8 | Quitar el enlace público del Flash. El fichero se archiva (no se borra) en el almacenamiento de la web durante el periodo de vuelta atrás | Inicio de la fase 3 | [x] |
| E9 | Opcional, cambio del servidor y con su propio permiso: aviso al entrar con el cliente Flash (mensaje del servidor en la conexión). Si se aprueba, va a un sprint de `server/` | Fase 2 | No |
| E10 | Cerrar el canal de pruebas del Discord o convertirlo en canal de soporte del cliente | Tras la fase 3 | [ ] |

## 3. Convivencia

Las dos descargas existen a la vez. Nada obliga a cambiar de cliente durante la convivencia: el servidor acepta
los dos y una cuenta solo puede estar conectada una vez, sea con el cliente que sea.

| Fase | Duración propuesta | Descargas | Para pasar a la siguiente |
|---|---|---|---|
| 0, beta | 2 semanas | Flash en la web; cliente nuevo solo por el canal de pruebas (`beta`) | C1 a C9 en verde; ningún P0 nuevo en la beta |
| 1, convivencia | 4 semanas | Las dos en la portada; el cliente nuevo primero y recomendado | Ningún P0 abierto en las 2 últimas semanas; H15, H04 y H17 implementados (ver grupo B) |
| 2, Flash oculto | 4 semanas | Cliente nuevo en la portada; Flash en la página «Cliente anterior» con fecha de retirada | Ningún P0 abierto en las 2 últimas semanas; H16 y H21 implementados |
| 3, retirada | Indefinida | Solo el cliente nuevo; el Flash archivado, sin enlace | El archivo del Flash se conserva al menos 3 meses tras el inicio de la fase 3 |

Cómo se oculta la del Flash: primero sale de la portada a una página secundaria (fase 2, E7), después se quita el
enlace (fase 3, E8). El fichero no se borra mientras dure el periodo de vuelta atrás.

Datos de los jugadores durante la convivencia: el importador del cliente nuevo solo lee los ficheros del Héroes
Flash (no los modifica), así que quien vuelva al Flash encuentra su configuración intacta. Lo que se cambie en el
cliente nuevo no vuelve al Flash.

## 4. Vuelta atrás

Disparador: un P0 tras la publicación (impide jugar o pierde datos), un fallo de actualización que deja a los
jugadores sin poder abrir el cliente, o un `unknown` nuevo en un paquete que llega en juego normal.

1. **Volver la versión anterior del cliente nuevo** (si el fallo es de una versión concreta): reescribir
   `channels/stable.json` con los datos de la versión previa y volver a publicar los `latest*.yml` anteriores
   (`docs/release.md`, «Canales y versiones»; sprint 31). Los objetos y manifiestos antiguos siguen publicados.
2. **Volver a enseñar la descarga del Flash** en la portada (deshacer E7 o E8 con el fichero archivado) si el
   fallo afecta a todas las versiones o no hay versión anterior sana.
3. **Avisar** en el canal de anuncios con un mensaje corto: qué falla, qué cliente usar mientras tanto y que la
   configuración del Flash está intacta.
4. **Arreglar** como cualquier bug (`client/AGENTS.md`): test que reproduce el fallo en rojo, corrección, test en
   verde, `pnpm parity` y `pnpm soak` de nuevo, nueva versión por el canal `beta` y luego `stable`.
5. **Retomar** la fase en la que se estaba cuando el P0 lleve 2 semanas cerrado; si fue en la fase 3, se vuelve a
   la fase 2 completa.

## 5. Anuncio a los jugadores

Sin tecnicismos. Se publica en el inicio de la fase 1 (E6); las fechas entre corchetes las fija el usuario.

### Español

> **Llega el nuevo cliente de Demonis**
>
> Ya puedes descargar el nuevo cliente de Demonis para Windows, macOS y Linux. Es el mismo juego, con tus mismas
> cuentas y personajes, pero sin Flash: arranca más rápido, se actualiza solo y funciona en los ordenadores
> actuales sin instalar nada más.
>
> Si juegas en modo Héroes, el nuevo cliente lo trae integrado. Desde el panel Héroes puedes traer tus equipos,
> grupos y atajos del Héroes anterior con el botón «Importar desde el Héroes anterior». Las contraseñas no se
> copian: tendrás que escribirlas una vez.
>
> El cliente anterior seguirá disponible hasta el [fecha de la fase 3]. Puedes usar los dos durante este tiempo y
> tu configuración del cliente anterior no se pierde.
>
> ¿Has encontrado un fallo? Cuéntanoslo en el canal [nombre del canal] del Discord, con tu sistema y lo que
> estabas haciendo. ¡Gracias por jugar!

### Français

> **Le nouveau client de Demonis est arrivé**
>
> Vous pouvez désormais télécharger le nouveau client de Demonis pour Windows, macOS et Linux. C'est le même jeu,
> avec vos comptes et vos personnages, mais sans Flash : il démarre plus vite, se met à jour tout seul et
> fonctionne sur les ordinateurs actuels sans rien installer d'autre.
>
> Si vous jouez en mode Héros, le nouveau client l'intègre directement. Depuis le panneau Héros, le bouton
> « Importer depuis l'ancien Héros » récupère vos équipes, vos groupes et vos raccourcis. Les mots de passe ne
> sont pas copiés : il faudra les saisir une fois.
>
> L'ancien client restera disponible jusqu'au [date de la phase 3]. Vous pouvez utiliser les deux pendant cette
> période et la configuration de l'ancien client n'est pas perdue.
>
> Vous avez trouvé un problème ? Signalez-le dans le salon [nom du salon] du Discord, avec votre système et ce que
> vous faisiez. Merci de jouer !

## 6. Dentro de este repositorio

- `tools/oracle-proxy` y el cliente Flash quedan **solo como herramienta de desarrollo** para grabar goldens nuevos
  (`tools/oracle-proxy/README.md`). Ningún paquete de `apps/` ni de `packages/` importa `@dc/oracle-proxy`
  (comprobado con `grep -rln oracle-proxy apps packages`, sin resultados).
- `fixtures/golden` queda como referencia congelada: se añaden líneas reales nuevas cuando un paquete nuevo lo
  necesite (regla 9), pero no se reescriben las existentes.
- Ningún runtime ni instalador depende del Flash: lo prueba `scan-package` (C6), que falla si el paquete lleva
  `.swf`, `pepflashplayer*`, `ruffle*`, `flash*.dll`, `assets-out` o `fixtures`.

## Para firmar

Lista exacta de lo que el usuario firma. Cada grupo lleva la recomendación de T7. Cómo se firma:

- Grupo A: `signedBy: "<nombre>, <fecha>"` en cada entrada aceptada de `docs/parity/exclusions.json` (las
  rechazadas se borran y vuelven a `falta`).
- Grupo B: los prefijos diferidos se añaden a `exclusions.json` con un motivo que empiece por
  `Diferido (P1|P2, H<nn>):` y su firma, para encontrarlos después; el hueco sigue en `docs/backlog.md`.
- Grupos C a F: una línea en «Firmadas» (fila del sprint 32 en «Preguntas abiertas», que regenera
  `docs/decisions.md`) y, para C, la firma en `waivers` de `perf-baseline.json`.

### A. Exclusiones de protocolo (72 entradas de `exclusions.json`, 71 filas de `protocol.md`)

| Grupo | Entradas | Prefijos | Motivo resumido | Recomendación |
|---|---:|---|---|---|
| A1, no-op del servidor (P §6) | 7 | `k`, `z`, `I`, `BK`, `BR`, `Ai`, `HT` (todos C→S) | El servidor no hace nada con ellos (`GameClient.java:303-325, 2088, 2186-2192`); `HT` no tiene fila en el catálogo | Firmar |
| A2, conquista y prismas | 23 | S→C: `CA`, `CB`, `CD`, `CIJ`, `CIV`, `CP`, `CS`, `CW`, `Cb`, `Cp`, `aM`, `am`, `Wp`, `Ww`; C→S: `CB`, `CF`, `CI`, `CW`, `Cb`, `Wp`, `Ww`, `GA512`, `GA912` | El game no enseña prismas (`showPrismes` comentado, `GameClient.java:7366`) y D §3.20 no cuenta la conquista | Firmar. Si Pippop activa la conquista, se retiran y pasan a `falta` |
| A3, panel `w*` heredado de 1.34 | 13 | S→C: `w`, `bOC`, `bV`, `bn`; C→S: `wC`, `wG`, `wL`, `wa`, `wc`, `wg`, `wl`, `wmm`, `wn` | El loader 1.43.7 no manda `w*` salvo `wc` de la ruleta, que Demonis no abre | Firmar |
| A4, `X*` heredados | 17 | C→S: `XC`, `XE`, `XM`, `XN`, `XS`, `XT`, `XV`, `Xc`, `Xe`, `Xs`, `Xt`, `Xv`, `Xw`; S→C: `XE`, `XF`, `XR`, `Xr` | Bestiario antiguo, títulos, mercaderes y nombre; el loader no envía ningún `X*` | Firmar |
| A5, sueltas | 12 | S→C: `ZC`, `ÑJ`, `Ab`, `Ak`; C→S: `Ak`, `Aps`, `AEc`, `AEi`, `Om`, `Ou`, `OS`, `GA034` | Sin llamadas en el Java, llamada comentada, solo tras un comando de MJ, o el loader no los manda | Firmar |

Recomendación de conjunto: firmar las 72. Todas tienen cita del Java o del AS2 y ninguna llega en juego normal
(la prueba de resistencia de 30 minutos no vio ninguna).

### B. Los 67 `falta` P1 y P2 (pregunta 5 del sprint; T7 contó 68)

Propuesta: diferirlos con firma para que `pnpm parity` salga en 0 y pueda empezar la fase 0, con condiciones de
fase para los P1 que dejan al personaje bloqueado o quitan una función de uso diario.

| Hueco | Gravedad | Prefijos `falta` | N | Recomendación |
|---|---|---|---:|---|
| H15, menú de juego y cambio de personaje | P1 | `HS` S→C y C→S | 2 | Diferir; implementar antes de la fase 2 (D §3.20 lo marca «Necesario») |
| H04, olvidar hechizo en el Dopeul | P1 | `SF` S→C y C→S | 2 | Diferir; implementar antes de la fase 2 (el personaje queda bloqueado hasta reconectar) |
| H17, minijuego del PNJ de pago | P1 | `TC` S→C, `TV` C→S | 2 | Diferir; implementar antes de la fase 2 (mismo motivo) |
| H16, carteles, libros y pistas | P1 | `dCK` S→C, `dV` C→S | 2 | Diferir; implementar antes de la fase 3 |
| H21, mercantes | P1 | `EP`, `EQ` C→S; `Eq` S→C y C→S | 4 | Diferir; implementar antes de la fase 3 (hay HDV, pero los mercantes son de uso diario) |
| H18, lista de peleas y espectar | P1 | `fL` y `fD`, S→C y C→S | 4 | Diferir |
| H19, unirse a una pelea ajena | P1 | `GA903` C→S | 1 | Diferir |
| H20, opciones de pelea | P1 | `fN`, `fP`, `fH`, `fS` C→S; `Go` S→C | 5 | Diferir |
| H12, regalos de cuenta | P1 | `AG` C→S | 1 | Diferir |
| H24, gestos | P1 | `eU` C→S | 1 | Diferir |
| H34, caritas | P2 | `BS` C→S, `cS` S→C | 2 | Diferir |
| H30, herramientas de MJ | P2 | `BW`, `BYA`, `BYI`, `BaM` C→S; `BWK` S→C | 5 | Diferir |
| H37, casas, cercados y recaudadores del gremio | P2 | `gA`, `gU` S→C; `gF`, `gT`, `gf`, `gh`, `hG` C→S | 7 | Diferir |
| H38, objetos vivos | P2 | `Of`, `Os`, `Ox`, `Ol` C→S; `OCK` S→C | 5 | Diferir |
| H39, libro de artesanos | P2 | `EJ` S→C y C→S; `Ej` S→C; `EW` C→S | 4 | Diferir |
| H40, árbol de monturas y cercado | P2 | `Ew` S→C, `Ro` C→S | 2 | Diferir |
| H43, retos y casilla marcada | P2 | `Gd` y `Gf` C→S | 2 | Diferir. `Gf` S→C ya está implementado (T4.3) |
| H47, reinicio de características | P2 | `Apc`, `Apk` C→S | 2 | Diferir |
| H50, ir junto a la pareja | P2 | `FJ` C→S | 1 | Diferir |
| H51, acciones menores del mundo | P2 | `GA507`, `GA618`, `GA619`, `GA906`, `GA909`, `GP`, `GF`, `AR`, `eD` C→S; `GDE`, `AC`, `OrM`, `eUE` S→C | 13 | Diferir |
| **Total** | | P1 24, P2 43 | **67** | |

Los huecos P1 y P2 sin prefijo `falta` (H11, H22, H23, H25 a H29, H31 a H33, H35, H36, H41, H42, H44 a H46, H48,
H49, H52, H53) no necesitan firma: ya están en `docs/backlog.md` («Sprint 32: huecos de paridad»).

### C. Presupuesto de cambio de mapa (`waivers` de `perf-baseline.json`)

- Medida: p95 de 244,5 a 259 ms bajo xvfb y de 252 a 273 ms en pantalla real, frente a 250 ms. Línea base
  256,1 ms. De 100 a 120 ms son la escena; el resto, entre la llegada del `GDM` y el inicio de la escena, no se ha
  perfilado (pregunta 7).
- Recomendación: firmar la exención **hasta la medida en el PC de referencia del usuario**, sin subir el
  presupuesto. Si allí también pasa de 250 ms, perfilar antes de la fase 1 (ya está en `docs/backlog.md`,
  «Sprint 32, T6»). La diferencia (de 6 a 23 ms) no la nota un jugador; el riesgo es bajo.

### D. Criterios de salida

- Firmar la tabla del apartado 1 (C1 a C9) como condición para empezar la fase 0, y las condiciones de fase del
  apartado 3.
- Recomendación: firmar tal cual. C7 (importador con los ficheros reales) solo lo puede cumplir el usuario: basta
  con una importación correcta de su carpeta del Héroes Flash, revisando el informe del diálogo.

### E. Fecha

- Propuesta: la fase 0 empieza el día en que C1 a C9 estén en verde (como pronto, la semana siguiente a la firma
  y a la medida en Windows); la fase 1, 2 semanas después; la 2, 4 semanas después de la 1; y la 3, 4 semanas
  después de la 2. Con la firma en noviembre de 2026, la retirada caería hacia febrero de 2027.
- Fechas a rellenar por el usuario: inicio de la fase 0 [ ], fase 1 [ ], fase 2 [ ], fase 3 [ ].

### F. Pasos fuera del repo

- Las casillas E1 a E10 del apartado 2, una a una. Recomendación: aprobar E1 a E8 y E10; E9 (aviso del servidor
  al cliente Flash) solo si el usuario quiere tocar el servidor, en su propio sprint.

### Después de la firma (T7 paso 4)

Con A a F firmados: rellenar `signedBy`, añadir los diferidos del grupo B a `exclusions.json`, comprobar
`pnpm parity` (código 0) y el resto de comandos de C1 a C9 con su salida en `sprints/reports/sprint-32.md`, commit
`sprint-32: paridad final` y etiqueta `v1.0.0`.

### Firmas (28-oct-2026)

Firmante: davian, por delegación en Claude (decisión por heurística). Hecho nuevo que cambia D a F: el servidor
no tiene jugadores, así que no hay nadie a quien avisar ni configuración del Flash que conservar.

- **A.** Firmadas las 72 entradas tal como estaban.
- **B.** Firmados los 67 diferidos (`Diferido (P1|P2, H<nn>): ...` en `exclusions.json`). Sin jugadores, H15, H04,
  H17, H16 y H21 dejan de ser condición de fase: siguen en `docs/backlog.md` como los primeros P1 que implementar.
- **C.** Firmada la exención del cambio de mapa hasta medir en el PC de referencia (Windows); presupuesto sin cambiar.
- **D.** Firmados C1 a C9. C7 no aplica (nadie tiene datos del Héroes Flash que importar); el importador queda
  cubierto por sus tests.
- **E.** Sin convivencia: no hay jugadores que migrar. La fase 0 empieza con esta firma y no hay fases 1 y 2; la
  fase 3 (solo el cliente nuevo en la descarga pública) empieza cuando C4 y C6 se repitan en Windows (sprint 31,
  T9), sin fecha fija.
- **F.** Aprobados E1, E2, E4, E5 y E8, que se hacen juntos al publicar la primera versión `stable`; E7 se salta
  (no hay convivencia); E3, E6 y E10 (Discord y anuncio) quedan a criterio del usuario cuando haya comunidad; E9 no
  (no se toca el servidor).
