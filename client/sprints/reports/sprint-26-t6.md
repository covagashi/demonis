# Sprint 26, T6: ventana del taller moderno de forjamagia

Estado: HECHO, con las cuatro capturas pendientes de aprobación del usuario. Ejecutor: OPUS (s26_t6). Fecha: 24-oct-2026.

## Entregables

| Ruta | Contenido |
|---|---|
| `packages/ui/src/panels/fm/FmWindow.tsx` | Ventana `fm` (960×610): historial y runas a la izquierda; objeto con ranuras Runa y Firma, «Fusionar una vez», «Fusionar todo» / «Detener (N)», nombre de la runa, tabla Min · Max · Efectos · Modif · Runa · Pa · Ra y pie a la derecha del centro; equipamientos, pods y kamas a la derecha. «Componentes especiales» en la cabecera. |
| `packages/ui/src/panels/fm/FmHistory.tsx` | Tarjetas del historial, la más reciente arriba (el selector las da en orden cronológico). |
| `packages/ui/src/panels/fm/FmWindow.module.css`, `index.ts` | Estilos solo con tokens; exportaciones (`FmWindow`, `FmHistory`, `formatModif`, `rarityOf`). |
| `packages/ui/src/components/Window/Window.tsx` (+ CSS) | Prop opcional `headerActions` (botones a la izquierda de cerrar). Sin ella, la ventana no cambia. |
| `packages/ui/src/i18n/es.json` | Claves `panels.fm.*` (las `fm.*` siguen siendo solo las del selector, que comprueba `texts.test.ts`). |
| `apps/desktop/src/renderer/panels/FmHost.tsx` | Monta la ventana si hay `FmState` con `phase !== "native"`; lanza `fmRead` al entrar en `opening`; la «x», `Esc` y «Cerrar» mandan `fmClose`. |
| `apps/desktop/src/renderer/session/fmDrivers.ts` | `attachFmDrivers(registry, clock)`: un `attachFmSeriesDriver` por sesión registrada, `setActive` al cambiar la sesión activa y `detach` al darla de baja. Se engancha en `main.tsx` con `sessionClock(boot)`. |
| `apps/desktop/src/renderer/session/registry.ts` | `ids()` (lista de sesiones, la usan los conductores). |
| `apps/desktop/src/renderer/panels/CraftHost.tsx` | Con `FmState` fuera de `native` no se pinta el taller nativo (adelanta el paso 3 de T7; sin ello la ventana `craft` del `ECK3` tapaba la moderna). |
| `packages/ui/test/fm/FmWindow.test.tsx` | Checks nombrados de T6 y cuatro extra. |
| `apps/desktop/test/renderer/fmDrivers.test.ts` | `fm drivers: one per session, active follows the registry, detached on removal`. |
| `apps/desktop/e2e/visual/sprint26-fm.spec.ts` + `sprint26-fm.spec.ts-snapshots/*-ui-linux.png` | Capturas `sprint26-fm-ready`, `sprint26-fm-series`, `sprint26-fm-history`, `sprint26-fm-uncertain`. |

## Comportamiento

