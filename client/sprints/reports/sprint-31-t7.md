# Sprint 31, T7: pantalla de recursos y aviso de actualización

Fecha: 28-oct-2026. Ejecutor: `s31_t7` (Sonnet). Estado: HECHO.

## Qué se hizo

- `apps/desktop/src/renderer/assets/`:
  - `AssetsScreen.tsx` (+ css): tarjeta de 520×280 sobre madera con título, texto de estado, `Gauge` de 480 con «1,2 GB de 1,5 GB · 14 MB/s · quedan 22 s»,
    ruta recortada por la izquierda, y «Pausar»/«Reanudar» (`secondary`), «Reintentar» (`primary`) y «Descargar» (`primary`, solo en `notify`).
    Estados: comprobando, descargando, en pausa, verificando, listo, sin conexión, `appTooOld`, `incompatible`, `noSpace` («Falta espacio: hacen falta N GB libres»)
    y error con la ruta que falló.
  - `AssetsGate.tsx` y `runGate.tsx`: conectan la pantalla con `window.dc.assets`. `main.tsx` espera a `runAssetsGate` antes de cargar ajustes, lang y sesión
    (sin recursos instalados no hay nada que pintar). Pasa al login 600 ms después de `ready`. Velocidad media de los últimos 10 s (`format.ts`: `pushSample`, `averageSpeed`).
  - `UpdateNotice.tsx` (+ css): tostada de 360×96 (`--z-toast`) abajo a la derecha. `auto` + `ready`: «Actualización X lista», «Reiniciar ahora»/«Más tarde»; con sesiones conectadas
    muestra cuántas y «Reiniciar ahora» abre un `Dialog` («Se cerrarán N sesiones de Héroes conectadas. ¿Reiniciar?»). `notify` + `available`: «Hay una versión nueva: X», «Descargar»/«Más tarde», sin `Dialog`.
  - `OfflineNotice.tsx`: «Sin conexión: usando recursos instalados» en el login cuando el estado es `offline` (con versión instalada la pantalla de recursos no sale).
  - `source.ts`, `useSource.ts`: interfaces `AssetsSource`/`UpdatesSource` (reflejan `window.dc.assets` y `window.dc.updates?.`) y estados fijos de demostración.
- `AppShell` admite `notices` (se pinta dentro del lienzo, sobre cualquier pantalla). `Gauge` admite `text` (texto completo de la barra; los demás usos no cambian).
- `session/boot.ts`: `?assetsDemo=` y `?updateDemo=` (solo con `test=1`, es decir `NODE_ENV=test`) para las capturas.
- i18n: 41 claves `assets.*` y `update.*` en `es.json` y `fr.json` (fr al 100 %).
- `e2e/visual/sprint31-assets.spec.ts` y 4 capturas.

## Comandos y salida

```
pnpm exec vitest run --project desktop apps/desktop/test/renderer/assets -> 2 ficheros, 13 tests en verde
pnpm --filter @dc/desktop exec electron-vite build -> verde
cd apps/desktop && NODE_ENV=test xvfb-run -a pnpm exec playwright test --project=ui sprint31 --update-snapshots
  -> 4 capturas nuevas de T7 en verde; 1 fallo ajeno: e2e/sprint31-t1.spec.ts (second instance focuses existing window)
pnpm check -> exit 0 (438 ficheros, 3577 tests), tras `git merge main` (ya estaba al día)
```

Tests con los nombres exactos: `AssetsScreen shows bytes and speed`, `AssetsScreen pause and resume`, `AssetsScreen noSpace message`,
`UpdateNotice asks confirmation with connected sessions`, `UpdateNotice notify mode offers download`. Extra: error con ruta, `appTooOld` solo ofrece «Descargar» en `notify`,
paso al login a los 600 ms, `needsAssetsScreen`, formato de tamaños y tiempos, media de 10 s, reinicio inmediato sin sesiones, aviso oculto con `dismissed`, `disabled` o sin puente.

