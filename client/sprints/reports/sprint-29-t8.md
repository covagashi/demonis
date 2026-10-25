# Sprint 29, T8: superposiciones del mundo (barras de borde y logo de archimonstruo)

Ejecutor: `s29_t8` (Opus). Estado: HECHA. Rama `worktree-agent-a9305f7fa1b7864d3` (hash en la respuesta del ejecutor).

## Qué se hizo

- **Contrato C7 (ampliación):** `WorldModel` gana `edges?: readonly WorldEdge[]` y `markers?: readonly WorldMarker[]`
  (opcionales: ausente = ninguno, para no tocar los modelos literales de los tests anteriores), tipos `WorldEdge`,
  `WorldEdgeDir` y `WorldMarker` en `packages/game-core/src/world/types.ts`, y dos diffs nuevos, `overlay.edges` y
  `overlay.markers` (lista completa), detrás de los de actores y antes de los de pelea. `selectWorldModel` los saca de
  `selectEdgeOverlay` y `selectArchimonsterMarkers` (T3) y reutiliza los arrays si no cambian (estabilidad del modelo).
  Tras un `map.replaced` solo van si el mapa nuevo ya trae alguno. Anotado en `docs/CONTRACTS.md` C7 y en
  `packages/world/README.md` §17.
- **Renderer** (`packages/world/src/overlays/`):
  - `edges.ts` (`EdgeOverlay`): una franja de 24 unidades por borde con salida dentro del rectángulo de la máscara,
    color `edgeColor` al 25 % y al 45 % con el puntero encima (de la franja o de uno de sus soles); soles de 28 unidades
    dibujados con `Graphics` (disco verde, anillo y ocho rayos amarillos y verdes, achatados, como los de
    `frigost.png`). No hay imagen del sol en `retroclient/demonis/` ni en `assets-out/demonis/ui`.
  - `archimonster.ts` (`ArchimonsterMarkers`): sprite del logo sobre la cabeza del actor (`ActorLayer.headOf`, la
    base de su etiqueta), recolocado en cada fotograma después de los actores, oculto en pelea y borrado cuando
    `markers` ya no lo incluye.
  - Los dos contenedores van al fondo de la capa `overlay` (índices 0 y 1): encima de los actores, debajo de nombres,
    burbujas, números y marcas de pelea.
  - `WorldView`: guarda `edges` y `markers` como guarda la pelea; `showSession` los toma del modelo, `map.replaced` y
    la entrada en pelea los vacían, y en pelea todo queda oculto y sin clic. `pick` añade `edge`; `WorldInput` emite
    `edgeClick { dir }` antes que `actorClick`, `objectClick` o `cellClick` (sin `cellClick`) y da al borde el hover y el
    cursor `pointer`. `debug.overlays()` describe lo pintado (y `window.__dcTest.overlays()` en modo de pruebas).
  - Opciones nuevas de `WorldViewOptions`: `edgeColor` (el renderer no lee CSS; `WorldHost` le pasa `--c-accent-soft`
    leído del documento, por defecto `0xf29d38`) y `archimonsterUrl` (se carga con `Assets.load` una vez por vista, al
    primer `markers` no vacío).
- **App:** `WorldInput` (desktop) convierte `edgeClick` con el izquierdo en `session.do({ type: "edgeGo", dir })`.
- **Asset (ampliación de C6):** la etapa `shapes-demonis` gana `DEMONIS_RESIZED` (`archimonstre.png` a 96 px de alto) y
  `demonisImageWebp`. Ejecutada de verdad:

  ```
  pnpm pipeline shapes-demonis --rc .../Demonis/03-retro/resources/app/retroclient --cache /tmp/s29_t8-pipeline-cache --only demonis/archimonstre.png
  shapes-demonis: 1 imágenes, 0 retratos en 0 páginas, 0 svg, 0 logros, 0 errores, 0 avisos (0 sin explicar), 0 s
  magick identify assets-out/demonis/archimonstre.webp
  assets-out/demonis/archimonstre.webp WEBP 73x96 73x96+0+0 8-bit sRGB 5500B
  ```

  Antes había un `archimonstre.webp` de 1095x1437 (128 KB, del sprint 07, sin uso en el código). Se usó una caché aparte
  para no dejar en la compartida un `sources.json` de un solo fichero; el `_build/shapes-summary.txt` que la ejecución
  con `--only` reescribió se restauró con los resúmenes de la caché compartida.

## Desviaciones y decisiones (en `docs/decisions.md`, sprint 29, preguntas 7 a 9)

1. **Un sol por borde, no por celda, y sin repintar los del mapa.** Las celdas del `YEM` de 7411 (22, 376, 456, 247)
   son celdas trigger que ya pintan su sol en el mapa (gfx 1030, `isTrigger`): la primera versión, con un sol por
   celda, los duplicaba encima. Y el `YEM` de 20605 trae 17 celdas en `bas` y una decena en `droite`: un sol por celda
   llenaba los bordes de soles que la captura del Flash no tiene. Regla aplicada: las celdas trigger reciben el clic
   pero no se repintan; si ningún celda del borde es trigger, un único sol dibujado en su celda central.
2. **Logo a 32 unidades de alto** (la imagen de 96 px queda a densidad 3), con el pie 2 unidades sobre la base de la
   etiqueta del actor. Sale por encima de los objetos que tapen al grupo (está en `overlay`, como los nombres).
