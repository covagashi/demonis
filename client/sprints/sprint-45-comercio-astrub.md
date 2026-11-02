# Sprint 45: comercio centralizado y recorte de mapas

**Estado:** PENDIENTE. Fase F6. **Depende de:** sprint 44.
**Ejecutor:** OPUS para el diseño del mercado; SONNET para el resto.

## Objetivo

Un solo mercado accesible y claro en lugar de los mercadillos por oficio y el modo mercader, y un
Astrub sin mapas sobrantes.

## Lectura

- `../../server/game/src/feature/hdv/` y tablas `hdvs`, `hdvs_items`, `demonis_hdv_sales`, `demonis_system_hdv_entries`.
- `mappos` y `scripted_cells` de Astrub.

## Preguntas para el usuario al empezar

1. Mercado único global o uno por ciudad con el mismo catálogo.
2. Si se puede comprar desde cualquier sitio o hay que ir al edificio.
3. Comisiones y límite de objetos a la venta por personaje.
4. Qué mapas de Astrub se quitan (el sprint propone una lista con capturas).

## Tareas

- **T1. Diseño** en `../../docs/mercado.md`.
- **T2. Servidor**: unificar los mercadillos, migrar lo que esté a la venta.
- **T3. Cliente**: ventana de mercado con búsqueda, filtros e historial de precios.
- **T4. Recorte de Astrub**: propuesta con mapa del mundo antes y después; quitar mapas, reenlazar
  salidas (`scripted_cells`) y mover PNJ y recursos que vivan en ellos.

## Comprobaciones

- e2e: vender en un mercado y comprar desde otro personaje.
- Recorrer Astrub sin salidas rotas (bot por todas las salidas).
- `pnpm check` y `./gradlew build detekt` en verde.
