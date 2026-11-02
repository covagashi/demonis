# Sprint 48: editor de mapas

**Estado:** PENDIENTE. Fase F7. **Depende de:** sprints 46 y 47.
**Ejecutor:** OPUS.

## Objetivo

Revisar y corregir cada mapa a mano tras el ensamblado, partiendo del informe del verificador.

## Decisión al empezar (usuario)

1. **Modo editor dentro del cliente** (propuesta): reutiliza el render real, así lo que se ve es lo que
   sale en el juego; el verificador se muestra encima.
2. **Editor de Ferinia**, si es donde se montan los mapas con piezas; Pippop importaría su formato.
3. **Godot**: hay que reimplementar el render isométrico y el formato de mapa.

## Tareas (con la opción 1)

- **T1.** Abrir un mapa, ver capas, celdas, salidas y avisos del verificador.
- **T2.** Editar suelo, objetos, caminable, línea de visión, salidas y conjuntos de piezas (una casa
  como unidad), con deshacer.
- **T3.** Guardar a un formato propio versionado; exportar al `mapData` que entiende el servidor.
- **T4.** Flujo de revisión: lista de mapas pendientes, marcar revisado, siguiente.

## Comprobaciones

- Editar, guardar, exportar y ver el cambio en el juego con el servidor de pruebas.
- `pnpm check` en verde.
