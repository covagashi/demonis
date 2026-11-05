# Rendimiento del cliente (sprint 32, T6)

> Nota (sprint 43): las medidas de este documento son del cliente de escritorio (Electron), retirado en el sprint 43. La medida del navegador es `apps/web/scripts/perf.mjs` (`docs/TESTING.md`).

Banco de rendimiento (`pnpm perf`) y prueba de resistencia (`pnpm soak`). Presupuestos del sprint
(A §9.10 y pregunta 2) en `apps/desktop/e2e/perf/budgets.ts`; línea base y firmas en
`docs/parity/perf-baseline.json`. Medidas del 28-oct-2026, ejecutor `s32_t6`.

## Máquina de referencia (la de esta medida)

| Dato | Valor |
|---|---|
| Equipo | ROG Ally (Bazzite, Linux; **no** es la máquina Windows del usuario ni una de sobremesa) |
| CPU | AMD Ryzen Z1 Extreme, 16 hilos |
| GPU | AMD, `vendor 0x1002 device 0x15bf` (Phoenix, gráficos integrados); Chromium informa `(gl=none,angle=none); webgl=enabled; compositing=enabled; raster=enabled` |
| RAM | 11 GB (más 64 GB de swap en disco) |
| Sistema | Bazzite, kernel 7.2.9-ogc3.1.fc44.x86_64 |
| Electron y Chromium | 44.4.5 y 152.0.7977.130 |
| Pantalla de la medida | `xvfb-run -a -s "-screen 0 1920x1080x24"` (virtual, 1920x1080); ventana de contenido de 1920x1080 |
| Carga de la máquina | `uptime` al empezar la medida de referencia: 0,69 de media en 1 minuto (otros ejecutores del sprint usan la máquina; antes de medir se espera a que baje de 1 y se anota) |

## Cómo se mide

- `pnpm perf -- --update-baseline` mide y escribe la línea base; `pnpm perf -- --compare` mide y falla si
  una medida supera su presupuesto (salvo firma en `waivers`) o empeora más de un 10 % (y más que el
  suelo de la medida) frente a la línea base. En Linux lanza todo con `xvfb-run` aunque haya sesión
  gráfica (`DC_PERF_DISPLAY=real` usa la pantalla de la sesión).
- Fotogramas: un `requestAnimationFrame` instalado en la página muestrea los intervalos durante 60 s
  tras 8 s de calentamiento (p50, p95, p99, máximo y fotogramas de más de 33 ms). CPU y memoria:
  `app.getAppMetrics()` cada 5 s (suma de los procesos de la app; la memoria es el conjunto de trabajo,
  que cuenta dos veces las páginas compartidas entre procesos).
- `perf-map-busy`: pelea en el mapa 10000 con 20 luchadores y tres hechizos distintos lanzados a la vez
  cada 1,5 s. Los hechizos solo se dibujan dentro de una pelea, así que el «mapa con 20 actores y 3
  hechizos» es una pelea de 20. `perf-fight-16`: pelea de 16 luchadores, un turno cada 1,2 s con un
  hechizo. `perf-map-20`: exploración con 20 actores animados, sin hechizos (referencia).
  `perf-heroes-8`: la app real con `dctest1` a `dctest8` contra Demonis local (la réplica solo reproduce
  una sesión), cambio de héroe con `Alt+<n>` cada 10 s (seis cambios) hasta la escena lista.
- Arranque: del lanzamiento de Electron (datos de usuario nuevos, recursos instalados) al campo
  «Cuenta» visible. Cambio de mapa: del `GDM` corto que llega a la página al segundo fotograma pintado
  tras mostrarse el mapa nuevo (20 cambios sobre seis mapas, tres de cada cuatro ya vistos).

## Resultado (línea base, `xvfb`)

