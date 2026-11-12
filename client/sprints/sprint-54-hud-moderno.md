# Sprint 54: interfaz limpia y moderna

**Estado:** PARCIAL (12-nov-2026; T0 a T9 hechas, informe en `reports/sprint-54.md`; bot contra el Docker hecho salvo `sprint04` por un personaje de más en `dctest1`; faltan la medida de fps en el modo bajo y Firefox y Safari a mano; preguntas firmadas en `../docs/decisions.md`). Fase W12. **Depende de:** nada (la paridad del sprint 53 ya está firmada).
**Ejecutor:** OPUS para la maqueta, el contrato del HUD flotante y la capa de combate (T0, T1 y T7);
SONNET para los componentes y las ventanas siguiendo ese contrato (T2 a T6 y T8); HAIKU para regenerar y
revisar capturas.

## Objetivo

Quitar el «bloque cuadrado que tapa todo» (usuario, 11-nov-2026): que el mundo ocupe la pantalla entera y
que el HUD sean piezas sueltas y ligeras que floten encima, solo con lo que hace falta en cada momento. Toda
la pantalla de juego, en el mundo y en combate, y el aspecto de las ventanas.

La referencia es `../docs/maquetas/referencias/hud-moderno.webp`, una captura que el usuario pasó como
inspiración de lo que es una interfaz moderna, **no para copiarla**. Lo que se toma de ella:

- El mundo a sangre, sin bandas ni marcos alrededor.
- Retrato redondo con un anillo de vida y los PV debajo, en lugar del corazón y la ficha.
- PA y PM con número grande y pastillas, no con iconos sueltos.
- Hechizos y objetos en casillas redondas translúcidas, centradas abajo.
- Línea de turnos centrada arriba, con «Ronda N» y retratos redondos con el color del equipo.
- «Pasar turno» redondo, con el temporizador como anillo alrededor.
- Menú en botones pequeños abajo a la derecha, con su tecla.
- Chat plegado en un botón con contador de mensajes nuevos, y avisos breves que se desvanecen.

Lo que **no** cambia: los materiales de Dofus que el usuario aprobó (madera, pergamino, naranja, Verdana,
assets originales; `user-estilo-ui-pippop`). Lo moderno es la disposición y la ligereza, no una estética
«web» de cristal y neón, que ya rechazó el 17-oct-2026. Tampoco cambia el comportamiento: la paridad
funcional con el Flash sigue valiendo (`../docs/parity/review.md`).

## Reglas

- **Maqueta primero.** No se toca el cliente hasta que el usuario aprueba la maqueta de la T0, como se
  hizo con las v1 a v15. Se enseña primero una sola pantalla (el mundo) para validar el estilo y luego el
  combate.
- La maqueta nueva sustituye al HUD v8 y a la UI de combate v10 en lo visual. Las ventanas (v9 y
  v11 a v15) conservan su contenido: la T8 solo aligera el marco.
- Nada se pierde: cada dato o acción del HUD actual tiene un sitio en el nuevo (tabla de la T0).
- El mundo sigue recibiendo los clics donde no hay HUD (capa que deja pasar los clics, `GameLayout.tsx`).
- Tokens del sistema de diseño (`../docs/design-system.md`); `check-tokens` sigue en verde.

## Lectura

- `../docs/maquetas/README.md` y las capturas de HUD y combate de `../docs/maquetas/capturas/`.
- `../docs/maquetas/referencias/hud-moderno.webp`.
- `../apps/web/src/renderer/shell/GameLayout.tsx` (mundo 1280×650 y banda de 150) y `AppShell.tsx`.
- `../packages/ui/src/hud/` (Banner, HeartGauge, QuickBar, MenuButtons, Minimap, Chat, MapInfo, BuffBar).
- `../docs/fight-ui.md` y `../packages/ui/src/fight/` (línea de turnos, pasar turno, listo).
- Capturas actuales: `../apps/web/e2e/visual/hud.spec.ts-snapshots/` y `fightHud.spec.ts-snapshots/`.

## Tareas

