# Sprint 27, T6: ventana Logros

Estado: HECHO (capturas generadas en Linux, pendientes de aprobación del usuario). Ejecutor: `s27_t6` (SONNET).

## Qué se hizo

`packages/ui/src/panels/achievements/`:

- `AchievementsWindow.tsx` y su CSS: ventana de 880×660 con insignia de puntos, categorías con porcentaje, búsqueda
  (Enter u «OK», borrar), menú «Estado» con los 8 filtros en español, vista Síntesis (tarjeta de resumen y una tarjeta por
  categoría), vista de categoría (7 filas con estado, «Reclamar» solo en los terminados, estrella de seguidos y detalle),
  paginador, cofre en la cabecera con el número de reclamables y botón «Seguidos (n/3)».
- `AchievementDialogs.tsx`: `Dialog` de detalle (520×480: estado, descripción, objetivos con barra, recompensa, alcance y
  condiciones) y de cofre (480×440: casilla y «Recuperar» por fila, «Recuperar todo» con las marcadas, resumen del último lote).
- `PinnedAchievements.tsx`: panel flotante de 260 arriba a la derecha bajo `MapInfo`, un bloque por seguido, se oculta en
  combate, sin seguidos o si el usuario lo oculta con «Seguidos».
- `useRequest.ts`: una petición está «cargando» mientras su trozo de estado conserve la identidad que tenía al enviarla y
  pasa a error a los 5 s (`ACHIEVEMENTS_TIMEOUT_MS`).
- `art.ts`: rutas de arte y regla de icono de logro (`achievementIconPath` con la lista de `manifest.json`).
- Exportado desde `@dc/ui`; textos `panels.achievements.*` en `packages/ui/src/i18n/es.json`.

`apps/desktop/src/renderer/panels/AchievementsHost.tsx` (montado en `hudWindows` de `main.tsx`): abre la ventana con
`useWindowOpen("achievements")`; carga los seguidos con `pinnedStore` sobre `window.dc.store` (por servidor y personaje);
manda `achievementPinnedRefresh` al cargar, al abrir la ventana y cuando cambia `claimable`; lee `manifest.json` una vez
por base de assets para la lista de iconos. Todos los envíos van por `session.do`.

Estados: vacío («Ningún logro coincide»), cargando (esqueletos y controles deshabilitados), error a los 5 s con
«Reintentar», desactivado (`achievements.disabled`), normal y deshabilitado en combate («Reclamar» con tooltip «No
disponible en combate»; también en el cofre).

## Comandos y resultados

```
pnpm exec vitest run --project ui packages/ui/test/panels/AchievementsWindow.test.tsx   # 11 tests en verde
cd apps/desktop && pnpm exec electron-vite build
xvfb-run -a pnpm exec playwright test --project=ui sprint27-achievements --update-snapshots   # 4 passed
xvfb-run -a pnpm exec playwright test --project=ui sprint27-achievements                      # 4 passed (segunda pasada)
pnpm check    # biome, check-tokens, tsc, dependency-cruiser, knip, vitest: 348 ficheros, 2898 tests en verde
```

Tests nombrados (`packages/ui/test/panels/AchievementsWindow.test.tsx`): `AchievementsWindow renders categories with
percent`, `AchievementsWindow claim button only for completed`, `AchievementsWindow search sends query`,
`PinnedAchievements hides in fight`. Además: reclamar deshabilitado en combate, categoría y filtro y paginador, estrella y
tope de tres, detalle y cofre (incluida «Recuperar todo» con una casilla desmarcada), esqueleto, error a los 5 s con
reintento, vacío y desactivado.

## Capturas

`apps/desktop/e2e/visual/sprint27-achievements.spec.ts-snapshots/` (Linux, umbral 1 %), revisadas a ojo:

- `sprint27-achievements-synthesis-ui-linux.png`: Síntesis con la tarjeta de resumen (Progression, la categoría con más
  progreso) y siete tarjetas.
