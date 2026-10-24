# Sprint 27, T7: ventana Enciclopedia

Estado: HECHO (ejecutor SONNET). Capturas generadas en Linux, pendientes de aprobación del usuario.

## Qué se hizo

- `packages/ui/src/panels/encyclopedia/`:
  - `EncyclopediaWindow.tsx`: `<Window id="encyclopedia">` de 880×660 con las pestañas Bestiario,
    Equipos, Consumibles, Recursos y Cosméticos. Guarda el estado del Bestiario al cambiar de pestaña.
  - `BestiaryTab.tsx`: filtros (nombre 300, región/zona/familia 280, nivel mín. y máx. 70, «Borrar» 90),
    fila de tipo (Todos, Jefe, Archimonstruo, Otro monstruo), contador «n / 1440 monstruos», lista de 9
    filas de 40 con rango `min–max` y paginador. Usa `filterBestiary` y `paginate` de T5.
  - `MonsterSheet.tsx`: retrato 100×110 (o inicial del nombre si no hay retrato o falla la carga),
    nombre, línea «Jefe · #4159 · GFX 2630», «Grado g / G · Nivel n» con flechas, pestañas Estadísticas,
    Resistencias, Drops y Localización. Etiquetas en español por icono (tabla del sprint), rejilla de 3
    columnas con icono de 24. Drops en dos secciones, «Botín clásico» y «SmartLoot» (esta con chips de
    `context`: Activo, Multiplicador, Prospección, Pity); fila con icono, nombre, tasa en %, PP y cantidad.
    Un clic en un objeto abre la pestaña de su categoría con él elegido.
  - `ItemsTab.tsx`: lista paginada de 9 (icono, nombre, nivel), filtros de nombre y nivel, ficha con icono
    de 64, tipo, nivel, efectos de plantilla (`describeItemEffects`) y «Lo sueltan» (desde `sources.json`,
    ordenado por tasa); un clic en un monstruo abre su ficha en Bestiario sin filtros y en su página.
  - `data.ts`: `createEncyclopediaData(loadJson)` (cargador del bestiario de T5 más `items.json` y
    `sources.json`, cada uno con caché que no guarda los fallos). `useAsync.ts`, `parts.tsx`, `format.ts`.
- Nada se carga por adelantado: solo `bestiary/index.json` al abrir, la ficha del monstruo elegido (LRU de
  64 de T5) y los dos ficheros de objetos al usar una pestaña de objetos o seguir un drop.
- Host `apps/desktop/src/renderer/panels/EncyclopediaHost.tsx`, montado en `main.tsx`
  (`useWindowOpen("encyclopedia")`, cierre con `setWindowOpen("encyclopedia", false)`). `demonisJsonLoader`
  pide `<assetsBaseUrl>demonis/<ruta>`; los iconos de objeto salen de `useItemIconResolver` (sprint 21).
- Estados: cargando (esqueleto, `role="status"`), vacío «Ningún monstruo coincide» (y «Ningún objeto
  coincide»), error «No se pudo cargar el bestiario» con «Reintentar» (también para la ficha y la lista de
  objetos), sin retrato (inicial) y normal. Los `null` de T4 se muestran «?» (nivel y estadísticas) y «-»
  (tasas), nunca 0.
- Textos en `packages/ui/src/i18n/es.json` (`panels.encyclopedia.*`); exportes en `packages/ui/src/index.ts`.

## Tests

`packages/ui/test/panels/EncyclopediaWindow.test.tsx` (8 tests): los cuatro nombrados
(`EncyclopediaWindow filters by type and level`, `EncyclopediaWindow grade arrows change stats`,
`EncyclopediaWindow splits classic and smartloot drops`, `EncyclopediaWindow item source opens monster`)
más vacío, error con «Reintentar», esqueleto con inicial sin retrato y filtro de objetos.

```
pnpm exec vitest run --project ui test/panels/EncyclopediaWindow
 ✓ |ui| test/panels/EncyclopediaWindow.test.tsx (8 tests)
pnpm check   # verde: 348 ficheros de test, 2895 tests
```

## Capturas

Spec `apps/desktop/e2e/visual/sprint27-encyclopedia.spec.ts` (escenario `sprint27-achievements.jsonl`,
la ventana se abre con el menú «+» y «Enciclopedia», datos reales de `assets-out/demonis/`):

- `sprint27-bestiary-boss-ui-linux.png`: Jefe, 78 / 1440 monstruos, página 3 / 9, Glourséleste (4159).
- `sprint27-bestiary-drops-ui-linux.png`: la misma ficha en Drops.
- `sprint27-encyclopedia-items-ui-linux.png`: clic en «Queue de Glourséleste»; pestaña Recursos con la
  ficha del objeto y «Lo sueltan».

Carpeta `apps/desktop/e2e/visual/sprint27-encyclopedia.spec.ts-snapshots/`.

```
pnpm exec electron-vite build
xvfb-run -a pnpm exec playwright test --project=ui sprint27-encyclopedia --update-snapshots   # escribe
xvfb-run -a pnpm exec playwright test --project=ui sprint27-encyclopedia                      # 1 passed
```

Nota de método: con `--update-snapshots` Playwright no reescribe una captura cuya diferencia queda bajo
el umbral del 1 %; tras un cambio de CSS pequeño hay que borrar las PNG antes de regenerar.

## Diferencias aceptadas frente a `encyclopedie.png`

- Texto en español en lugar de francés; tipografía del sistema de diseño (Verdana) y botones con el
  naranja `--c-accent` del sistema, sin los iconos del Flash.
- Ventana 880×660 sobre el mundo del cliente nuevo; sin la columna de chat del Flash.
- La flecha de grado anterior se ve atenuada en el grado 1 (el Flash la oculta); la siguiente, activa.
- Los campos de nivel mín. y máx. son `<input type="number">` con las mismas medidas de la maqueta (70) y
  no `NumberInput`: este tiene dos botones de 32 y un campo de 88, que no caben en 70.
- Contador «78 / 1440 monstruos» sin separador de miles, igual que la captura.
- Los iconos de estadística son los WebP del pipeline (T4), con el mismo dibujo.
- El valor de XP base se muestra con espacio fino de miles (`40 000 000`); el Flash lo pega.

## Desviaciones y dudas

1. `EncyclopediaWindow` no recibe `sessionId` ni nivel del personaje: el sprint lo mencionaba solo «para
   el nivel del personaje en los filtros» y la maqueta de T7 no define ningún control que lo use. Queda
   sin implementar; no hay tarea de backlog abierta por ello.
2. El runtime recibe la fábrica `createEncyclopediaData(loadJson)` en lugar de llamar a `@dc/assets-runtime`
   (las capas de T5: game-core no importa assets-runtime); el host de `apps/desktop` aporta `fetch`.
3. La correspondencia de supertipos a pestañas es la INFERIDA del sprint (viene hecha en `items.json`).
4. `es.json` e `index.ts` de `@dc/ui` son ficheros compartidos con T6: solo se añadieron claves y exportes
   al final; si T6 también añade al final habrá un conflicto trivial de merge.
