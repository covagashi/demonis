# Kolizeum con fantasmas y liga mensual

Diseño de los sprints 44 (fantasmas, `client/sprints/sprint-44-pvp-fantasma.md`) y 45 (liga,
`client/sprints/sprint-45-liga-mensual.md`). Lo cierra el orquestador el 6-nov-2026; los agentes
implementan contra este documento y contra `server/game/src/feature/league/LeagueApi.kt`.

## Decisiones

| Pregunta | Decisión | Origen |
|---|---|---|
| Elo para todo, en vivo o contra fantasma | Sí, mismos puntos | Usuario, 2-nov |
| Qué lleva el fantasma | Hechizos, equipo, características y la IA que elija su dueño | Usuario, 2-nov |
| El dueño pierde puntos desconectado | Sí | Usuario, 2-nov |
| Opción «solo fantasma» | No: la cola busca siempre primero en vivo | Usuario, 2-nov |
| Defensas por fantasma | Como mucho 5 al día | Usuario, 2-nov |
| Si los fantasmas pierden mucho | Se mejora la IA, no se tocan los puntos | Usuario, 2-nov |
| Espera antes del fantasma | 30 segundos | Usuario, 6-nov |
| Formato | Solo 1 contra 1. El Kolizeum 3v3 de `.kolizeum` sigue igual, sin puntos | Usuario, 6-nov |
| Clasificación | Seis divisiones por Elo | Usuario, 6-nov |
| Recompensas | Título de temporada y puntos de tienda (cosméticos, sin ventaja) | Usuario, 6-nov |
| Reinicio mensual | Parcial: el Elo se acerca a la mitad hacia 1000 | Usuario, 6-nov |
| Ataques diarios | 20 combates puntuados al día por personaje | Usuario, 6-nov |
| Nivel mínimo | 20 | Heurística: por debajo los personajes tienen 2 o 3 hechizos |
| Títulos | No usan los títulos de Dofus (el cliente web no los pinta): se guardan en el histórico y se ven en el perfil y en la clasificación | Heurística |
| Rango de alas sin combates en la temporada | Bronce (grado 1) | Heurística |
| Zona horaria de días y meses | `Europe/Madrid` | Heurística: el público es hispanohablante y el servidor está en Europa |

## Liga

### Puntuación (Elo)

- Puntuación inicial 1000, mínimo 0, entera.
- Esperado `E = 1 / (1 + 10^((Rrival - Rpropio) / 400))`.
- Cambio `round(K * (S - E))` con `S = 1` al ganar y `0` al perder, redondeo al entero más cercano
  (mitades hacia fuera del cero). `K = 40` mientras el personaje tenga menos de 10 combates en la
  temporada y `K = 24` después.
- Los dos lados se calculan con su propio `K`, así que el cambio no tiene por qué ser simétrico.
- Contra fantasma, el defensor (el dueño) gana o pierde los puntos igual que en vivo, aunque esté
  desconectado.
- Abandonar (o desconectarse y no volver a tiempo) cuenta como derrota.
- Sin empates: si el combate acaba sin ganador (por ejemplo, por un reinicio del game), no cuenta.

### Divisiones

| Id | Nombre | Elo | Grado de alas |
|---|---|---|---|
| 0 | Bronce | menos de 1100 | 1 |
| 1 | Plata | 1100 a 1249 | 3 |
| 2 | Oro | 1250 a 1399 | 5 |
| 3 | Platino | 1400 a 1549 | 7 |
| 4 | Diamante | 1550 a 1699 | 9 |
| 5 | Leyenda | 1700 o más | 10 |

Las alas (sprint 45, T3): con `league.enabled`, `Player.getWingGrade()` de un personaje alineado
devuelve el grado de su división en la temporada en curso; sin combates en la temporada, el de
Bronce. Solo se usa para pintar las alas (`GM` en el mapa y en combate, y el fantasma). El resto del
juego que mira el grado (salir de prisión, bonus de conquista, condiciones `PP` de objetos y
misiones) sigue con `getGrade()`, que sale del honor, congelado desde el sprint 40. Neutrales: 0.

### Temporadas

- Una por mes natural en `Europe/Madrid`; el id es `AAAA-MM` (`2026-11`).
- El game comprueba al arrancar y cada 10 minutos si la temporada activa guardada no es la del mes
  en curso. Si no lo es, la cierra y abre la nueva. El cierre es idempotente (fila en
  `pippop_league_seasons` con `closed_at`), así que una caída a mitad o dos comprobaciones seguidas
  no reparten dos veces.