- `sprint27-achievements-category-ui-linux.png`: Progression con siete filas y seis «Reclamar».
- `sprint27-achievements-rewards-ui-linux.png`: cofre con las once recompensas del escenario sobre la lista.
- `sprint27-achievements-pinned-ui-linux.png` (extra): panel flotante con el logro 3 seguido.

Método: el arranque de Electron tarda más que todo el escenario (8,7 s) y la réplica no responde a los `BM*|.succes`, así
que la ventana vería siempre el último estado. Cada captura reproduce una copia recortada del escenario
`sprint27-achievements.jsonl` hecha en el propio spec (`derive`): hasta el `ZHA|L2` de Síntesis (3150 ms), hasta el de la
categoría 1 (4339 ms), esa más el `ZHA|R` movido tras ella, y esa más un `ZHA|P` añadido para el panel de seguidos. Los
paquetes son los grabados por T1. `window.__dcTest.intent` no hizo falta.

## Diferencias aceptadas frente a `succes.png` y a la maqueta

- Marco y fondo de la ventana, botones, pastillas y fuentes son los del sistema de diseño, no los del Flash. El fondo de las
  filas de categoría y de los campos sale de `--c-parch-*`.
- Los textos del servidor se ven tal cual (español en el Kotlin; el francés del escenario en nombres y descripciones).
- El campo de búsqueda es un `<input>` propio con lupa y no el `TextField` (que trae etiqueta encima y no encaja en la
  barra de 48).
- Las tarjetas miden 258×96 con separación 12 (la maqueta decía 112 y 16): con 112 las cuatro filas más la tarjeta ancha
  no caben en los 528 de alto útiles de la columna derecha de una ventana de 660. La tarjeta ancha mide 88.
- Una capa degradada oscura sobre la ilustración mantiene legible el título; el Flash lo resuelve con la propia ilustración.
- El cofre de la cabecera usa el icono de la categoría «tous» (`achievements/category-icons/tous.webp`): `coffre_recompenses.png`
  no existe en el RC. La insignia de puntos usa `commands/buttons/achievement.webp`.
- El número de reclamables va dentro del botón del cofre (56×28) y no a su lado.
- El botón «Seguidos (n/3)» muestra u oculta el panel flotante de seguidos; la maqueta no decía qué hacía.

## Desviaciones del contrato y decisiones

1. **Ilustraciones de tarjeta**: `achievements/artworks/<n>` no sigue el índice de categoría que decía el sprint. Es `1` el
   banner ancho y las categorías usan `2` Progression, `4` Donjons / Boss, `5` Monstres, `9` Méta-succès, `7` Métiers,
   `3` Exploration y `8` Demonis (comprobado a ojo contra `succes.png`). Tabla en `art.ts`.
2. **Icono de entradas de Síntesis**: `ZHA|L2` no trae categoría por entrada; en Síntesis se pasa `null` a
   `achievementIconPath` y, si no hay icono propio, no se pinta nada.
3. **Pendiente por identidad**: el estado «cargando» se decide por cambio de identidad del trozo de estado (cada paquete
   nuevo del reducer crea objetos nuevos). Al abrir la ventana con datos previos se enseñan mientras llega la respuesta,
   sin esqueleto.
4. **Refresco de seguidos**: con `ids` vacíos no se manda nada (la intención de T3 vaciaría `pinned`, y el panel ya filtra
   por `ids`). «Al recibir un `ZHA|N` nuevo» se aproxima con cambios de `claimable`: un `ZHA|N` con el mismo número no se
   distingue en el estado.
5. **Búsqueda y filtros**: cambiar de categoría conserva el filtro y la búsqueda vigentes.
6. **Limitación heredada de T3**: dos acciones sobre la lista en menos de 550 ms (por ejemplo, página y reclamar) se
   deduplican por la clave `ach.list`.
7. El cofre pide `.succes recompenses` al abrirse y muestra los datos anteriores mientras llegan los nuevos.

## Pendiente

- Aprobación del usuario de las cuatro capturas Linux; Windows y macOS cuando se trabaje en ellas.
- Sin captura de los estados de esqueleto, error y desactivado (cubiertos por tests de componente).
