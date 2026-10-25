# Sprint 29, T10: ventana Gladiatrool

Fecha: 25-oct-2026. Ejecutor: `s29_t10` (Opus). Estado: HECHO (pendiente de la revisión OPUS de la tarea y de la aprobación de las capturas).

No hay maqueta aprobada de Gladiatrool en `docs/maquetas/README.md`: manda la maqueta de texto de T10 y el sistema de diseño.

## Qué se hizo

- `GladiatroolWindow` (`packages/ui/src/panels/gladiatrool/`), ventana de 900×640, presentacional sobre `selectGladiatrool(state)`:
  - Cartera de 56: Gladiatones, Medallas antiguas, Medallas valerosas y, con partida, Monedas de la partida (`run.coins`, con «+N sin confirmar» en gris si `unconfirmedGains > 0`); a la derecha, la encarnación (nombre de clase del lang) y las entradas gratis.
  - Pestañas de 140×36: «Mi partida», «Tienda» (solo con `run.phase === "SHOP"`), «Misiones» y «Recompensas» (solo con `rewardShop`). Si la pestaña elegida desaparece, se vuelve a «Mi partida».
  - «Mi partida»: sin partida, tarjeta con «Lanzar una partida» (`start`, habilitado con `canStart`) y el motivo si no; con partida, «Sala N / 10», fase en español (Preparada, Combate, Tienda, Completada, Perdida, Abandonada, Salida), 4 huecos y el pasivo en tarjetas de 120×140 (familia, grado, nivel y reventa de `actions.resale`), los 15 hechizos con icono, rango y «mejor elemento», «Sala siguiente» (`next`, solo en Tienda) y «Abandonar» (`gladiaExit`, con diálogo de confirmación). Con la partida terminada (COMPLETE, LOST, ABANDONED, EXITED) se muestra además la tarjeta de lanzar.
  - «Tienda»: subpestañas Características / Hechizos / Pasivo (por `tonic.kind`, con su recuento), rejilla de 2 columnas y 3 filas de ofertas de 268×120 con paginación; cada oferta con nombre, grado y nivel, efectos (`stats` con `lang.effects`, disparadores 2161 a 2166, hechizo de EVOLUTIO/MUTATIO), precio y «Comprar». A la derecha, «Relanzar (N monedas)» (`reroll`, precio de `actions.reroll`) y la lista de tus tónicos con «Vender (N)» (`sell`) y «Fusionar con…» (`merge`, solo con un tónico idéntico de nivel I o II).
  - «Comprar» elige hueco (`buySlot`, `GladiaEngine.java:112-137`): características al hueco del idéntico de nivel I/II (el servidor fusiona solo) o al primer hueco libre; hechizo, hueco 0; pasivo, -1 si está libre. Sin hueco abre «Sustituir» con los 4 huecos (o el pasivo) y manda `replace` con el hueco elegido.
  - «Misiones»: tarjetas Maratón (`marathon`), Los Doce (`twelve`) y Sacheur (`sacheur`) con estado, objetivos (`incarnation:N` con el nombre de clase, `monster:N` con nombre y `counts`/`quotas`), hechos tachados en verde, progreso y caducidad (`expiresAt` en fecha local). Sin aceptar, una línea de ayuda.
  - «Recompensas»: dos listas, `rewards` (Medallas valerosas, acción `reward`) y `legacyRewards` (Gladiatones o medallas antiguas según `currency`, acción `wallet`), con icono, nombre del lang si existe, precio, motivo si no está disponible y «Canjear» (inactivo sin saldo).
