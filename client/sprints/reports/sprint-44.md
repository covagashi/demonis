# Informe del sprint 44: Kolizeum con fantasmas

**Estado:** HECHO (6-nov-2026). Probado contra el Docker con bots: un jugador solo en la cola
pelea contra el fantasma de otro a los 30 segundos y el dueño recibe la defensa; dos jugadores a la
vez pelean en vivo. Se hizo junto con el sprint 45 (`sprint-45.md`), que comparte diseño, protocolo y
pruebas. Ejecutor: Opus 5.5 (orquestador: diseño, contrato, integración y prueba real);
`s44_fantasma` (Opus 5.5) la instantánea, el combate y la IA; `s45_liga` (Opus 5.5) la cola y la
liga; `s44_cliente` (Sonnet 5.5) el cliente. Cada uno en su worktree, contra el contrato congelado de
`server/game/src/feature/league/LeagueApi.kt`.

## Decisiones

| Pregunta | Decisión | Origen |
|---|---|---|
| 1. Espera antes del fantasma | 30 segundos | Usuario (6-nov-2026) |
| 2. 1 contra 1 o por equipos | Solo 1 contra 1; el Kolizeum 3v3 de `.kolizeum` sigue igual, sin puntos | Usuario (6-nov-2026) |
| Nivel mínimo | 20 | Heurística |
| Qué es «fantasma elegible» | Personaje con fila en la liga (combatió o configuró su fantasma) e instantánea, de otra cuenta, con menos de 5 defensas hoy | Heurística |
| Arma e invocaciones del fantasma | No las usa: solo hechizos de ataque, buffs y curas | Heurística, al backlog |

El diseño completo está en `../../docs/pvp-fantasma.md`.

## Qué se hizo

- **T1. Diseño** en `../../docs/pvp-fantasma.md`: decisiones, Elo, divisiones, temporadas, cola,
  fantasma, IA, registro, tablas, protocolo `YKZ|`, comandos y configuración.
- **T2. Instantánea** (`server/game/src/feature/league/ghost/`): JSON estable con hash SHA-256 y
  versión por personaje en `demonis_game.pippop_ghost_snapshots`. Se guarda al guardar el personaje
  (solo si cambió), al entrar en la cola y al configurar el fantasma; se conservan las 5 últimas
  versiones y las citadas por combates de la temporada.
- **T3. IA** (`fight/ia/type/IAGhost.kt`, decisiones puras en `GhostBrain.kt`): perfiles agresivo,
  defensivo y a distancia, hasta 3 hechizos prioritarios, hechizos clasificados por sus efectos, sin
  relanzar buffs activos, PA reservados para atacar y camino andando hasta el rival. Lo aleatorio usa
  la semilla del combate.
- **Combate** (`GhostFights.kt`, `RankedSession.kt`): 1 contra 1 en los mapas del Kolizeum, tipo
  desafío, sin experiencia, drops, energía ni honor. El fantasma es un clon de la instantánea (doble
  tipo 10 sin invocador, id `-(1_000_000 + id)`), colocado y listo solo. Al acabar, la liga recibe
  el resultado una sola vez y cada jugador vuelve a su sitio. Caminos de `Fight` adaptados: un
  constructor propio, bandera, nadie se une, `GE` propio, aviso en `finally`, abandono en la
  colocación y recuento de hechizos lanzados.
- **T4. Cola combinada** (`feature/league/LeagueQueue.kt`): empareja en vivo cada 2 s por nivel y
  Elo; a los 30 s busca fantasma, con la ventana de nivel creciente, y a los 5 minutos saca al
  jugador.
- **T5. Registro** (`pippop_league_fights`): al entrar, `YKZ|L` con las defensas no vistas y un
  mensaje de chat; con el dueño conectado, `YKZ|D` al momento.
- **T6. Cliente**: protocolo `YKZ|` (`packages/protocol/src/packets/demonis/league.ts`, golden
  `fixtures/golden/demonis/league.jsonl` escrito desde el diseño), estado, selectores e intenciones
  de la liga, ventana «Kolizeum» desde el menú «+» con las pestañas «Combatir», «Mi fantasma» y
  «Clasificación», y tostadas de rival encontrado, resultado, defensa y resumen de la ausencia.
  Contratos en `docs/CONTRACTS.md` (C3 y C4, «Ampliaciones (sprint 44)»).

## Arreglos de la prueba real

