# Sprint 61: memoria de los workers de páginas

**Estado:** HECHO (15-nov-2026; informe en `reports/sprint-61.md`). **Depende de:** el 58. **Ejecutor:**
orquestador Opus, en directo, con el usuario dormido («continua, no pares»).

## Por qué

Las páginas de bytes del 58 podían costar memoria en los móviles (sprint 55). Medida con el mundo
cargado: el proceso de la página pasaba de unos 400 MB a entre 460 y 520.

## Tareas

- **T1.** Medir la memoria (PSS) del árbol de procesos de Chromium con el mundo cargado: vía antigua,
  vía de bytes y variantes.
- **T2.** Cerrar el grupo de workers tras `POOL_IDLE_MS` (3 s) sin trabajo; se vuelve a crear con la
  página siguiente.
- **T3.** Cierre.