- Estados: sin vista (esqueleto con `aria-busy`), normal, esperando confirmación (velo sobre el cuerpo con «Confirmando con el servidor…», todos los botones y pestañas inactivos salvo cerrar; a los 15 s del `sentAt`, con el reloj de la sesión, «Sin confirmación. Puedes consultar de nuevo.» con un botón que llama `gladiaView`; también si `lastError === "timeout"`), error (banda en `--c-danger` con `lastCs`, el `timeout` o el rechazo local de `session.do`), combate (banda informativa y todo inactivo salvo cerrar) y no disponible (nivel < 50 o clase 21..27, con el motivo). Las esperas abiertas por el servidor (`unexpectedBn` y, tras la revisión de T6, `serverPending`) se tratan igual: velo hasta el siguiente `YGS`.
- Regla de apertura (pregunta abierta 4), en el núcleo: `packages/game-core/src/state/gladiatroolOpen.ts`, `DemonisState.gladiatroolOpen = { triggerAt, seq, requested }`.
  - `Session.do` anota `triggerAt = now` cuando una intención aceptada envía `DR<n>|53000` o cualquier `YGA|…` (`noteGladiaOpenTriggers`, una llamada en `createSession.ts`).
  - Cada `YGS` sube `seq` y fija `requested = now - triggerAt <= 5000` (`reduceGladiatroolOpen`, detrás de `reduceGladiatrool` en `reduce.ts`). `char.selected` olvida el envío; `seq` no se reinicia.
  - `shouldOpenGladiatrool(open, run, closedRunId)`: abre si `requested`, o si la partida está activa (READY, FIGHT o SHOP) y su `run.id` no es aquel en el que se cerró a mano.
  - El host (`apps/desktop/src/renderer/panels/GladiatroolHost.tsx`) decide una vez por `seq` y guarda por sesión el `run.id` del cierre a mano (estado de interfaz). Ventana `"gladiatrool"` añadida a `windowStore.ts`; host montado en `main.tsx`.
- Resoluciones del host: clase (`lang.classes.G[id].sn`), hechizos con `spellInfo` (los 30000+ ya colgados por T5) e iconos del atlas, efectos (`formatEffect` sobre `lang.effects.E[id].d`), monstruos (lang o `gladiatrool/enemies.json`), objetos e iconos (lang o `gladiatrool/rewards.json`, vía `loadGladiatroolCatalogs`).
- Textos en `packages/ui/src/i18n/es.json` (`panels.gladiatrool.*`, insertados tras `panels.prestige.*`).
- Anotado en `docs/decisions.md` (sprint 29, preguntas 4 y 6).

## Comprobaciones

```
$ pnpm exec vitest run packages/ui/test/panels/GladiatroolWindow.test.tsx packages/game-core/test/state/gladiatroolOpen.test.ts
 ✓ |game-core| test/state/gladiatroolOpen.test.ts (6 tests)
 ✓ |ui| test/panels/GladiatroolWindow.test.tsx (10 tests)
```

Tests nombrados: `GladiatroolWindow disables everything while awaiting`, `GladiatroolWindow buy picks free slot`, `GladiatroolWindow resale from actions`,
`GladiatroolWindow hides shop outside SHOP phase`. Además: sustitución sin hueco libre, banda de error con el `cs`, combate, no disponible por nivel y por clase
moderna, esqueleto; y en el núcleo la regla de apertura (respuesta 53000 en 5 s, `YGS` tardío, partida activa con y sin cierre a mano, `YGA` que reabre).

Capturas (`apps/desktop/e2e/visual/sprint29-gladiatrool.spec.ts`, réplica de `fixtures/scenarios/sprint29-gladiatrool.jsonl`; la ventana se abre sola por la regla de partida activa):

```
$ cd apps/desktop && pnpm exec electron-vite build && xvfb-run -a pnpm exec playwright test --project=ui sprint29-gladia --update-snapshots
  3 passed (19.8s)
$ xvfb-run -a pnpm exec playwright test --project=ui sprint29-gladia
  3 passed (1.1m)
```

