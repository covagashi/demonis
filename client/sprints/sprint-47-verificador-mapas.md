# Sprint 47: verificador automático de mapas

**Estado:** PENDIENTE. Fase F7. **Depende de:** sprint 46 (y 41 si hay continuidad).
**Ejecutor:** SONNET; OPUS para las reglas.

## Objetivo

Encontrar sin mirar a mano los mapas sucios: lo que Ankama dejó mal y lo que rompe el ensamblado.

## Tareas

- **T1. Reglas**, cada una con su gravedad:
  - celdas caminables inalcanzables;
  - salidas que no llevan a ningún sitio o llevan a una celda bloqueada;
  - decorados que flotan o tapan celdas caminables;
  - gfx sin exportar o sin sustituto;
  - costuras con los vecinos (si hay continuidad);
  - mapas sin colocación posible para la burbuja de combate.
- **T2. Informe por mapa** con miniatura y celdas marcadas, ordenado por gravedad.
- **T3. Correcciones automáticas** seguras (por ejemplo, celdas aisladas a no caminables), siempre
  con informe de lo cambiado.

## Comprobaciones

- Ejecutado sobre todos los mapas, con el recuento por regla en el resumen.
- Cada regla tiene test con un mapa de ejemplo.
