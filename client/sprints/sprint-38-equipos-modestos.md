# Sprint 38: equipos modestos

**Estado:** HECHO (5-nov-2026, informe en `reports/sprint-38.md`). Fase W4. **Depende de:** sprint 36.
**Ejecutor:** OPUS (renderer del mundo); SONNET para el panel de opciones.

## Objetivo

Que el juego se mueva bien en un portátil viejo con gráfica integrada dentro de un navegador.

## Lectura

- `../packages/world/README.md` y `../packages/world/src/WorldView.ts` (`fpsCap`, `animate`).
- `../packages/assets-runtime/src/tiles.ts` (memoria de vídeo por dueños).
- `../apps/desktop/e2e/perf/` (medidas existentes).

## Tareas

- **T1. Medida base** en el navegador: fps, memoria de vídeo y memoria del proceso en Astrub, en
  un combate y en un mapa cargado, con CPU limitada (Playwright con ralentización 4x) y, si se
  puede, en un equipo modesto real.
- **T2. Opciones gráficas** por niveles (bajo, medio, alto) y sueltas: límite de fps (30, 60, sin
  límite), resolución interna del lienzo (50 %, 75 %, 100 %), animaciones del decorado, efectos de
  hechizo y ciclo de día y noche. Por defecto se elige el nivel según la primera medida de fps.
- **T3. WebGL por software.** Detectar cuándo el navegador dibuja sin GPU y avisar con una
  explicación corta (activar la aceleración por hardware o probar otro navegador).
- **T4. Pestaña en segundo plano**: bajar a pocos fps o parar el dibujo sin perder la conexión ni
  los tiempos del combate.
- **T5. Presupuesto de memoria** de texturas con techo configurable y descarga de lo más antiguo.

## Comprobaciones

- `pnpm check` en verde.
- Informe con la medida de T1 antes y después, en nivel bajo y alto.
- Capturas del panel de opciones y del aviso de WebGL por software.