La primera vuelta en Docker sacó cinco fallos que los tests unitarios no veían:

1. `Formulas.calculateDamage` (`common/Formulas.kt:1117`) hacía `caster.getMob()!!` para todo
   lanzador que no fuera jugador ni recaudador: con el fantasma cada golpe lanzaba un NPE, se perdía
   y el combate no acababa nunca (100 turnos sin daño). Guarda `getMob() != null`; los monstruos
   siguen igual.
2. La IA se gastaba los PA en buffs (Amplification 84 veces en 100 turnos) y medía la distancia en
   línea recta, así que se atascaba tras un muro. Ahora clasifica por efectos y busca camino andando.
3. `away` contaba como «ocupado» y el game lo pone a `true` en cada desplazamiento.
4. `duelId` vale 0, no -1, en un personaje recién conectado (`PlayerLifecycle.kt:267`); ahora un
   duelo pendiente es `duelId > 0`.
5. Dos bots salen de la misma IP: `league.same_ip_allowed` (solo el Docker de pruebas) deja
   emparejarlos en vivo.

## Comprobaciones

- **Tests de la instantánea** (`server/game/test/feature/league/ghost/`, 22): ida y vuelta del JSON,
  mismo contenido = mismo hash y sin versión nueva, poda, clasificación por efectos, PA reservados,
  alcance, rodear muros y «misma instantánea + misma semilla = mismas decisiones». En rojo antes de
  implementar la poda: 8 tests, 3 fallos (esperaba `[1, 2]` y devolvía `[]`). Los golpes y
  críticos siguen saliendo de `Formulas.random`, así que se reproduce el clon, el mapa, la casilla y
  las decisiones de la IA, no cada tirada de daño.
- **Bot** (`client/tools/bot/e2e/sprint44-ghost.e2e.ts`) contra el Docker, después de reiniciar el
  game y vaciar `pippop_league_fights`:

  ```
  ✓ sprint44 > sprint44 ghost fight when nobody else is queued  127675ms
  ✓ sprint44 > sprint44 live fight when two compatible players queue together  81222ms
  ✓ sprint41 > sprint41 job telemetry  10202ms
  ✓ sprint40 > sprint40 no aggression  6636ms
  Tests  4 passed (4)
  ```

  Fantasma: `YKZ|S|ghost|31`, `YKZ|M|ghost|40|Dctres|8|30|1000|0`, combate de 21 turnos con 19
  golpes del fantasma, `GE...`, `YKZ|E|ghost|0|-20|980|0` para Dcdos y
  `YKZ|D|Dcdos|8|30|1|+20|1020|0` para Dctres, conectado. En vivo: `YKZ|M|live` a los dos y
  `YKZ|E|live|0|-20` y `YKZ|E|live|1|+20`.
- `cd server && ./gradlew build detekt`: BUILD SUCCESSFUL, 104 tests, 0 saltados.
- `cd client && pnpm check`: verde, 460 ficheros y 3833 tests.
- Smokes del servidor (`server/tools/smoke/run_all_demonis.sh`): 30 de 31 y el saltado de siempre, tras arreglar tres smokes que el sprint 46 había roto al traducir sus textos (detalle en `sprint-45.md`).
- Capturas (Chromium, réplica de `hud-world.jsonl` con paquetes de la liga), aprobadas por
  delegación del usuario: `sprint-44/combatir-linux.png`, `sprint-44/fantasma-linux.png`,
  `sprint-44/clasificacion-linux.png`, `sprint-44/perfil-linux.png` y
  `sprint-44/resultado-linux.png`.

## Desviaciones

- El e2e usa Dcdos y Dctres (subidos a nivel 30); Dcuno es nivel 200 y `LEVEL` no baja niveles, así
  que solo administra. Cada ejecución completa gasta 2 de los 3 combates diarios de la pareja: para
  repetirlo el mismo día, vaciar `pippop_league_fights` y reiniciar el game.
- El fantasma no lleva la montura en el aspecto (sus estadísticas sí cuentan).
- Las tostadas se colocan arriba a la derecha para no tapar la ventana.
- La fila «Kolizeum» del menú «+» usa el icono provisional `general.webp`.
- Las claves nuevas no tienen francés; `fr.json` cae a español.

## Dudas abiertas

- Si la IA pierde mucho, la decisión 6 dice mejorarla: se mira con `.liga stats` cuando haya
  jugadores. Con la prueba de bots no hay datos de equilibrio.
