# Informe del sprint 45: liga mensual

**Estado:** HECHO (6-nov-2026). Se hizo junto con el sprint 44 (`sprint-44.md`): mismo diseño
(`../../docs/pvp-fantasma.md`), mismo protocolo `YKZ|` y misma prueba real con bots. Ejecutor:
Opus 5.5 (orquestador); `s45_liga` (Opus 5.5) la puntuación, las temporadas, los límites y el
protocolo del servidor; `s44_cliente` (Sonnet 5.5) la clasificación del cliente.

## Decisiones

| Pregunta del sprint | Decisión | Origen |
|---|---|---|
| 1. Divisiones o una tabla | Seis divisiones por Elo: Bronce, Plata, Oro, Platino, Diamante y Leyenda | Usuario (6-nov-2026) |
| 2. Recompensas | Título de temporada y puntos de tienda (cosméticos): de 25 (Bronce) a 300 (Leyenda), más 150, 100 y 50 para el podio; mínimo 5 combates | Usuario (6-nov-2026); cifras por heurística |
| 3. Reinicio mensual | Parcial: `1000 + (Elo - 1000) / 2` | Usuario (6-nov-2026) |
| 4. Ataques diarios | 20 combates puntuados por personaje y día | Usuario (6-nov-2026) |
| Elo | Inicio 1000, K 40 los 10 primeros combates de la temporada y 24 después | Heurística |
| Zona horaria | `Europe/Madrid` para días y meses | Heurística |
| Títulos | No usan los de Dofus (el cliente web no los pinta): el histórico guarda división y temporada y el cliente compone «Leyenda de noviembre de 2026» | Heurística |
| Alas | Solo el aspecto sale de la división (`getWingGrade`); prisión, conquista y condiciones `PP` siguen con el grado del honor | Orquestador, al unir: el agente de la liga lo había puesto en `getGrade()` para todo el juego |
| Rival repetido | Como mucho 3 combates por pareja y día | Heurística |

## Qué se hizo

- **T1. Elo y divisiones** (`server/game/src/feature/league/LeagueRules.kt`), documentados en
  `../../docs/pvp-fantasma.md`, «Liga».
- **T2. Temporadas** (`LeagueService.kt`, `SqlLeagueStore.kt`): comprobación al arrancar y cada 10
  minutos; cierre idempotente (`pippop_league_seasons`), histórico en `pippop_league_history`,
  puntos por `GamePoints` del sprint 42 y reinicio parcial. `.liga cerrar` para pruebas.
- **T3. Alas**: `Player.getWingGrade()` (`client/PlayerAlignment.kt`) con el grado de la división
  (Bronce 1, Plata 3, Oro 5, Platino 7, Diamante 9, Leyenda 10; Bronce sin combates), usado en el
  `GM` del mapa y del combate y en el clon del fantasma.
- **T4. Clasificación en el cliente**: pestaña «Clasificación» (general, por división y por clase,
  20 por página) y perfil con el histórico de temporadas y sus títulos.
- **T5. Anti abuso**: límites de ataques, defensas y pareja; ni misma cuenta ni misma IP en vivo
  (salvo `league.same_ip_allowed` en el Docker de pruebas); línea `sospecha` en `audit.league` si
  una pareja lleva 5 combates o más con el 90 % para uno, o si el perdedor no lanzó ningún hechizo.
  `.liga sospechas` y `.liga stats` para el administrador (comando `POINTS`).
- Protocolo del servidor (`LeagueProtocol.kt`), despacho en `DemonisPackets.kt`, avisos al entrar
  (`PlayerLifecycle.kt`), salida de la cola al desconectarse (`Account.kt`), configuración
  `league.*` (`Config.kt`, `config.properties.example`; `league.enabled=true` en el Docker) y
  tablas en `server/docker/db-init/20-migrations.sql`.

## Comprobaciones

- **Cierre de temporada con datos simulados** (`server/game/test/feature/league/`, 34 tests: Elo 5,
  divisiones 2, calendario 1, cola y contadores 2, cierre 5, servicio 8, cola con starter falso 9 y
  protocolo 2): posiciones con desempates, mínimo de combates, puntos por división y podio, reinicio
  parcial e idempotencia (cerrar dos veces no reparte dos veces). Con el cálculo en esqueleto,
  9 de los 10 tests de Elo y de cierre fallaban; después, verdes.
- Prueba real: la del sprint 44. Tras cada combate llega `YKZ|E` con el cambio de Elo de K 40
  (`-20` y `+20` entre dos personajes de 1000) y `YKZ|R` actualizado.
- `cd server && ./gradlew build detekt`: BUILD SUCCESSFUL, 104 tests, 0 saltados.
- `cd client && pnpm check`: verde, 460 ficheros y 3833 tests.
- Smokes del servidor (`server/tools/smoke/run_all_demonis.sh`): `pass=29 skip=1 fail=1`, y el
  fallo (`demonis_runeshield_smoke.py`) pasa tras arreglarlo (`PASS: bouclier runique`); en total
  30 de 31 y el saltado de siempre. Tres smokes buscaban textos en francés que el sprint 46 tradujo
  y no eran regresiones de la liga: `smoke_presave.py` («Sauvegarde», ahora «¡Guardado lanzado!»),
  `demonis_fight_lose_smoke.py` (la energía tras « e », ahora « a ») y `demonis_runeshield_smoke.py`
  («Bouclier Runique», ahora «Escudo Rúnico»). Los tres quedan arreglados.

## Desviaciones

- `.liga cerrar` abre la temporada del mes siguiente (no se puede reabrir la misma): tras usarlo, la
  liga va un mes adelantada hasta que el calendario la alcanza. Solo para pruebas.
- Las posiciones de la clasificación por división o por clase son las de dentro de ese ámbito.
- Configurar el fantasma crea la fila en la liga, así que el personaje ya puede salir como rival
  aunque no haya peleado.
- `YKZ|S` se manda al entrar, al pasar a buscar fantasma, al salir y con `YKZ|I`, no en cada tick;
  el cliente cuenta los segundos.

## Dudas abiertas

- Las cifras de puntos de tienda por división son provisionales; se pueden cambiar en
  `Division` (`LeagueRules.kt`) sin tocar el protocolo.