3. **La barra gana el clic con los dos botones**, también a un actor en la celda del borde (está dibujada encima); el
   derecho no hace nada en la app.
4. **Capturas en 7411 por réplica con escenarios derivados:** `fixtures/scenarios/sprint29-edges-7411.jsonl` es
   `map-7411.jsonl` más el `YEM|7411|bas:456,droite:376,gauche:247,haut:22` de `golden/demonis/nav-edges.jsonl` tras el
   `GDK`; `sprint29-archimonster-7411.jsonl` es `map-7411.jsonl` más los grupos -4, -5 y -6 y el `YAM|-6,-5` de
   `golden/demonis/archimonster.jsonl` (celdas 222, 373 y 398, elegidas para que los grupos se vean). No se usó
   `sprint29-frigost.jsonl` para la captura del logo: el mapa 20605 sale hoy mal dibujado en réplica (nombre «null»,
   sin el fondo nevado de `frigost.png`, piezas que no son de Frigost), que es trabajo de T11; una captura sobre él
   cambiaría con su arreglo. Ese escenario se usa en un tercer test sin captura: el grupo -1 de `YAM|-1` camina
   (`GA0;1;-1;afAdf2`) y su logo sigue visible; cada borde de su `YEM` lleva como mucho un sol dibujado.
5. `selectArchimonsterMarkers` devuelve un array nuevo en cada llamada: `selectWorldModel` compara por valores y
   reutiliza el anterior para no romper la estabilidad del modelo.
6. Test ajustado por un cambio intencionado: `apps/desktop/test/WorldInput.test.ts` («dispose removes the
   subscriptions») cuenta 7 suscripciones (se añade `edgeClick`).

## Comparación con `frigost.png`

En la captura del Flash los soles del borde son los del propio mapa y no se ve ninguna franja (la barra de Demonis
debe de aparecer solo al pasar el ratón, o es tan tenue que no se distingue en esa captura). Nuestro sol dibujado copia
su forma y colores (disco verde, anillo amarillo, ocho rayos alternos, achatado a la mitad). Las franjas al 25 % se
mantienen como dice el sprint; si el usuario las quiere solo con el puntero encima, es cambiar `EDGE_ALPHA` a 0.

## Checks nombrados

- `edge overlay click emits edgeClick not cellClick` (`packages/world/test/overlays.test.ts`, sin GPU con el árbol de
  escena de `MapRenderer` del mapa 7411): verde. El fichero tiene además el árbol de escena de franjas y soles, el sol
  único en la celda central de un borde sin trigger, el hover al 45 %, la ocultación y el logo (sobre la cabeza, sigue
  al actor, se oculta en pelea, desaparece de `markers`).
- `packages/game-core/test/selectors/worldOverlays.test.ts`: `edges` del `YEM` del mapa actual y su diff, `YEM`
  tardío de otro mapa sin diff, `markers` por `YAM` con arrays estables, pelea que los vacía, mapa nuevo sin los
  anteriores.
- `tools/pipeline/test/unit/demonis-images.test.ts`: `archimonstre.png` a 73x96 y el resto sin reducir.
- `apps/desktop/test/WorldInput.test.ts`: `edgeClick` izquierdo = `edgeGo`; derecho o sin `dir`, nada.

## Capturas

`cd client/apps/desktop && pnpm exec electron-vite build && xvfb-run -a pnpm exec playwright test --project=ui sprint29-world --update-snapshots`
(con las PNG borradas antes) y después sin `--update-snapshots`: 3 de 3 en verde.

- `apps/desktop/e2e/visual/sprint29-world-overlays.spec.ts-snapshots/sprint29-edges-ui-linux.png`: mapa 7411, cuatro
  franjas naranjas al 25 % sobre los cuatro soles del mapa, la derecha al 45 % con el puntero sobre su sol.
- `apps/desktop/e2e/visual/sprint29-world-overlays.spec.ts-snapshots/sprint29-archimonster-ui-linux.png`: mapa 7411,
  logo sobre los grupos -5 y -6; el -4 (no marcado) sin logo.

Solo Linux (`-linux`); las otras plataformas se generan cuando se trabaje en ellas.

Otras capturas: `playwright test --project=ui e2e/visual e2e/world-host.spec.ts` dio 75 en verde y 13 en rojo. Los 11
de `fightHud` (3), `heroes: compositions section`, `hud` (3) y `world-host` (4) fallan igual en un árbol limpio de
`71608ed8` (sin T8, mismo comando, 11 en rojo): las diferencias están en el chat, el menú del banner y la barra de
hechizos, no en el mapa. Los otros dos (`sprint21: jobs panel` y `sprint27: achievements pinned panel`) fueron
tiempos de espera con la máquina cargada y pasan solos (5 de 5). Las capturas de mapas sin `YEM` no cambian.

## Comprobaciones

- `pnpm check` en `client/`: verde (biome, tokens, `tsc`, dependency-cruiser, knip y vitest: 379 ficheros, 3219
  tests). No reescribió `golden.test.ts.snap`.

## Pendiente

- Aprobación de las dos capturas por el usuario.
- T11: el mapa 20605 en réplica no se parece a `frigost.png`; cuando se arregle, conviene una captura de Frigost con
  sus barras y el logo del grupo -1.
- T12 (e2e contra Demonis): clic en una franja y comprobar el `YED|<dir>` y el cambio de mapa.
