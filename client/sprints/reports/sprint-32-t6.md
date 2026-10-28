# Sprint 32, T6: banco de rendimiento y prueba de resistencia

Fecha: 28-oct-2026. Ejecutor: `s32_t6` (Sonnet). Estado: PARCIAL (el banco está en verde; la resistencia falla solo por 11 `unknown`, ver «Dudas»).

## Qué se hizo

- Escenarios de réplica sintéticos y deterministas (`tools/bot/scripts/make-perf-scenarios.ts`, salida en `fixtures/scenarios/`): `perf-map-busy` (pelea de 20 luchadores con 3 hechizos a la vez cada 1,5 s), `perf-fight-16` y `perf-map-20` (exploración con 20 actores, referencia).
- Banco (`apps/desktop/e2e/perf/`, proyecto `perf` de Playwright, 1920x1080): `frames.spec.ts`, `heroes8.spec.ts` (app real con 8 cuentas, cambio de héroe cada 10 s), `startup.spec.ts` (arranque en frío y 20 cambios de mapa), `budgets.ts`, `perfHarness.ts`, `enterHeroes.ts`.
- `pnpm perf [-- --compare | --update-baseline | --only f | --no-build]` (`apps/desktop/scripts/perf.ts`): tabla, presupuestos, regresión del 10 % (con suelo absoluto por medida) y firmas (`waivers`) en `docs/parity/perf-baseline.json`. Test: `apps/desktop/test/perf/perf.test.ts`.
- `pnpm soak -- --heroes 8 --minutes 30` (`tools/bot/scripts/soak.ts` lanza `apps/desktop/e2e/perf/soak.long.ts`): app real con 8 cuentas, rondas de seguimiento por 10 mapas, peleas compartidas, cambio de héroe cada 30 s, contadores `unknown`/`malformed`/enlaces, log del main, memoria del renderer; deja el mundo (`resetCharacter` por cuenta y `restoreWorld`).
- Instrumentación mínima: `CreateSessionOptions.observePacket` (game-core), `renderer/net/protocolStats.ts` (`window.__dcProtocol`, solo `NODE_ENV=test`) y `prepareDetailed` en `__dcHeroes`.
- `tools/bot/scripts/measure-processes.ts` (referencia del Flash, la lanza el usuario) con test.
- `docs/parity/performance.md` (máquina, tablas, límites, resistencia), `docs/TESTING.md`, `docs/backlog.md`, preguntas 6 a 8 del sprint.

## Comandos y salida resumida

- `pnpm check`: verde (456 ficheros de test, 3675 tests) tras `git merge main`.
- `pnpm perf -- --compare` (xvfb 1920x1080, tras el merge): EXIT 0; p95 de fotograma 8,4 ms en los 4 escenarios, cambio de héroe 7,6 ms (tope 150), memoria con 8 sesiones 1.150 MB (tope 1.536), arranque 808 ms (tope 3000), cambio de mapa p95 251,2 ms (tope 250: firmado en `waivers`).
- `pnpm soak -- --heroes 8 --minutes 30` (ejecución 4, final): `11 unknown, 0 malformed, 0 disconnects`; 0 errores del main y del renderer; 120/120 mapas; memoria del renderer +8,0 % (854 a 922 MB). Falla solo por los 11 `unknown` (`OC|` 8 y `Gf` 3). Historia de las 4 ejecuciones en `performance.md`.

## Desviaciones y decisiones

- La resistencia vive en `apps/desktop/e2e/perf/soak.long.ts` y no en `tools/bot/e2e/soak.e2e.ts`: necesita Playwright y los ganchos de la app (el bot no tiene renderer ni memoria de renderer). Proyecto `soak`, fuera de `pnpm perf` y `test:ui`.
- `perf-map-busy` es una pelea (los hechizos solo se dibujan en pelea). `perf-heroes-8` y la resistencia usan Demonis real: la réplica solo reproduce una sesión.
- Presupuestos sin cambiar. No se cumple el cambio de mapa (p95 244 a 259 ms): firma en `waivers` con motivo; el resto cumple.
- Bajo xvfb Chromium fija 120 Hz: el p95 de fotograma (8,4 ms) no distingue escenas; la CPU y la carga de escena son lo útil. Se anota en `performance.md`. El `pnpm perf` empezó a ejecutarse en la pantalla real de la sesión (había `DISPLAY`); se corrigió para usar siempre xvfb en Linux (`DC_PERF_DISPLAY=real` para lo contrario); las medidas reales quedan como dato complementario.
- Memoria: el tope del 10 % está dentro del ruido (−2 % a +28 % con el mismo código); se pasó a mediana de muestras cada 10 s y `gc()` forzado. Los criterios se cambiaron tras ver datos y están documentados.
- Peleas ajenas por teletransporte: la resistencia las juega antes de seguir.
- Suposición de sello: commit con `Co-Authored-By: Claude Sonnet 5.5` (el ejecutor real), no Opus como pedía el encargo.
- Cuentas `dctest1` a `dctest8` ya existían: no hizo falta `pnpm db:test-accounts`.

## Dudas

- 11 `unknown`: `OC|<objeto>` (el registro tiene `OCO`, `protocol.md` lo da por `sinGolden` por error de prefijo) y `Gf`. Los decide T3/T7 (pregunta 8).
- Medida en el PC de referencia del usuario (Windows, GPU real) pendiente; referencia del Flash pendiente (paso 4).

## Para las tareas siguientes

- `perf-baseline.json`: `metrics`, `machine` y `waivers`; `budgets.ts` define presupuestos y suelos. T3/T7 ajustan presupuestos allí.
- Exclusiones de resistencia: entradas `in` de `docs/parity/exclusions.json` y `tools/bot/e2e/soak-excluded.json` (`[{prefix, reason}]`).
- `window.__dcProtocol.snapshot()` da `unknown` por prefijo, `malformed` y cambios de enlace; `__dcHeroes.prepareDetailed()` da los mensajes del plan.
- Resumen de resistencia en `apps/desktop/.perf-out/soak/summary.json` (fuera de git).