- Al cerrar: clasificación final de los personajes con al menos **5 combates** en la temporada
  (orden por Elo descendente, desempate por más victorias y después por el id de personaje más
  bajo). Se guarda en `pippop_league_history` (posición, Elo, división, victorias, derrotas,
  título y puntos dados). Los demás no entran en el histórico.
- Recompensas (puntos de tienda a la **cuenta**, por `GamePoints` del sprint 42, y título):

| División | Puntos |
|---|---|
| Bronce | 25 |
| Plata | 50 |
| Oro | 100 |
| Platino | 150 |
| Diamante | 200 |
| Leyenda | 300 |

  Los tres primeros de la clasificación general suman 150, 100 y 50 más. El título es el nombre de
  la división y la temporada («Leyenda de noviembre de 2026»); lo compone el cliente a partir del id
  de temporada y la división, así que el servidor guarda solo `division` y `season`.
- Reinicio parcial: para cada personaje con fila, `nuevo = 1000 + trunc((viejo - 1000) / 2)`;
  victorias, derrotas y combates de la temporada a 0.
- Si el personaje o la cuenta ya no existen, se salta su recompensa y se anota en `audit.league`.
- `.liga cerrar` (pruebas) cierra la temporada activa y abre la del mes siguiente: no se puede
  reabrir la misma, así que la liga queda un mes adelantada hasta que el calendario la alcance.

### Límites y anti abuso (sprint 45, T5)

- **Ataques al día**: 20 combates puntuados por personaje y día (`Europe/Madrid`), en vivo o contra
  fantasma. Las defensas de su fantasma no cuentan.
- **Defensas al día**: un fantasma defiende como mucho 5 veces al día; después no se elige.
- **Rival repetido**: la misma pareja de personajes no pelea más de 3 veces al día, en vivo ni
  contra fantasma. Ni contra un personaje de la misma cuenta.
- **Misma IP**: dos jugadores en vivo con la misma IP no se emparejan, salvo con
  `league.same_ip_allowed=true` (solo el Docker de pruebas, donde los bots salen de 127.0.0.1).
- Los contadores del día (ataques, defensas, parejas) se rehacen desde `pippop_league_fights` al
  arrancar el game y después viven en memoria.
- **Cuentas que se dejan ganar**: al acabar cada combate en vivo, si la pareja lleva 5 o más
  combates en la temporada y uno ganó el 90 % o más, o si el perdedor acabó un combate sin lanzar
  ningún hechizo, se escribe una línea `sospecha` en `audit.league` (logs JSON del sprint 41). No se
  castiga sola: la revisa un administrador con `.liga sospechas`.

## Cola (sprint 44, T4)

- `YKZ|J` entra en la cola puntuada. Rechazos (`YKZ|X|<código>`): `disabled`, `level` (menos de
  20), `limit` (20 ataques hoy), `fight` (en combate o en otra cola, incluida `.kolizeum`), `busy`
  (intercambio abierto, duelo pendiente, muerto o en forma de fantasma de Dofus), `queued` (ya está
  en la cola). `away` no cuenta: el game lo pone a `true` en cada desplazamiento.
- Cada 2 segundos, la cola empareja en vivo: diferencia de nivel como mucho
  `max(10, nivel * 15 %)` y de Elo como mucho `200 + 10 por segundo esperado` (del que más lleva),
  respetando los límites de arriba. Gana la pareja con menos diferencia de Elo.
- Pasados **30 segundos** sin rival en vivo, se busca un fantasma: personajes con instantánea, con
  fila en la liga de cualquier temporada, que no sean de la cuenta del atacante, con menos de 5
  defensas hoy, sin superar el límite de pareja, con la diferencia de nivel de arriba. Se elige el
  de Elo más cercano (desempate aleatorio con la semilla del combate). Si no hay, la ventana de nivel
  crece 10 niveles cada 30 segundos más (hasta 50) y se reintenta; al llegar a 5 minutos se saca al
  jugador con `YKZ|X|none`.
- El dueño del fantasma puede estar conectado: su fantasma pelea igual y él recibe el resultado al
  momento (`YKZ|D`). Un personaje en la cola no se elige como fantasma.
- `YKZ|Q` sale de la cola. Desconectarse, entrar en otro combate o cambiar de mapa a mano también.
- Mapas: los del Kolizeum (`FightManager.maps`). Tipo de combate `FIGHT_TYPE_CHALLENGE`: sin
  experiencia, sin drops, sin perder energía ni honor. Al acabar, cada jugador vuelve a donde estaba
  (`setOldPosition` / `setCurrentPositionToOldPosition`, como el Kolizeum).

## Fantasma (sprint 44, T2 y T3)

### Instantánea