- **T0. Maqueta v16 (OPUS).** En el mismo artifact de las maquetas, pestaña nueva, con el render real
  del mapa 7411 y los datos de ejemplo de la v8 y la v10. Primero el mundo y, tras el visto bueno, el
  combate. Incluye una tabla «antes y después» con cada pieza del HUD actual y dónde queda: ficha con
  pods, energía y kamas; minimapa; nombre del mapa y coordenadas; las dos filas de la barra rápida y sus
  pestañas Hechizos y Objetos; los 11 botones del menú; el chat con sus pestañas, filtros, búsqueda y
  privados; bonificaciones; Autopilot; peleas del mapa; búsqueda de Frigost; acompañante. Decisiones
  firmadas a `../docs/decisions.md` y capturas a `../docs/maquetas/`.
- **T1. Mundo a pantalla completa (OPUS).** `GameLayout` sin la banda de 150: el mundo ocupa los
  1280×800 y el HUD va en una capa encima. Las franjas negras de los lados se rellenan con el fondo del
  mapa (prolongado o desenfocado) en lugar de negro. Probar que el escalado y los clics en las celdas
  del borde siguen bien (`WorldInput.ts`).
- **T2. Ficha del personaje.** Retrato redondo con anillo de vida y PV, PA y PM con pastillas. Pods,
  energía y kamas pasan a la ventana de características o a un aviso al pasar el ratón por el retrato,
  según la maqueta.
- **T3. Barra de hechizos y objetos.** Casillas redondas translúcidas centradas abajo, las dos filas y
  el cambio entre Hechizos y Objetos, con el coste en PA y los turnos de recarga como en la referencia.
  Las barras móviles del sprint 51 (H31) siguen funcionando.
- **T4. Menú.** Botones pequeños abajo a la derecha con su tecla debajo; los principales visibles y el
  resto en el «+» (`PlusMenu`).
- **T5. Chat y avisos.** Chat plegado por defecto en un botón con contador; al abrirlo, panel
  translúcido que no tapa el centro del mapa. Los mensajes nuevos salen unos segundos como avisos
  breves sobre el mundo y se desvanecen. Se conservan pestañas, filtros, búsqueda, privados y
  autocompletar (sprint 51, H33).
- **T6. Nombre del mapa y minimapa.** Nombre y coordenadas en una etiqueta compacta arriba a la
  izquierda; minimapa plegable, abierto con un clic o con su tecla.
- **T7. Combate (OPUS).** Línea de turnos centrada arriba con «Ronda N», retratos redondos con anillo de
  vida, color de equipo y bonificaciones; «Pasar turno» redondo con el temporizador como anillo; Listo,
  Abandonar y ver la rejilla como iconos pequeños. La colocación también. Lo que dice `../docs/fight-ui.md`
  se actualiza.
- **T8. Ventanas más ligeras.** El mismo contenido con un marco más fino: sombra suave, cabecera más
  baja, sin el borde grueso de madera donde la maqueta lo quite, y fondo de pergamino algo translúcido
  donde no estorbe a la lectura.
- **T9. Capturas.** Regenerar y revisar una a una todas las capturas de `test:ui` que cambien, y el
  catálogo de `@dc/ui` (Ladle).

## Comprobaciones

- `pnpm check` en verde.
- `pnpm test:ui` con capturas nuevas del mundo, del combate (colocación, mi turno, turno ajeno), del chat
  plegado y abierto, y de dos ventanas; todas revisadas.
- Bot contra el Docker: entrar al mundo, abrir el chat, una pelea entera con pasar turno y el
  temporizador.
- Equipos modestos (sprint 38): la capa nueva no baja los fps del mundo en el modo bajo.
- Firefox y Safari a mano (`../docs/qa-release.md`).
- La tabla «antes y después» de la T0 sin ninguna pieza perdida.

## Preguntas para el usuario al empezar

1. ¿Se mantiene una opción «HUD clásico» con la banda de abajo para quien la prefiera, o se sustituye
   del todo?
2. ¿El chat empieza plegado o abierto la primera vez?
3. ¿Minimapa visible por defecto o plegado?
4. ¿Va antes de abrir al público (antes del sprint 43) o después?