- Clic en un equipamiento: `fmSelectObject`. Clic en una runa de la rejilla: `fmSelectRune` (el reducer fija su efecto, así que su fila se resalta). Clic en una fila: `fmSelectEffect`, nunca fusiona. Clic en una celda Runa/Pa/Ra: `fmSelectRune` con esa plantilla exacta, sin propagar a la fila. Clic en la ranura Firma: `fmSelectSignature` con el guid del selector o `null`.
- `Enter` con el foco en la ventana (al abrir, el foco va al cuerpo, no a un botón) manda `fmAttempt` si `canAttempt`; en una fila o un botón, `Enter` es suyo. `Esc` cierra a través del gestor de ventanas, que llama a `onClose` (`fmClose`).
- Estados: abriendo (esqueleto en tabla y rejillas, «Leyendo el taller»); sin objeto («Elige un equipamiento admisible»); sin equipamientos («No tienes equipamientos para este taller»); sin runa (botones deshabilitados con tooltip «Elige una runa»); intento en curso (botones bloqueados, indicador en «Fusionar una vez»); serie («Detener (N)» en `danger`, N = `seriesDone`); serie detenida (pie con el motivo: «Runa agotada», «Rechazado: …», «Selección cambiada», «Sin respuesta», etc.); rechazo (pie en franja `--c-danger` con el `notice`; en `refusedLocked`, botón «Volver a leer el taller»); incierto (velo sobre el centro con el aviso; solo «Cerrar» y la «x» siguen activos).
- La rejilla de runas solo enseña lo que publica el servidor (aviso de T8: una runa agotada desaparece de `runes`); si la runa elegida ya no está, los botones dicen «Runa agotada» y la ranura Runa queda vacía. Las celdas de la tabla sin existencias salen con «-» y deshabilitadas (`buildFmRows`); su nombre accesible sale de `FM_RUNES` si el servidor ya no la lista.

## Atajo `MERGE_RUNE`

No hay todavía un sistema de acciones de atajos al que registrar una acción sin tecla (llega en el sprint 30). Queda anotado en `docs/backlog.md`; `Enter` ya cubre «Fusionar una vez» en la ventana.

## Cambios pequeños fuera de la UI (con test)

1. `selectFmView`: cada entrada del historial lleva `runeTemplate` (`number | null`) para el icono de la tarjeta. Tests de `test/selectors/fm.test.ts` actualizados (`history lines for confirmed SC` y `history shows losses, bank source and refusals`).
2. Escenario `fixtures/scenarios/sprint26-fm.jsonl`: los tres registros `out` `YFM|C|…` pasan a tener el `t` del registro anterior (1207, 20019 y 40011). Motivo: la réplica consume los `out` sin esperar y mide la espera de cada `in` desde el último registro, así que un `out` con `t` 20000 se comía los 19 s de hueco y todo llegaba de golpe al abrir (medido: tres entradas de historial a los 3,4 s y el `uncertain` a los 32 s). Ahora el SC llega a los 20 s, el SN a los 40 s, el EC a los 40,4 s y el `uncertain` a los 70 s, como describía el informe de T4. `scenario sprint26-fm reduces to snapshot` sigue en verde sin tocar el snapshot.
3. `SessionRegistry.ids()` (nuevo método) y `Window.headerActions` (nueva prop opcional).

## Comandos y salida

```
pnpm exec vitest run packages/ui/test/fm          → Tests 11 passed (11)
pnpm exec vitest run apps/desktop/test/renderer/fmDrivers.test.ts → 1 passed
pnpm exec vitest run --project game-core packages/game-core/test/state/fm.test.ts packages/game-core/test/scenarios → 32 passed
pnpm check (en client/)                          → exit 0; Test Files 338 passed, Tests 2788 passed
cd apps/desktop && pnpm exec electron-vite build && pnpm exec playwright test --project=ui sprint26 --update-snapshots
                                                 → 1 passed (1.2m), escribe las 4 capturas
pnpm exec playwright test --project=ui sprint26   → 1 passed (1.3m), sin diferencias con las generadas
pnpm exec playwright test --project=ui sprint24-craft → 2 passed (el guardia de CraftHost no cambia el taller nativo)
```

Checks nombrados de T6 en `packages/ui/test/fm/FmWindow.test.tsx`, todos en verde: `FmWindow selects rune from tier cell`, `FmWindow row click does not attempt`, `FmWindow series button turns into stop`, `FmWindow uncertain leaves only close`, `FmWindow signature disabled under level 100`, `FmWindow history newest first`. Extra: `FmWindow enter merges once and escape closes`, `FmWindow shows the states without object, rune or equipment`, `FmWindow footer explains why the series stopped`, `formatModif signs and dashes`.

## Capturas (pendientes de aprobación del usuario)

En `apps/desktop/e2e/visual/sprint26-fm.spec.ts-snapshots/`:

| Captura | Momento del escenario | Qué enseña |
|---|---|---|
| `sprint26-fm-ready-ui-linux.png` | antes de 20 s | Cintobermuda del Campesino y Runa Cha elegidas; fila de suerte resaltada; celdas Runa (3) y Pa (2), Ra «-» |
| `sprint26-fm-series-ui-linux.png` | entre 20 y 40 s | Tarjeta SC; Runa Pa Cha y «Fusionar todo» pulsados: «Detener (0)» en rojo y el indicador en «Fusionar una vez» |
| `sprint26-fm-history-ui-linux.png` | tras 40,4 s | Tres tarjetas (EC, SN, SC, la más reciente arriba) con ganancias en verde y pérdidas en rojo; pie «Serie detenida · Runa agotada» |
| `sprint26-fm-uncertain-ui-linux.png` | 70 s | Velo con «Resultado sin confirmar», el aviso y «Cerrar»; resto deshabilitado; pie rojo con el aviso |

Revisadas una a una con `Read` frente a `forgemagie-moderne.png`. Arreglado tras la primera ronda: barra de desplazamiento horizontal en la rejilla de runas (relleno), letra pequeña en el historial y en la tabla (subida a `--fs-m`/`--fs-s`) y ventana que pisaba el borde del chat (x de 300 a 312).

### Diferencias aceptadas con la referencia

1. **Equipamientos dentro de la ventana.** En la referencia es un panel aparte a la derecha; la maqueta del sprint los pone como tercera columna de la misma ventana (192).
2. **Tamaños de la maqueta, no de la captura.** Runas de 32 en 5 columnas, equipamientos de 40 en 4 columnas, ranuras de 48 y filas de 48: en la referencia todo es mayor porque la captura es de 2560 px.
3. **Iconos de rareza y cantidad 1.** Los objetos comunes llevan el anillo blanco de rareza; `ItemSlot` no pinta la cantidad 1 que la referencia sí muestra (ya anotado en el backlog del sprint 24).
4. **Textos en español** y efectos de `lang/es` («+11 a la suerte» en lugar de «14 à la chance»); el pie de la referencia dice «Runes relues…», aquí «Runas leídas del inventario y del banco».
5. **Título de la ventana** «Forjamagia» en la cabecera de madera de `Window` (38) con el botón cerrar redondo, no la cabecera alta de la referencia; «Componentes especiales» va en la misma cabecera, a la izquierda del cerrar.
6. **Menos datos que la referencia**: el escenario tiene tres equipamientos y dos efectos; la tabla queda con espacio libre.
7. **Columna Modif con «-»** (ASCII) como pide el sprint; la referencia usa una raya corta.
8. **Ranura Runa vacía** cuando la runa elegida se agotó (captura `history`), mientras la línea de nombre sigue mostrando «Runa Pa Cha»; los botones dicen «Runa agotada» en su tooltip.

## Desviaciones y dudas

- La ventana no se abre ni se cierra sola por `ECK3`/`EV`: la decide `FmState` (igual que pide T7 para el nativo). Mientras `fmClose` espera el `EV` (deja `phase: "opening"`), `FmHost` recuerda que se está cerrando para no mandar otro `YFM|S` ni enseñar el esqueleto.
- El conductor de la serie se engancha en `main.tsx` para todas las sesiones del registro (réplica, `h1` y las de Héroes) y recibe `setActive` cuando cambia la activa; no se toca `HeroesHost`.
- En el historial, la entrada que genera un `uncertain` sale titulada «Rechazado» porque el selector trata todos los avisos como rechazos; anotado en el backlog (impacto bajo).
- El paso 3 de T7 (ocultar `craft` mientras exista `FmState` fuera de `native`) queda hecho aquí en `CraftHost`; T7 solo tiene que añadir el botón «Taller moderno» y el cierre común.

## Pendiente

- Aprobación de las cuatro capturas por el usuario (umbral 1 %).