- `sprint29-gladia-run-ui-linux.png`: «Mi partida», sala 1 / 10 en Tienda, Tenacitas en el hueco 1 con «Reventa: 1», 15 hechizos con icono.
- `sprint29-gladia-shop-ui-linux.png`: «Tienda», Características (3), Divitae, Fortis y Terra; Relanzar (4 monedas); «Vender (1)» solo en el hueco 1.
- `sprint29-gladia-awaiting-ui-linux.png`: tras «Comprar» en Fortis (la réplica no responde), velo con «Confirmando con el servidor…» y todo inactivo.

Revisadas a ojo: nada se corta ni se sale de 900×640; el texto más largo de los huecos de la tienda («Tónico Tenacitas I») cabe; queda aire bajo los hechizos en «Mi partida».

`pnpm check` en `client/`: biome, tsc, dependency-cruiser, knip y vitest; 378 ficheros, 3228 tests, 1 fallo por timeout de 5 s ajeno (`GameLayout: right click on player opens context menu`, `apps/desktop`), repetido solo: `6 passed`. `golden.test.ts.snap` no cambió.

## Desviaciones

- «No disponible» no usa `selectGladiatrool(...).classOk/eligible` (clase 1..12): dentro de una partida el `ASK` trae la clase -1 (encarnación; réplica de T1) y la ventana
  quedaría bloqueada. La ventana usa `isGladiatroolEligible`: nivel ≥ 50 y clase fuera de 21..27, que es lo que pide la tarea. Propuesta para la revisión de T6:
  que el selector trate -1 como «desconocida» (el servidor ya comprobó la clase real con `GladiaPolicy.modernRefused`).
- Nombres de tónico: «Tónico <Familia>» y «Pasivo <Familia>» con la familia latina en mayúscula inicial, no el nombre francés del catálogo `tonics.json`
  («Tonique Lucrum»); la familia del servidor (EVOLUTIO, MUTATIO) no siempre está en el catálogo (EVOLUTIONIS). Los disparadores 2161 a 2166 tienen texto
  propio en español según `GladiaEngine.java:64-88` (monedas extra por sala y ganancias de característica).
- Rejilla de la tienda: «2×3» se lee como 2 columnas y 3 filas (268 de ancho deja sitio a la columna de tus tónicos a la derecha).
- En combate también se inactivan las pestañas («todo inactivo salvo cerrar»).
- La regla de apertura vive en el núcleo como estado propio (`gladiatroolOpen`) y no dentro de `state/gladiatrool.ts`, para no tocar el reducer que revisaba T6. El
  snapshot `bot-enter.test.ts.snap` gana ese campo (solo esas 5 líneas).
- Los textos de servidor (`lastCs`, motivos de recompensas y `unavailableReason`) se muestran tal cual, en francés.

## Ficheros

Nuevos: `packages/game-core/src/state/gladiatroolOpen.ts`, `packages/game-core/test/state/gladiatroolOpen.test.ts`,
`packages/ui/src/panels/gladiatrool/{GladiatroolWindow.tsx,GladiatroolWindow.module.css,model.ts,index.ts}`, `packages/ui/test/panels/GladiatroolWindow.test.tsx`,
`apps/desktop/src/renderer/panels/GladiatroolHost.tsx`, `apps/desktop/e2e/visual/sprint29-gladiatrool.spec.ts` y sus 3 capturas.
Modificados (solo añadidos): `packages/game-core/src/{index,reduce}.ts`, `state/{types,initial}.ts`, `session/createSession.ts`, `packages/ui/src/index.ts`,
`packages/ui/src/i18n/es.json`, `apps/desktop/src/renderer/main.tsx`, `apps/desktop/src/renderer/panels/windowStore.ts`,
`packages/game-core/test/scenarios/__snapshots__/bot-enter.test.ts.snap`, `docs/decisions.md`.

## Pendiente

- Aprobación de las 3 capturas por el usuario y revisión OPUS de la tarea.
- Sin captura del Flash: la regla de apertura sigue siendo INFERIDA.
