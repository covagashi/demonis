# Sprint 33, T2: capturas en vivo con el mismo estado

Fecha: 29-oct-2026. Ejecutor: `s33_t2` (Sonnet). Estado: HECHO.

## Qué se hizo

- Proyecto Playwright `parity-live` (`apps/desktop/playwright.config.ts`), fuera de `ui` (`testIgnore` de `**/parity/**`), como `perf` y `soak`. Necesita el Docker de `server/`. Se lanza con `xvfb-run -a pnpm --filter @dc/desktop exec playwright test --project=parity-live`; `DC_PARITY_ONLY=hud,chat` limita las pantallas.
- `apps/desktop/e2e/parity/live.spec.ts` y `liveHarness.ts`: entran por la interfaz con `dctest1`/`Dcuno` (login, servidores, personajes, mundo), ponen la ventana a 1280x800, llevan al personaje al mapa del Flash con `TP` por la consola admin (`adminCommand`), abren la pantalla por el camino del jugador (botones del menú, menú «+», clic en el objeto y entrada del menú contextual) o por la intención equivalente, y guardan `fixtures/visual/parity/live/<id>.png` sin `toHaveScreenshot`. Para grupo, intercambio e invitación de gremio abren una segunda y una tercera ventana con `dctest2`/`Dcdos` y `dctest3`/`Dctres`.
- 43 PNG: los 47 ids de `pairs.json` (con los extras que añadió T1) menos 4 sin captura (ver «Sin captura»). Todos leídos con la herramienta Read (contactos de 3 a 6 imágenes y las sueltas): cada uno enseña la pantalla pedida, ninguno una pantalla de carga. Lista: login, nickname, servers, characters, create-character, hud, chat, characteristics, spells, jobs, inventory, quick-sets, dialog, shop, trade, storage, friends, guild, guild-rights, guild-invite, party, craft, house, mount, park, park-mount, zaap, world-map, hdv, encyclopedia, achievements, dual-class, prestige, gladiatrool, gladiatrool-partie, quests, options, heroes, frigost, fight-placement, fight-turn, fight-result, dialogs.
- Ganchos de prueba nuevos (solo con `NODE_ENV=test`, como los existentes): `sessionInfo(id).actors` en `window.__dcHeroes` (id, tipo, celda y plantilla de cada actor, para encontrar PNJ) y `window.__dcTest.interactiveCells()` (celdas con objeto interactivo del lang, con tipo, nombre y habilidades). Los pasa `WorldHost.tsx` (`live`).
- `docs/TESTING.md`: sección «Capturas en vivo para la comparación con el Flash (sprint 33, T2)».
- El mundo queda como estaba: al terminar se compara con la foto de `snapshotWorld` (`Dcuno`, `Dcdos`, `Dctres`: nivel, XP, kamas, objetos, banco, gremios, amigos, HDV, Frigost) y el test falla si algo cambió. Detalles abajo.

## Comandos ejecutados y salida resumida

```
$ pnpm --filter @dc/desktop exec electron-vite build                 # ok
$ xvfb-run -a npx playwright test --project=parity-live              # desde apps/desktop
  13 passed (4.6m)     # los dos «failed» de esa ejecución eran scripts temporales de exploración (zz-explore, zz-menu), ya borrados
$ du -sh fixtures/visual/parity/live                                  # 25M, 43 PNG
$ pnpm check                                                          # exit 0: 460 ficheros y 3718 tests en verde
```

La primera pasada de `pnpm check` dio 9 timeouts de 5 s (`GuildPanel`, etc.) con la máquina cargada por las otras tareas; repetida suelta pasó entera (exit 0).

Comprobación del mundo tras la ejecución completa: `Dcuno` en 8750 celda 506, energía 10000, vida 100 %, kamas 96 007 050; `Dcdos` en 10302 celda 32; `Dctres` en 10298 celda 314; cuentas `dctest*` sin cambios y contador de `accounts` en 25.

## Sin captura (con motivo)