## Capturas (revisadas con Read)

En `apps/desktop/e2e/visual/sprint31-assets.spec.ts-snapshots/`, con el sufijo `-ui-linux` que usa el proyecto (igual que las del sprint 30):

- `sprint31-assets-downloading-ui-linux.png`: tarjeta centrada de pergamino sobre madera; título «Recursos del juego», «Descargando los recursos…», barra azul al 80 % con
  «1,2 GB de 1,5 GB · 14 MB/s · quedan 22 s», ruta `maps/0/1234/.../tile_00871.webp` en gris y botón «Pausar». Todo legible y sin desbordes.
- `sprint31-assets-error-ui-linux.png`: igual, con «No se pudo descargar un recurso» en rojo, barra al 40 % («614 MB de 1,5 GB»), la ruta que falló y «Reintentar» naranja.
- `sprint31-update-ui-linux.png`: login con la tostada abajo a la derecha: «Actualización 1.3.0 lista», «Reiniciar ahora» (primario) y «Más tarde» (fantasma).
- `sprint31-update-notify-ui-linux.png`: igual con «Hay una versión nueva: 1.3.0», «Descargar» y «Más tarde».

Las de `-win32` y `-darwin` se generan en T9.

## Desviaciones y decisiones

- No hay maqueta aprobada de estas pantallas en `docs/maquetas`: se siguió el sistema de diseño y el marco de madera y pergamino de las pantallas previas (sprint 15), sin la rueda dentada ni la pestaña de título.
- La pantalla de recursos solo sale **sin versión instalada** (`installedVersion === null` y estado distinto de `ready`). Con versión instalada la app abre sin ella, también en `appTooOld`, `incompatible` o error de una versión nueva: se juega con lo instalado y, en `appTooOld`, el aviso de actualización de T5 hace de guía. Es la opción conservadora (regla 7 del sprint).
- La pantalla corre antes de cargar los ajustes, así que va en el idioma por defecto (`es`). El idioma guardado entra cuando arranca el resto.
- La cantidad de `noSpace` se calcula en el renderer con la regla 4 (pendiente + 10 % + 200 MB) a partir de `progress.totalBytes`, porque `AssetStatus` no trae los bytes necesarios.
- «Aplicar ahora» (`apply()` de T3, `pendingApply`) no tiene botón en esta tarea: la maqueta no lo recoge y la versión pendiente se activa en el siguiente arranque.
- Las demostraciones fijas (`?assetsDemo=`, `?updateDemo=`) viven en código de producción pero solo se leen con `NODE_ENV=test`, como `installHeroesDemo`.
- Con `Dialog` en `tone="danger"`, `Enter` no confirma el reinicio (solo el botón).
- La tostada se solapa en el login con el borde izquierdo de la pastilla de servidor (abajo a la derecha del marco). Se mantiene la posición de la maqueta del sprint; sin impacto funcional.
- `e2e/sprint31-t1.spec.ts` (T1) falla al ejecutar `playwright test sprint31` en este entorno (segunda instancia); no se toca, no es de T7. Se repite suelto en T8 o en el cierre.

## Dudas

Ninguna abierta.

## Para las tareas siguientes

- T8: la pantalla de recursos aparece con `[data-screen="assets"]` y `data-state=<AssetState>` (`downloading`, `error`, `noSpace`...); botones por nombre: «Pausar», «Reanudar», «Reintentar», «Descargar».
  Tras `ready` pasa al login a los 600 ms. La tostada de actualización es `role="status"` con `data-update-mode`; botones «Reiniciar ahora», «Descargar», «Más tarde».
- T9: capturas `-win32` y `-darwin` con el mismo spec (`sprint31-assets.spec.ts`).
- Interfaces: `AssetsSource`, `UpdatesSource`, `AssetsGate`, `runAssetsGate`, `UpdateNotice`, `AppShell.notices`, `Gauge.text`.
