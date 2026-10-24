# Sprint 26, T7: transición con el taller nativo

Estado: HECHO, con la captura `sprint26-fm-native` pendiente de aprobación del usuario. Ejecutor: SONNET (s26_t7). Fecha: 24-oct-2026.

## Entregables

| Ruta | Contenido |
|---|---|
| `packages/ui/src/panels/craft/CraftWindow.tsx` | Props opcionales `modern: { enabled } \| null` y `onModern`. Con `modern` presente, el pie enseña un botón `primary` «Taller moderno» entre «Vaciar» y «Fabricar»; deshabilitado, con el tooltip «Retira los componentes y detén la serie», si `enabled` es `false`. Sin `modern` la ventana no cambia. |
| `packages/ui/src/i18n/es.json` | `craft.modern`, `craft.modernLocked`. |
| `apps/desktop/src/renderer/panels/CraftHost.tsx` | Con `FmState`, el nativo solo se ve en `phase:"native"` y no durante un cierre en curso. `enabled` sale de `selectFmView(...).canModern` (la misma regla que aplica `fmToModern`). «Taller moderno» manda `fmToModern`. La «x», Esc y «Cerrar» mandan `fmClose` cuando existe `FmState` y `leaveExchange` si no. |
| `apps/desktop/src/renderer/panels/fmClosing.ts` | Estado de interfaz compartido: sesión cuyo taller se está cerrando a la espera del `EV` (`useFmClosing`, `closeFmWorkshop`, `clearFmClosing`). |
| `apps/desktop/src/renderer/panels/FmHost.tsx` | Usa `fmClosing` en lugar de su estado local; no lanza `fmRead` en la transición `native` a `opening`. |
| `packages/ui/test/panels/CraftWindow.test.tsx` | `CraftWindow shows modern button in fm native phase`, `CraftWindow modern button disabled with ingredients` y `CraftWindow has no modern button outside the fm workshop`. |
| `packages/ui/test/fm/FmWindow.test.tsx` | `FmWindow special components button sends fmToNative per canNative`. |
| `apps/desktop/test/renderer/panels/fmCraftHosts.test.tsx` | `fm and craft never visible together` (recorre `opening`, `ready`, `native` y de nuevo `opening` con los dos hosts montados) y dos de cierre: desde el nativo manda solo `EV` y desde el moderno `YFM|X|<sesión>` y `EV`. |
| `apps/desktop/e2e/visual/sprint26-fm.spec.ts` + `sprint26-fm.spec.ts-snapshots/sprint26-fm-native-ui-linux.png` | Segunda prueba: «Componentes especiales» en la réplica, `fm` desaparece, aparece `craft` con «Taller moderno» habilitado, captura. |

## Comportamiento

1. `phase:"native"`: se oculta `fm` y se ve `craft` con «Taller moderno». El botón llama a `fmToModern` (que manda `YFM|S` y pasa a `opening`; la ventana moderna vuelve con esqueleto).
2. Cerrar cualquiera de las dos ventanas llama a `fmClose`. Desde el nativo `fm.session` ya es `null` (el `fmToNative` mandó `YFM|X`), así que solo sale `EV`; desde la moderna sale `YFM|X|<sesión>` y `EV`.
3. Mientras exista `FmState`, `craft` no se abre solo con `ECK3`: lo decide `phase` (guardia de T6 ampliada con el cierre en curso).
4. Comprobado que «Componentes especiales» (T6) manda `fmToNative` y queda deshabilitado según `canNative`: faltaba el test, añadido.

## Problema encontrado y resuelto

`fmClose` deja `phase:"opening"` hasta el `EV`. Al cerrar desde el nativo, `FmHost` veía `native` a `opening` sin `closing` propio y habría mandado un `YFM|S` y enseñado el esqueleto de la moderna. Por eso el estado de cierre se movió a un módulo compartido por los dos hosts y `FmHost` ignora la transición `native` a `opening` (la vuelta por `fmToModern` ya manda su propio `S`).

## Comandos y salida

```
pnpm exec vitest run packages/ui/test/panels/CraftWindow.test.tsx   → 12 passed
pnpm exec vitest run packages/ui/test/fm                            → 12 passed
pnpm exec vitest run apps/desktop/test/renderer/panels              → 3 passed
pnpm check (en client/)                                             → Test Files 339 passed, Tests 2795 passed
cd apps/desktop && pnpm exec electron-vite build && pnpm exec playwright test --project=ui sprint26 --update-snapshots -g native
                                                                    → 1 passed, escribe la captura
pnpm exec playwright test --project=ui sprint26                     → 2 passed (1.3m), sin diferencias
pnpm exec playwright test --project=ui sprint24                     → 8 passed
```

## Captura (pendiente de aprobación del usuario)

`apps/desktop/e2e/visual/sprint26-fm.spec.ts-snapshots/sprint26-fm-native-ui-linux.png`: ventana «Taller · Mesa mágica» del sprint 24 (Zapateromago nivel 10, tres casillas) con «Taller moderno» en naranja `primary` a la izquierda de «Fabricar», que sale deshabilitado por la mesa vacía; la ventana moderna no se ve. Revisada con `Read`: el pie cabe sin recortes y no hay cambios en el resto del taller.

## Desviaciones y dudas

- La vuelta a la moderna («Taller moderno» a `fmToModern`) no está en la captura ni en el e2e visual: la réplica congela el reloj y el reducer rechaza el `S` por `tooFast` (menos de 250 ms desde el último). Queda cubierta por `fmCraftHosts.test.tsx` y por el e2e real de T8.
- El botón «Taller moderno» queda entre «Vaciar» y «Fabricar», no al borde izquierdo del pie: «a la izquierda de Fabricar» se cumple y «Vaciar» sigue agrupado con los controles de la mesa.
- La ventana `craft` (posición del sprint 24, x 240) tapa parte del chat en 1280×800, igual que antes de T7.
