# Sprint 25, revisión final, ronda 1

Estado: HECHO. `pnpm check` en verde (328 ficheros, 2627 tests). Ejecutor: Sonnet 5.5. Fecha: 24-oct-2026.

## Qué se corrigió

1. **Compra al precio confirmado.** `HdvBuyIntent` lleva `price`; `hdvBuyIntent` rechaza con el motivo nuevo `changed`
   (`IntentFailure`) si el precio actual del lote no coincide, sin enviar `EHB`. `HdvWindow` manda `confirm.price`; si la
   respuesta es `changed`, el diálogo sigue abierto con el precio nuevo de la línea y el aviso «El precio ha cambiado.»
   (`panels.hdv.priceChanged`). Actualizados los llamadores (tests de game-core y UI, `tools/bot/e2e/sprint25-hdv.e2e.ts`, que solo
   compila: no se ha ejecutado contra Docker).
2. **Filtros tras ir al modo venta y volver.** `HdvWindow` acepta `initial: HdvSnapshot` y `onSnapshot` (borrador de filtros,
   categoría y modelo); `useHdvCriteria(initial)`. `HdvHost` guarda el último en un `useRef` y lo borra cuando el mercadillo se
   cierra de verdad (no durante el cambio de modo). Al montar con `ECK11` sin categoría, la ventana manda `hdvOpenType` y, cuando
   llega la `EHL` y el modelo sigue en ella, `hdvSelect`; mientras restaura no guarda nada.
3. **Resistencias 240 a 244.** Entrada 7 en `docs/server-issues.md` (lang: tierra, agua, aire, fuego, neutra; Java: fuego, neutra,
   tierra, agua, aire; rutas verificadas en `EffectConstant.java:131-135`, `Formulas.java:843` y `:869`, `Player.java:2873-2885`).
   Corregidos los comentarios de `packages/game-core/src/hdv/groups.ts` y la tabla de grupos y la trampa del sprint.
4. **Decisiones.** Sprint 25: preguntas 2 y 3 resueltas; añadidas la 5 (`ISTA` frente a `statsTemplate`, 1680 modelos, 19 %,
   pendiente de firma, impacto medio) y la 6 (etiqueta de resistencias). `docs/decisions.md` regenerado con
   `node sprints/_decisiones.cjs .`.
5. **Opcionales.** `formatDayMonth` formatea en UTC (cubetas diarias de `MarketStats`). Quitado `HdvGroup.label` (nadie lo usaba; la
   UI usa `panels.hdv.group.<id>`). Las 240 a 244 pasan a `range(240, 244)` (mismo orden).
   **Icono del 2475:** no es un fallo del cliente. `lang.items.I.u[2475]` da `t: 9`, `g: 48`; el frame `48` de
   `assets-out/items/9-64` es un gato enroscado en forma de anillo, y el resolutor recorta justo ese frame. Es el gráfico del lang.
6. **Backlog.** Cinco líneas nuevas en `docs/backlog.md` (HDV automático y panel de administrador; tienda de Rachet & B(l)ank y
   vendedores de piedras; mercaderes y tienda de jugador `ER4`/`ER6`; «Precio medio» en el modo venta; elegir lote al retirar).

## Tests nuevos

- game-core: `buy refuses a price that changed after EHm+` (`test/state/hdv.test.ts`).
- UI: `HdvWindow keeps the dialog open when the price changed` y `HdvWindow keeps filters after sell mode round trip`
  (`packages/ui/test/hdv/HdvWindow.test.tsx`).

## Capturas

Ninguna cambia: `pnpm exec playwright test --project=ui sprint25` pasa con los PNG aprobados sin regenerar.

## Comandos

```
cd client && pnpm exec biome check --write . && pnpm check
node sprints/_decisiones.cjs .
cd apps/desktop && pnpm exec electron-vite build && pnpm exec playwright test --project=ui sprint25
```
