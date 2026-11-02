# Sprint 46: sustitución de assets por ID y puente con Ferinia

**Estado:** PENDIENTE. Fase F7. **Depende de:** sprint 35.
**Ejecutor:** OPUS para el contrato; SONNET para el pipeline.

## Objetivo

Que cualquier gfx, sprite, icono o sonido se pueda sustituir por uno propio sin tocar mapas ni BD,
y que las piezas de Ferinia entren en Pippop.

## Lectura

- `../tools/pipeline/README.md`, `assets-out/tiles/tiles.json`, `assets-out/_build/usage.json` (sprint 35).
- Kit de Ferinia: `kit.json` con el campo `ref` (claves `objeto-<gfx>^x,y,z`), `tools/mapas/borradores.py`
  y `tools/arte/hojas.py` en `~/codigo/ferinia`. Solo lectura: ese repositorio no se toca.

## Tareas

- **T1. Carpeta de sustitutos** (`client/assets-src/` o similar, versionada aparte de `assets-out`)
  con un manifiesto por ID. El pipeline usa el sustituto si existe y el original si no.
- **T2. Horneado de piezas 3D** de Ferinia a sprites isométricos con el ángulo y la escala de Dofus,
  aplicando el desplazamiento de `ref`. Una pieza puede sustituir a varios gfx y un gfx a varias piezas.
- **T3. Informe de avance**: por tipo de asset, cuántos siguen siendo de Ankama, ponderado por uso.
- **T4. Hojas comparadas** original y sustituto para revisar.

## Comprobaciones

- Un mapa de Astrub con todos sus gfx sustituidos se ve sin huecos.
- El informe de avance sale en `assets-out/_build/sustitucion-summary.txt`.
- `pnpm check` en verde.
