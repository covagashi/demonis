# Sprint 49: inventario de contenido

**Estado:** PENDIENTE. Fase F8. **Depende de:** sprint 46.
**Ejecutor:** SONNET para extraer; OPUS para el análisis de mecánicas.

## Objetivo

Listados completos de todo el contenido que viene de Dofus, para ir sustituyéndolo por partes.

## Tareas

- **T1. Extracción** a `../../docs/contenido/` (una tabla por tipo, en CSV o Markdown):
  monstruos (con hechizos, IA, zonas y botín), hechizos, PNJ y sus diálogos, misiones y etapas,
  objetos y sets, oficios y recetas, zonas y subáreas, nombres propios y textos del lang.
- **T2. Mecánicas por monstruo**: qué hace cada uno en pelea (a partir de su IA y hechizos), para
  poder rediseñarlo sin perder variedad.
- **T3. Estado de sustitución** por fila (original, en curso, propio) y un resumen por tipo.
- **T4. Orden de migración** propuesto (por ejemplo, por zonas empezando por Astrub).

## Comprobaciones

- Los recuentos de cada tabla cuadran con la BD.
- El usuario revisa el orden de migración.

## Después

La migración en sí son sprints que se abren por partes a partir de este inventario.