| Medida | Valor | Presupuesto | Estado |
|---|---|---|---|
| `perf-map-busy`, fotograma p50 | 8,3 ms |  |  |
| `perf-map-busy`, fotograma p95 | 8,4 ms | 16,7 ms | cumple |
| `perf-map-busy`, fotograma p99 | 8,4 ms |  |  |
| `perf-fight-16`, fotograma p50 | 8,3 ms |  |  |
| `perf-fight-16`, fotograma p95 | 8,4 ms | 20 ms | cumple |
| `perf-fight-16`, fotograma p99 | 8,4 ms |  |  |
| `perf-heroes-8`, fotograma p50 | 8,3 ms |  |  |
| `perf-heroes-8`, fotograma p95 | 8,4 ms | 20 ms | cumple |
| `perf-heroes-8`, fotograma p99 | 8,4 ms |  |  |
| `perf-heroes-8`, cambio de héroe (máximo de 6, hasta escena lista) | 7,3 ms | 150 ms | cumple |
| `perf-heroes-8`, memoria total con 8 sesiones (pico) | 1148 MB | 1536 MB | cumple |
| Arranque en frío hasta el login (mediana de 5) | 787 ms | 3000 ms | cumple |
| Cambio de mapa del `GDM` al primer fotograma (p95 de 20) | 256,1 ms | 250 ms | NO cumple |
| `perf-map-20` (exploración, 20 actores), fotograma p95 | 8,4 ms |  |  |
| `perf-map-busy`, CPU media (suma de procesos) | 2,5 % |  |  |
| `perf-fight-16`, CPU media | 2,9 % |  |  |
| `perf-heroes-8`, CPU media | 1,6 % |  |  |
| `perf-map-busy`, memoria total (pico) | 1256 MB |  |  |
| `perf-fight-16`, memoria total (pico) | 1262 MB |  |  |

Estado frente a los presupuestos del sprint: **todos se cumplen salvo el cambio de mapa** (p95 de 244 a
259 ms en cinco medidas bajo xvfb y de 252 a 273 ms en la pantalla real; presupuesto de 250 ms). Los
mapas 6 y 7411, los dos mayores del viaje, tardan de 220 a 310 ms por cambio. De esos milisegundos, la
carga y la construcción de la escena son de 100 a 120 ms (`perf-scene`); el resto ocurre entre la
llegada del `GDM` y el inicio de la escena y no se ha perfilado. El presupuesto no se ha cambiado: la
firma está en `waivers` de `perf-baseline.json` (T3 o T7 deciden si se perfila o se ajusta). La línea
base de `mapChange.p95Ms` es 256,1 ms, la mediana de las cuatro medidas bajo xvfb (la de 244,5 ms fue
la más baja).

## Qué no demuestran estas medidas

- **Bajo xvfb no hay compositor ni GPU de presentación**: Chromium fija los fotogramas en 120 Hz
  (intervalo de 8,3 ms) y un p95 de 8,4 ms solo dice que ningún fotograma pasó de ese límite; no mide
  el coste real de dibujar. Sin límite de fotogramas (`DC_PERF_UNCAPPED=1`) el intervalo de
  `requestAnimationFrame` baja a 0,1 ms de mediana en `perf-map-busy` (1.689 fps): sin presentación real
  los fotogramas se disparan sin dibujarse, así que tampoco mide el coste. La CPU media (1,5 % a 2,9 %; hasta 6,9 %
  sin límite) y los 100 a 120 ms de carga de escena son las señales útiles de coste.
- **Pantalla real**: con la sesión gráfica de la Ally (Wayland con Xwayland, 1920x1080 a 120 Hz, GPU
  real) las mismas pruebas dan p50 y p95 de 8,3 y 8,4 ms en los cuatro escenarios, cambio de héroe de
  17,8 ms como máximo (con la máquina cargada; 7,3 ms en reposo), arranque de 799 ms, cambio de mapa
  de 252 a 273 ms y memoria de 1.149 MB con 8 sesiones. En la primera medida, con la máquina a carga
  12, `perf-fight-16` tuvo 20 fotogramas de más de 33 ms (máximo de 250 ms, p99 de 24,9 ms) y
  desaparecieron al repetirla con carga de 1: con la máquina ocupada, lo que se pierde es ritmo, no
  memoria. Esta medida no es la línea base (el sprint pide xvfb) pero es la que más se parece al PC del
  usuario.
