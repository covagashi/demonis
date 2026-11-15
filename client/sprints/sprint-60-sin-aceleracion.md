# Sprint 60: equipos sin aceleración gráfica

**Estado:** HECHO (15-nov-2026; informe en `reports/sprint-60.md`). **Depende de:** el 59 (las
medidas con SwiftShader). **Ejecutor:** orquestador Opus, en directo, con el usuario dormido («continua,
no pares»).

## Por qué

Con WebGL por software (SwiftShader o llvmpipe), `perf.mjs --gpu software --cpu 1` da en la Ally de
10,4 a 11 fps en el nivel alto y de 37 a 42,5 en el bajo. La primera medida del sprint 38 (`auto`)
acababa en el bajo, pero tras 5 s a 10 fps.

## Tareas

- **T1.** `useQualityProbe` recibe `software` de `WorldHost` y, con `display.quality` en `auto`, aplica
  el nivel bajo sin medir. Test en `apps/web/test/renderer/world/qualityProbe.test.tsx`.
- **T2.** Cierre: `pnpm check`, e2e de `world-host`, informe.
