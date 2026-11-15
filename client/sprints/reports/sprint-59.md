# Informe del sprint 59: entrada al mundo sin tareas largas

**Estado:** HECHO (15-nov-2026). Con la GPU de verdad y la CPU a 4x, la tarea más larga de la entrada
al mundo baja de 203 a 227 ms a 87 a 105 ms, y la suma de tareas largas de 348 a 381 ms a 154 a 234 ms,
subiendo cada página de atlas a la GPU en cuanto llega. El HUD diferido se probó y se descartó.
Hecho por el orquestador en directo, tras el «continua» del usuario.

## Lo que cambió el diagnóstico

`first-load.mjs` lanzaba Chromium sin GPU (SwiftShader). Con `--gpu hardware` (nuevo, como en
`perf.mjs`) la entrada al mundo tiene 3 o 4 tareas largas en lugar de unas 60: casi todo lo que medían
los sprints 57 y 58 era compilar shaders y pintar por software. Sus mejoras siguen valiendo (el worker
de metas y las páginas de bytes quitan trabajo del hilo principal), pero sus cifras de tareas largas
son de un equipo sin aceleración. Desde este sprint, el A/B se hace con las dos: `--gpu hardware` para
la cifra principal.

Perfil con mapas de fuente (`vite build --sourcemap`, `first-load.mjs --cpu-profile`, análisis por
ventana de 250 ms con más trabajo real, sin «(program)», que con freno es el sueño del freno):

- Con SwiftShader: unos 160 ms de render síncrono de React montando el HUD, más los paquetes de
  entrada (`parseServer`, `reduce`) y el índice de mapas del minimapa (16 ms, una vez por `lang`).
- Con GPU: el primer fotograma del mundo subía a la GPU todas las páginas de atlas a la vez (160 de
  los 200 ms de la tarea, en `upload` de `pageTextures.ts`).

## Qué se hizo

| Tarea | Qué |
|---|---|
| T1 | Descartada: `PhaseRouter` montaba el mundo al pasar a juego y los huecos del HUD con `useDeferredValue(screen)`. Con el reloj de pruebas, el estado diferido de algún host no se ponía al día (`sprint48-crafts`: el taller se quedaba en «Esperando la respuesta del jugador», 3 de 3 veces) y con GPU apenas movía la máxima |
| T2 | Cada página de atlas se sube a la GPU en cuanto llega del worker (`attachPageRenderer` en `pageTextures.ts`; `renderer.texture.initSource`), en su propia tarea, y no todas en el primer fotograma. La vista del mundo se registra al crear su aplicación y se da de baja al destruirla; la vista previa de personaje se registra sin subidas (`upload: false`), solo para que el lienzo 2D siga con `Assets`. Las páginas llegan con su ajuste de mipmaps antes de subirse |
| T3 | `first-load.mjs --gpu hardware` |

## A/B

`first-load.mjs --cpu 4 --runs 3`, pares alternando el build del 58 y el nuevo; la carga de otras
sesiones (un emulador, Java, Blender) subía de 3 a 26, así que solo cuentan los pares que se
completaron con la máquina tranquila.

Solo el HUD diferido (T1), con GPU:

| | Tareas largas | Suma | Máxima |
|---|---|---|---|
| Antes | 3 | 378 a 516 ms | 199 a 263 ms |
| HUD diferido | 2 o 3 | 263 a 339 ms | 205 a 235 ms |

T1 y T2 juntas, con GPU (dos pares; descartada la T1):

| | Tareas largas | Suma | Máxima |
|---|---|---|---|
| Antes (build del 58) | 3 o 4 | 395 a 514 ms | 219 a 293 ms |
| T1 y T2 | 2 | 111 a 144 ms | 59 a 81 ms |

Lo que queda, solo la T2, con GPU (tres pares completos, máquina tranquila):

| | Tareas largas | Suma | Máxima |
|---|---|---|---|
| Antes (build del 58) | 3 | 348 a 381 ms | 203 a 227 ms |
| Sprint 59 | 2 o 3 | 154 a 234 ms | 87 a 105 ms |

Con SwiftShader, el HUD diferido no cambia la máxima (unos 400 ms en los dos builds).

## Comprobaciones

```text
pnpm check                                    515 ficheros, 4400 tests, en verde
pnpm test:ui (Ladle)                          121 de 121 (dos historias repetidas: la primera pasada dio
                                              ERR_INSUFFICIENT_RESOURCES con la máquina sin memoria)
playwright --project=ui                       186 de 188; los dos, repetidos, en verde (abajo)
first-load.mjs --cpu 4 --gpu hardware         tablas de arriba
```

- Causa del fallo de la T1 (comprobada después del cierre con una marca de depuración): el estado
  diferido del taller sí llegaba a «abierto», pero más de 15 s tarde. Con el HUD entero montándose en
  una transición, cada actualización síncrona la interrumpe y la vuelve a empezar, y React la deja
  esperando. Los hosts del 56 difieren renders pequeños que acaban enseguida: `withDeferredSession` no
  tiene un fallo latente.
- `sprint48: secure craft` falló una vez en la suite y pasa 3 de 3 aislado y 8 de 8 con su fichero,
  con y sin la T2: inestable (con la T1 fallaba siempre).
- `sprint43 register a real account`: el login del Docker respondía «Hay demasiados registros desde
  tu conexión» (límite por IP y día del sprint 43, en memoria) tras varias pasadas de `test:ui` en el
  día. Reiniciado el contenedor de login, pasa.
- Entorno: otras sesiones dejaban unos 2,5 GB libres de 11,6 y `/tmp` (tmpfs) al 79 %. Con eso
  Chromium perdía el contexto WebGL y se caía la página, también con el build del 58. Se vaciaron los
  perfiles y builds del scratchpad de esta sesión.

## Pendiente

- Safari a mano en un dispositivo real (sprints 54 y 55).
- Con SwiftShader (equipos sin aceleración), la entrada al mundo sigue con tareas de unos 400 ms con
  la CPU a 4x: shaders y pintado por software.