| Id | Motivo |
|---|---|
| `queue` | Solo sale con jugadores esperando (tampoco hay captura del Flash). |
| `fm` | Hay que usar una Mesa mágica (habilidad 164) o un Yunque mágico con la habilidad del oficio; los oficios de forjamagia de `Dcuno` están a nivel 0 y sus habilidades salen deshabilitadas (`J?V:-`). No se encontró un mapa con Mesa mágica entre las salas de Amakna (76 mapas interiores revisados). Queda la captura de réplica de `pairs.json`. |
| `conquest` | El cliente no tiene panel de Conquista y Rastreo (no hay en `packages/ui` ni en `apps/desktop/src`); se anota para T4 como hueco por comprobar frente a `protocol.md`. |
| `mount-certificate` | Necesita un certificado de montura en la mochila; `Dcuno` no tiene ninguno y crearlo cambia el mundo. |

## Pantallas que no salen igual que en el Flash

- **Nivel y estado de `Dcuno`**: el Flash enseña nivel 11 en `characteristics` y `jobs` (la cuenta estaba reseteada); el Docker tiene a `Dcuno` en nivel 200 con oficios casi a cero. Los valores no son comparables; sí la estructura.
- **`hud`, `chat`, paneles de personaje**: mapa 6 (Amakna 4,0, 296 de celda elegida a ojo), no 10000 como dice el sprint (10000 es el (-66,-102)). El chat enseña «hola» una vez (antiflood); en el Flash, dos.
- **`trade`**: el Flash enseña el trueque con el PNJ Ronsha (`ER2`). El cliente no tiene intención para `ER2` (`npcTrade` solo se describe en `selectNpcActions`), así que se capturó el intercambio entre jugadores `Dcuno` y `Dcdos`.
- **`hdv`**: el cliente no abre el mercadillo desde el PNJ (las acciones 5 y 6 del lang `npc` quedan sin intención, `npcActions.ts`). La captura se hizo mandando `ER11` por el puente (`window.dc.net.send`), que es lo que manda el Flash; el resto es la ventana real. Mapa 4271 (Bonta, mercadillo de alquimistas).
- **`house`**: el Flash está en Astrub (6,-18); esa casa ya tiene dueño en el Docker. Se usó la casa 662 (mapa 7289, 3,-21, puerta en la celda 246, 4 000 000 de kamas), con la habilidad 97 por intención porque la puerta cae en el borde del lienzo y no se puede pulsar. No se compra.
- **`mount`, `park`, `park-mount`**: cercado público 8750 (-31,36) como el Flash. El cliente enseña el detalle de la montura dentro de la ventana del cercado; `mount` y `park-mount` son la misma ventana con la montura elegida. `Dcuno` tiene una montura equipada; el Flash dice «no tienes montura equipada».
- **`guild`**: el gremio `Jajajaja` ya existía de la captura del Flash (2 miembros). Se capturó desde `Dcuno` (el Flash, desde `Dcdos`).
- **`guild-invite`**: se capturó en la ventana de `Dctres` (el Flash, en `Dcdos`, que ya está en el gremio) y se rechazó.
- **`fight-placement`, `fight-turn`**: Astrub (5,-17), mapa 7429, un Piou Bleu (el comando `SPAWN 491,1,1;492,1,1` solo creó el primero). El Flash tiene dos Piou y el hechizo ya lanzado.
- **`fight-result`**: es una **derrota** (se sale de la pelea; el game cuenta la salida como derrota y quita 1000 de energía y casi toda la vida). El Flash enseña una victoria, que daría XP, kamas y botín y no se puede deshacer sin reiniciar el game. Después del resultado el test ejecuta `RES`, `ENERGIE 10000` y `LIFE 100`.
- **`dialogs`**: el Flash enseña un «¿Destruir 1 Mos Kitano?» de sí o no; el cliente pide primero la cantidad («Destruir Sombrero del Aventurero») y se cancela. El chat conserva las líneas de la derrota anterior.
- **`nickname`**: cuenta temporal `dctestnick` (se inserta en `accounts` y se borra, y el `AUTO_INCREMENT` se devuelve a 25).
- **`gladiatrool`**: pestaña «Mi partida» sin partida en curso; el Flash enseña la lista de Valeureuses. `gladiatrool-partie` es el mismo PNG (el cliente solo tiene «Mi partida» y «Misiones» sin partida).
- **`quick-sets`**: el cliente enseña los diez equipamientos rápidos como tira dentro del inventario (ratón sobre el primero); el Flash, un modo propio con PDV, PA y PM. No se crean equipamientos.
- **`quests`**: `Dcuno` no tiene misiones; ambos enseñan la lista vacía.
- **`frigost`, `heroes`, `achievements`, `encyclopedia`, `dual-class`**: referencia en `Demonis/docs/screenshots/`; mapa 20605 en Frigost y ventanas abiertas desde el menú «+» y el botón Héroes.
- **Peso**: los 43 PNG pesan **25 MB** (más de los 20 MB de aviso); comprimidos sin pérdida con `magick -strip` nivel 9 (de 26 a 25 MB). Si es problema, se pueden bajar a JPEG de calidad 90 (unos 5 MB) sin tocar el spec.