- Se guarda, con versión creciente por personaje, cuando cambia algo de lo que lleva: al guardar el
  personaje (`playerData.update`) se calcula un hash del contenido y solo se inserta una versión
  nueva si cambió. También al entrar en la cola y al configurar el fantasma (`YKZ|C`), que además
  crea su fila en la liga: desde ese momento el personaje puede salir como rival fantasma.
- Contenido (JSON en `payload`): nivel, clase, sexo, gfx, tamaño, colores, nombre, alineamiento y
  grado, estadísticas base y totales con equipo (las de `getTotalStats` sin buffs), vida máxima,
  objetos equipados (plantilla, posición y efectos, para el aspecto `GM` y para las armas), hechizos
  (id, nivel, posición en la barra) e iniciativa.
- El combate contra un fantasma guarda la versión usada y la semilla, para reproducirlo.
- Solo se conservan las 5 últimas versiones por personaje y las que use algún combate del registro
  de la temporada en curso.

### Combate

- El fantasma es un `Player` de clonación (`Player.ClonePerso` como base, con `_isClone`) que se
  monta desde la instantánea, no desde el personaje vivo: así no depende de lo que lleve ahora el
  dueño. Id negativo propio (`-(1_000_000 + playerId)`), equipo 1, sin invocador: cuenta como
  combatiente principal para el final del combate. En el `Fighter` va como doble (tipo 10).
- Se coloca solo y se marca listo. Su turno lo lleva `IAGhost` (`fight/ia/type/IAGhost.kt`), que
  `IAHandler.select` elige para un doble sin invocador marcado como fantasma.
- El aspecto en combate es el del dueño (clase, colores, equipo, alas de su división); el nombre es
  el del dueño, y el cliente sabe que es un fantasma por `YKZ|M`.

### IA del fantasma

Perfil que elige el dueño (`YKZ|C`), por defecto `a`:

- `a` **agresivo**: se buffa si tiene buffs, se acerca al rival más débil al alcance y le lanza
  primero los hechizos de más daño; si le quedan PM, se acerca más.
- `d` **defensivo**: con menos del 50 % de vida se cura o se protege antes de atacar; ataca lo que
  tenga a tiro y gasta los PM en alejarse a una celda sin línea de visión del rival si puede.
- `r` **a distancia**: ataca desde el máximo alcance; antes del ataque se coloca a ese alcance y
  después huye con los PM sobrantes.

Los hechizos se clasifican por sus efectos: ataque (daño 82, 85 a 89, 91 a 100 y 275 a 279,
ordenados por daño medio), cura (81, 108, 143), buff (subidas de características) y movimiento
(4, 5, 6, 8). No relanza un buff que siga activo y solo se buffa si le quedan PA para el ataque más
barato. Para acercarse busca casilla por la distancia andando (rodea muros y combatientes). No
ataca con el arma ni invoca.

Además, hasta 3 **hechizos prioritarios** (ids de hechizos que tenga el personaje): en cada
decisión de ataque se prueban primero, en ese orden. Todos los demás hechizos del personaje están
disponibles. Las decisiones que tienen que elegir al azar usan el `Random` de la semilla del
combate, no `Formulas.random`.

El fantasma pierde si gana menos de la mitad de las veces que en vivo (decisión 6): se mira con
`.liga stats` (victorias de atacantes contra fantasmas por división) y se mejora la IA.

## Registro de combates (sprint 44, T5)

Cada combate puntuado deja una fila en `pippop_league_fights`. Al entrar con un personaje, el
servidor manda `YKZ|L` con las defensas de su fantasma que aún no ha visto (como mucho 20, de la más
nueva a la más vieja) y las marca vistas; si hay alguna, además un mensaje de chat «Tu fantasma ha
defendido N veces mientras no estabas: X victorias, Y derrotas (Elo ±Z)».

## Datos

Todas en `demonis_game`. El game las crea al arrancar si faltan (como las donaciones); también van
en `server/docker/db-init/20-migrations.sql`.

- `pippop_ghost_snapshots (player_id, version, account_id, hash, payload mediumtext, created_at,
  PK (player_id, version))`.
- `pippop_league_players (player_id PK, account_id, rating, fights, wins, losses, season,
  ai_profile char(1), ai_spells varchar(32), updated_at)`. `season` dice de qué temporada son
  `fights`, `wins` y `losses`; si no es la actual, cuentan como 0.
- `pippop_league_fights (id auto, season, started_at, duration_ms, mode 'live'|'ghost',
  attacker_id, attacker_account, defender_id, defender_account, winner_id, attacker_before,
  attacker_after, defender_before, defender_after, snapshot_version, seed, attacker_spells int,
  defender_spells int, defender_seen tinyint)`. Índices por `(defender_id, defender_seen)`,
  `(attacker_id, started_at)` y `(season)`.