- La memoria total (1.118 a 1.262 MB) es la suma de los conjuntos de trabajo de todos los procesos y
  cuenta varias veces las páginas compartidas: es un techo, no el consumo real.
- El PC de referencia del sprint (el del usuario, con Windows) no se ha medido: el banco corre allí con
  los mismos comandos y su resultado sustituye a esta línea base (`pnpm perf -- --update-baseline`).

## Referencia del Flash

Pendiente del usuario (paso 4 de la tarea, opcional). Con el Héroes Flash y sus 8 cuentas abiertos:

```
pnpm exec tsx tools/bot/scripts/measure-processes.ts --match "heroes" --seconds 300 --label "Héroes Flash (8 cuentas)"
```

Imprime la fila de la tabla comparativa (CPU media y pico, memoria media y pico, procesos) y guarda el
detalle por segundo en `measure-processes.json`. Se pega aquí:

| Cliente | Segundos | CPU media | CPU pico | Memoria media | Memoria pico | Procesos (pico) |
|---|---|---|---|---|---|---|
| Héroes Flash (8 cuentas) | pendiente | pendiente | pendiente | pendiente | pendiente | pendiente |
| Cliente nuevo, `perf-heroes-8` (60 s, xvfb) | 60 | 1,6 % | n/d | 1148 MB (pico) | 1148 MB | n/d |

## Prueba de resistencia (`pnpm soak -- --heroes 8 --minutes 30`)

La app real con `dctest1` a `dctest8` contra Demonis local durante 30 minutos (xvfb, `main` ya con T4.1 y
T4.2 fusionados, carga de la máquina de 0,6 a 1,2): 12 rondas de seguimiento por 10 mapas (120 mapas, los
8 héroes convergen en los 120), 12 peleas compartidas de 8 héroes contra un grupo débil, 59 cambios de
héroe (uno cada 30 s) y un reposo de 1 minuto por ronda. Resumen completo en
`apps/desktop/.perf-out/soak/summary.json` (fuera de git). Veredicto del comando tras T4.3 (ejecución 6, tabla de historia): **verde, 0 `unknown`, 0 `malformed`, 0
desconexiones**. La tabla siguiente es la de la ejecución 4, anterior a T4.3 (11 `unknown`, ya corregidos).

| Comprobación | Resultado | Estado |
|---|---|---|
| Paquetes `unknown` no excluidos | **11** de 139.877 paquetes (`OC` 8, `Gf` 3; tabla siguiente) | NO cumple |
| Paquetes `malformed` | 0 | cumple |
| Desconexiones no pedidas (enlaces `closed` o `error` tras la entrada) | 0 | cumple |
| Errores en el log del `main` (`console.error`, excepciones) y errores del renderer | 0 y 0 | cumple |
| Sesiones fuera del mundo al terminar | 0 | cumple |
| Seguimiento por 10 mapas (120 mapas) | 120 convergen, 0 fallos | cumple |
| Memoria del renderer, mediana del minuto 10 (±1) frente a la del 29 (+1), con `gc()` antes de cada muestra | 854 MB frente a 922 MB (+8,0 %); tope +10 % | cumple, por poco (ver más abajo) |

Los `unknown` que quedan son dos familias que el servidor manda y el cliente nuevo no entiende:

| Prefijo | Paquetes | Ejemplo | Origen y estado |
|---|---|---|---|
| `OC` | 8 | `OC\|7d0ed~27df~1~~325#7ea#3a0#39c,...` | `GAME_SEND_UPDATE_ITEM` (`02-game/.../SocketManager.java:113-118`; en Kotlin `common/SocketManager.kt:139`): `"OC\|" + parseItem()`. El registro tiene `OCO` (`item.change`) y no `OC\|`; `docs/parity/protocol.md` marca `OC` como `sinGolden` por error de prefijo. Un paquete por héroe al entrar (un objeto con cambio de aspecto). |
| `Gf` | 3 | `Gf-4\|268` | `GAME_SEND_FIGHT_SHOW_CASE` (`SocketManager.java:1904-1921`; Kotlin `:1883`): marca una celda en la pelea. `protocol.md` lo da como `falta`. |

