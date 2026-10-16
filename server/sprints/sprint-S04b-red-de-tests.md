# Sprint S04b: red de tests del servidor antes de partir clases

| Campo              | Valor                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------- |
| Ejecutor principal | Claude. Criterio en qué cubrir (T1, T3); mecánico en los smokes una vez hay fixtures (T2)    |
| Revisión           | Ninguna externa; cada smoke nuevo pasa tres veces seguidas antes de entrar en la suite      |
| Depende de         | S04 `HECHO` (16-oct-2026)                                                                   |
| Carril             | S                                                                                           |
| Desbloquea         | S05 (partir `GameClient`, `Fight` y `Player` con algo que avise si cambia el comportamiento) |

## Objetivo

Al terminar, la suite de smokes recorre de verdad los caminos que S05 va a reescribir: un combate
completo hasta las recompensas, turnos de la IA, oficios y forjamagia, banco, monturas y una
mazmorra. Y hay una medida objetiva de cuánto cubre: la cobertura de líneas (JaCoCo) del game
mientras corre la suite, por clase, con una línea base guardada y un umbral que no puede bajar.

## Contexto mínimo

### Punto de partida (16-oct-2026)

- 20 smokes (`tools/smoke/run_all_demonis.sh`: 19 PASS, 1 SKIP posicional) y 4 ficheros de tests
  unitarios (`CryptManagerTest`, `PathFindingTest`, `FormulasTest`, `PasswordTest`).
- El smoke de combate (`demonis_fight_smoke.py`) juega un turno y se rinde: no llega a la muerte de
  ningún luchador ni al reparto de experiencia, kamas y botín (`GE`).
- Los personajes de prueba: Mully (id 30, nivel 133, cuenta `sl1`) y Ougi (id 36, nivel 200,
  cuenta `sl2`). Los dos están en el grupo 1 (`administration.groups`, todos los comandos).
- Los comandos de administración llegan con el paquete `BA<comando>` (`GameClient.kt:2315`,
  `CommandAdmin.apply`). Hay `TP`, `LEVEL`, `KAMAS`, `ITEM`, `LJOB`, `XPJOB`, `LIFE`, `SPAWN`,
  `ENERGIE`, `RES`... Sirven de fixture sin tocar SQL ni reiniciar el game.

### Qué cuenta como cubierto

Un smoke cubre un comportamiento si **falla** cuando ese comportamiento cambia. No basta con que
el servidor no se caiga: cada smoke comprueba campos concretos del paquete de respuesta (o la fila
de base de datos), con los valores que el servidor da hoy. Lo aleatorio (daño, botín) se comprueba
por estructura y rangos, no por valor.

## Entregables

| Ruta | Qué es |
| --- | --- |
| `docker/coverage.compose.yml` | Override de Compose: monta el `installDist` del host y el agente JaCoCo en el game |
| `tools/smoke/coverage.sh` | Arranca con el override, corre la suite, para el game y genera el informe |
| `game/build.gradle` (tarea `smokeCoverageReport`) | Informe HTML/XML de JaCoCo a partir de `build/jacoco/smoke.exec` |
| `tools/smoke/coverage-baseline.tsv` | Cobertura de líneas por clase de las que toca S05, al cerrar el sprint |
| `tools/smoke/dofus_proto.py` | Helpers nuevos: `admin(g, cmd)`, `parse_ge(...)`, espera de turno |
| `tools/smoke/demonis_*_smoke.py` nuevos | Uno por área de la tabla de T3 |
| `game/test/...` | Tests unitarios de T4 |
| `sprints/reports/sprint-S04b.md` | Informe con la cobertura antes y después |

## Tareas

### T1: medir (Claude, criterio)

JaCoCo como agente en el game del Docker, con las clases del `installDist` del host (las mismas
que analiza el informe). Línea base de la suite actual para `game.GameClient`, `fight.Fight`,
`fight.Fighter`, `client.Player`, `fight.ia.*`, `job.*`, `entity.mount.*`, `common.SocketManager`
y `common.Formulas`. El informe dice qué métodos grandes no ejecuta nadie: de ahí sale el orden
de T3.

### T2: fixtures (Claude, mecánico)