## Desviaciones y decisiones

- `lastConnection` del gremio cambia siempre que `Dcuno` o `Dcdos` entran (la fila de `guild_members`), así que `worldChanged` ve `social` distinto aunque no haya otro cambio. El spec compara `social` aparte, sin esa columna (`socialStable()`), y filtra la parte `social` de `changedParts`.
- `restoreWorld` no se usa: reiniciaría el contenedor del game (el encargo dice que no lo pare ni lo reinicie). Todo lo que tocan las capturas se deshace con `TP` y los comandos admin; la pelea se abandona antes de ganar.
- La salida de una pelea en el game de Demonis resta energía (1000) y deja al personaje casi sin vida; se restaura en el propio test. Anotado por si T3 repite peleas.
- Habilidades: el zaap es la 114 (la 44 es «Guardar la posición»); el horno se usa con la entrada de menú «Cocer pan». La entrada del cercado es «Acceder».
- Pregunta nueva del sprint (impacto `Bajo`, decidida): ¿se añade la captura de la derrota como `fight-result` en lugar de no tenerla? Decidido que sí, con la nota de arriba.
- `TODO` nuevos: ninguno.

## Dudas

- Si T4 quiere una victoria real para `fight-result`, habría que usar `restoreWorld` (reinicia el game) o hacer la comparación sobre una captura distinta.
- `fm` queda sin captura en vivo; si T4 la necesita, hay que subir los oficios de forjamagia de `Dcuno` con SQL (cambia el mundo) o encontrar una Mesa mágica.

## Para las tareas siguientes

- `pairs.json` es de T1 y no se ha tocado; los ids de `live/` coinciden con los suyos salvo `queue`, `fm`, `conquest` y `mount-certificate` (sin PNG). T1 puede rellenar `live` con `fixtures/visual/parity/live/<id>.png` para los 43 ids con captura (todos están ya en `pairs.json`).
- Hallazgos para la comparación (hueco, a clasificar en T3/T4):
  - El cliente no abre el mercadillo desde las acciones 5 y 6 del PNJ (`ER10`/`ER11`): solo cambia de modo con la ventana ya abierta.
  - El cliente no manda `ER2` (trueque con PNJ): `npcTrade` está descrito pero sin intención ni envío.
  - No hay panel de Conquista y Rastreo.
  - Las puertas de casa en el borde del lienzo no se pueden pulsar (la celda 246 del mapa 7289 cae en el límite del mapa dibujado).
- Interfaz de pruebas que dejo (solo `NODE_ENV=test`): `window.__dcHeroes.sessionInfo(id).actors` y `window.__dcTest.interactiveCells()`. Ejemplo de uso: `e2e/parity/live.spec.ts` (`npcId`, `clickObject`). El resto de ayudas están en `e2e/parity/liveHarness.ts` (`enterWorld`, `teleport`, `act`, `info`, `settle`, `saveShot`).
- Mapas útiles: 6 (Amakna 4,0), 32 (guardián del Kanojedo, PNJ 78), 7573 (Tek Abir, PNJ 464), 1674 (banquero, PNJ 100), 951 (zaap, celda 126), 8750 (cercado, celda 450), 2051 (todos los talleres; horno en la 167), 6875 (Foire du Trool), 4271 (mercadillo), 7429 (Astrub exterior), 10295 (Incarnam 0,3).

## Nota del orquestador

Los 43 PNG se redujeron a paleta de 256 colores sin tramado (`magick <f> -strip -colors 256 -dither None <f>`) antes
de integrar la rama: de 25 MB a unos 8 MB, sin pérdida que importe para una referencia funcional. Si se regeneran con
`parity-live`, hay que repetir la reducción antes de commitear.