`tools/bot/e2e/soak-excluded.json` sigue vacío (las exclusiones las firma el usuario en T7) y la prueba lee
también las entradas `in` de `docs/parity/exclusions.json`. Con esas dos familias implementadas o
excluidas, el veredicto sería verde.

Historia de las ejecuciones (todas con 8 héroes y 30 minutos):

| # | `main` | `unknown` | Memoria del renderer (minuto 10 a 29) | Nota |
|---|---|---|---|---|
| 1 | sin T4 | 67.924 en 9 familias | media de 4 muestras cada 30 s: 814 MB a 959 MB, +17,7 % | 3 de 140 mapas sin converger: un héroe en una pelea ajena |
| 2 | sin T4 | 59.649 en 10 familias (`EW` 57.566, `GDD`, `Gt`, `Gc`, `YRC`, `ZS`, `al`, `eL`, `OC`, `Gf`) | mediana de muestras cada 10 s: 854 MB a 836 MB, −2,1 % | peleas ajenas jugadas hasta el final; 120 de 120 mapas |
| 3 | con T4.1 y T4.2 | 11 (`OC`, `Gf`) | mediana cada 10 s: 811 MB a 1.040 MB, +28,3 % | |
| 4 | con T4.1 y T4.2 | 11 (`OC`, `Gf`) | mediana cada 10 s con `gc()` antes de la muestra: 854 MB a 922 MB, +8,0 % | la de la tabla anterior |
| 5 | con T4.3 (`OC\|`, `Gf`) | 0, pero 8 `malformed` (`OC\|` con un segmento vacío `,,` en los efectos) | 850 MB a 924 MB, +8,7 % | |
| 6 | con T4.3 completo | **0 `unknown`, 0 `malformed`, 0 desconexiones**; 153.887 paquetes, 132 de 132 mapas | 801 MB a 849 MB, +6,1 % | veredicto del comando: verde. Ver `sprints/reports/sprint-32-t4c.md` |

La memoria del renderer (conjunto de trabajo) oscila ±200 MB entre muestras seguidas y entre ejecuciones
(−2 % a +28 % con el mismo código), así que el tope del +10 % está dentro del ruido de la medida. Con
`gc()` forzado la mediana por tramos de 3 minutos de la ejecución 4 sube de 736 MB (minutos 0 a 3) a 927 MB
(minutos 15 a 18) y después oscila entre 859 y 916 MB: crece mientras se llenan las cachés de texturas y
sprites y luego se queda plana. El montón de JavaScript tras `gc()` pasó de 69 MB a 87 MB (mediana de las
ventanas: 68,9 y 87,5 MB; el cambio se produjo en un salto hacia el minuto 20). Conclusión: no se ve una
fuga sostenida, pero tampoco hay margen para fiarse del 10 %; la comprobación definitiva es la del PC del
usuario, con más muestras.

Otras cifras de la prueba:

- **Memoria total**: el pico de la suma de los conjuntos de trabajo de todos los procesos fue de 1.749 MB
  (con pelea y cambios de mapa; `perf-heroes-8` en reposo mide 1.148 MB). La suma cuenta varias veces las
  páginas compartidas y supera el techo de 1.536 MB solo en esos picos.
- **Peleas ajenas**: tras un teletransporte, un héroe entró solo en pelea de 2 a 6 veces por ejecución
  (`h2`, `h4`, `h6`; probablemente un grupo agresivo del mapa de destino, no comprobado). La prueba juega
  esa pelea hasta el final antes de seguir, porque el planificador de Héroes no agrupa a un héroe en
  combate («El personaje está en combate»); sin ese tratamiento (ejecución 1), 3 de 140 mapas no
  convergieron.
- **Método de la memoria**: la ejecución 1 comparaba la media de 4 muestras cada 30 s y los picos
  puntuales (hasta 1.163 MB) movían el veredicto; se pasó a la mediana de muestras cada 10 s (12 a 18 por
  ventana) para la ejecución 2 y a forzar `gc()` antes de cada muestra (`--js-flags=--expose-gc`) para la 4.