`admin(g, "TP 4 281")` en `dofus_proto.py`, que manda `BA...` y espera la respuesta de consola.
Cada smoke nuevo deja al personaje como lo encontró o lo recoloca al empezar; ninguno depende del
orden de la suite salvo los ya documentados.

### T3: smokes nuevos (Claude, uno por área)

| Área | Smoke | Debe comprobar |
| --- | --- | --- |
| Combate completo | `demonis_fight_end_smoke.py` | Muerte de un monstruo (`GA;103`), fin `GE` con el ganador, experiencia y kamas del jugador en el `GE`, y que el `As` posterior refleja la experiencia nueva |
| IA de monstruos | dentro del anterior | Al menos un turno de monstruo con acción (`GA` de su id: movimiento o hechizo) y el `GTF` de su fin de turno |
| Derrota | `demonis_fight_lose_smoke.py` | Con vida al mínimo: `GE` con el jugador perdedor, pérdida de energía y reaparición |
| Oficios | `demonis_job_smoke.py` | Aprender oficio, recolectar con herramienta, fabricar una receta (`EcK`, objeto nuevo) |
| Forjamagia | dentro del anterior | Aplicar una runa sobre un objeto: respuesta de éxito o fallo y stats del objeto cambiados o no |
| Banco | `demonis_bank_smoke.py` | Abrir el banco, depositar y retirar kamas y un objeto, coste de apertura |
| Monturas | `demonis_mount_smoke.py` | Equipar un certificado, montar y desmontar, nombre, experiencia compartida |
| Mazmorra | `demonis_dungeon_smoke.py` | Entrar, ganar la primera sala y pasar a la siguiente (o la llave consumida si la pide) |

Si un área necesita datos que el dump no tiene (receta, montura, mazmorra jugable), se documenta y
se busca otra del mismo tipo; si no hay ninguna, se apunta en el informe en vez de inventarla.

### T4: tests unitarios de lo que S05 va a mover (Claude, criterio)

Funciones sin estado de `Fight`, `Fighter`, `Formulas` y `Player` que S05 cambiará de sitio
(cálculo de experiencia de combate, reparto de botín, fórmulas de daño y curación, iniciativa).
Solo las que se puedan llamar sin cargar `World`; las demás quedan cubiertas por los smokes.

### T5: cierre

Suite completa tres veces seguidas sin fallos, cobertura final guardada como línea base, informe.

## Criterios de aceptación

```bash
cd server
./gradlew build detekt && tools/unsafe-calls-ratchet.sh && tools/logging-ratchet.sh
tools/smoke/run_all_demonis.sh                  # fail=0, tres veces seguidas
tools/smoke/coverage.sh                         # informe y comparación con coverage-baseline.tsv
```

Objetivo orientativo: cobertura de líneas de `GameClient`, `Fight` y `Player` al menos el doble
de la línea base de T1.

## Fuera de alcance

- Arreglar bugs que destapen los smokes: se apuntan en el informe (y en el backlog si no son
  inmediatos). Excepción: los que impidan escribir el smoke, con su propio commit.
- e2e del cliente: siguen en `client/`.
- Cobertura en CI: el CI no tiene el Docker con los dumps.

## Trampas conocidas

- Los jugadores se cachean en `World`: un `UPDATE` en SQL no cuenta hasta reiniciar el game. Por eso
  las fixtures van por comandos de administración.
- El combate es aleatorio. Un smoke de combate que a veces no termina en N turnos es un smoke malo:
  se ajusta la fixture (nivel, vida, monstruo débil) hasta que gane siempre.
- JaCoCo compara clases por su CRC: el informe tiene que usar exactamente los `.class` que corrieron.

## Preguntas abiertas

| # | Pregunta | Impacto | Opción provisional |
| - | -------- | ------- | ------------------ |
| 1 | ¿Se fija la semilla del `Random` del game para hacer los combates deterministas? | medio | No: cambiaría código de juego; se comprueba por estructura |
| 2 | ¿Los smokes nuevos usan una cuenta propia para no pisar a Mully y Ougi? | bajo | No hay más cuentas en el dump; se reutiliza Mully y se recoloca |