- `pippop_league_seasons (id varchar(7) PK, opened_at, closed_at)`.
- `pippop_league_history (season, player_id, account_id, position, rating, division, wins,
  losses, points, PK (season, player_id))`.

## Protocolo

Paquetes propios de Pippop con el prefijo `YKZ|` (los `Y...|` son los de Demonis). Campos separados
por `|`; listas con `~` entre elementos y `;` entre campos. Los nombres de personaje no llevan
ninguno de esos caracteres.

### Cliente a servidor

| Paquete | Qué |
|---|---|
| `YKZ\|I` | Pide el estado: el servidor contesta `R`, `C` y `S` |
| `YKZ\|J` | Entrar en la cola puntuada |
| `YKZ\|Q` | Salir de la cola |
| `YKZ\|C\|<perfil>\|<hechizos>` | Configura el fantasma: perfil `a`, `d` o `r` y hasta 3 ids de hechizo separados por `,` (vacío si ninguno) |
| `YKZ\|T\|<ámbito>\|<filtro>\|<página>` | Clasificación: ámbito `g` (general, filtro vacío), `d` (filtro = id de división) o `c` (filtro = id de clase); página desde 0, 20 por página |
| `YKZ\|P\|<idPersonaje>` | Perfil de un personaje de la clasificación |

### Servidor a cliente

| Paquete | Qué |
|---|---|
| `YKZ\|R\|<temporada>\|<elo>\|<división>\|<victorias>\|<derrotas>\|<ataquesHoy>\|<ataquesMax>\|<posición>` | Mi puntuación en la temporada; posición 0 si no tiene combates |
| `YKZ\|C\|<perfil>\|<hechizos>` | Configuración actual del fantasma |
| `YKZ\|S\|<estado>\|<segundos>` | Cola: estado `idle`, `live` (buscando en vivo) o `ghost` (buscando fantasma); segundos en la cola |
| `YKZ\|M\|<modo>\|<idRival>\|<nombre>\|<clase>\|<nivel>\|<elo>\|<división>` | Rival encontrado: modo `live` o `ghost`. Llega antes del `GJK` del combate |
| `YKZ\|E\|<modo>\|<ganado>\|<cambio>\|<elo>\|<división>` | Resultado para el atacante o el jugador en vivo: ganado `1`/`0`, cambio con signo (`+12`, `-9`) |
| `YKZ\|D\|<atacante>\|<clase>\|<nivel>\|<ganado>\|<cambio>\|<elo>\|<división>` | Una defensa de mi fantasma recién acabada (si estoy conectado); ganado es del fantasma |
| `YKZ\|L\|<defensas>` | Defensas no vistas: cada una `<fecha epoch s>;<atacante>;<clase>;<nivel>;<ganado>;<cambio>`, separadas por `~`; vacío si no hay |
| `YKZ\|T\|<ámbito>\|<filtro>\|<página>\|<total>\|<filas>` | Clasificación; `total` es el número de filas del ámbito y la posición es la de dentro del ámbito (división o clase), no la general. Cada fila `<posición>;<idPersonaje>;<nombre>;<clase>;<nivel>;<elo>;<división>;<victorias>;<derrotas>` separadas por `~` |
| `YKZ\|P\|<idPersonaje>\|<nombre>\|<clase>\|<nivel>\|<elo>\|<división>\|<victorias>\|<derrotas>\|<histórico>` | Perfil; histórico: `<temporada>;<división>;<posición>` separados por `~`, de la más reciente a la más vieja, como mucho 12 |
| `YKZ\|X\|<código>` | Rechazo o aviso: `disabled`, `level`, `limit`, `fight`, `busy`, `queued`, `none` (sin rival tras 5 minutos), `notfound` (perfil o página) |

El servidor manda `R` y `C` al entrar con un personaje (junto a `L`) y `R` otra vez tras cada
combate puntuado. `S|idle|0` al salir de la cola por cualquier motivo.

## Comandos de administración

Con el comando `POINTS` (el mismo de las donaciones): `.liga sospechas`, `.liga stats`,
`.liga cerrar` (cierra la temporada ahora, para pruebas) y `.liga elo <personaje> <valor>`.

## Configuración

`game/config.properties`: `league.enabled` (por defecto `false`; el Docker de pruebas lo pone a
`true`), `league.queue.wait_seconds` (30), `league.attacks.per_day` (20),
`league.defenses.per_day` (5), `league.min_level` (20) y `league.same_ip_allowed` (`false`; el
Docker de pruebas lo pone a `true`).
