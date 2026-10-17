# Informe sprint S07: sincronización con upstream 1.8.102

Estado: **HECHO** (17-oct-2026). Ejecutor: Claude, con tres subagentes para la traducción de los
paquetes nuevos más densos (bouclier runique, previsualización de combate, fabricación desde el banco,
exploración de Frigost) y revisión e integración propias.

El game Kotlin hace ahora lo mismo que el Java 1.8.102 de `Demonis/02-game/src`: los 43 ficheros
modificados y los 26 nuevos del delta 1.8.60 a 1.8.102 (las copias `.before-*` no son código). 82
ficheros Kotlin tocados, unas 4.800 líneas añadidas. Las auditorías de la conversión comparan desde
este sprint con el Java 1.8.102.

## Partes

| Parte | Qué | Ficheros nuevos |
| --- | --- | --- |
| A | IA de monstruos: fin de turno sin esperas artificiales (`AbstractIA.runDecision`, `scheduleTerminal`), trazador opcional `MonsterTurnTrace`, Koudanlulk (IA38) que apoya a sus aliados; fallo crítico de arma que gasta PA y solo acaba el turno si se activa `gameplay.combat.weaponCriticalFailureEndsTurn`; escudo porcentual | `fight/ia/MonsterTurnTrace.kt` |
| B | Casilla dedicada de piedra de alma (posición 17): migración de la piedra equipada como arma (`YSS1`), captura, conjuntos rápidos y héroes | `feature/inventory/SoulStoneSlot.kt` |
| C | Bouclier runique (plantilla 19000): rarezas propias, alimentación con runas por intercambio, apariencias, botín de jefes con prospección de grupo, HDV, personaje inicial opcional, comando `.bouclier` | `feature/runeshield/*` (9) |
| D | Previsualización de combate (`YPV`): daños y curas esperados al pasar el ratón, sin tirar dados ni tocar el estado | `fight/preview/CombatPreview.kt`, `feature/modernclass/combat/ModernCombatPreview.kt` |
| E | Fabricación con recursos de la bolsa y del banco (`YCF`), activada solo con el fichero `craft-bank/enabled` | `feature/craft/*` (5) |
| F | Exploración gratuita de Frigost y Sakaï (`.exploration`, por el menú de zaap), precarga del siguiente mapa (`YMP`, desactivada por defecto), terreno moderno de 1.685 mapas, preferencia por la superficie principal en el autopiloto y en la teletransportación por coordenadas | `feature/frigost/FrigostExploration*.kt`, `ExplorationReturnStore.kt`, `FrigostSurfaceIndex.kt`, `feature/navigation/MapPrefetch.kt`, `area/map/ModernTerrainCells.kt`, `ModernTerrainData.kt` |
| G | Sueltos: caducidad de certificados de Dopeul, llaves de mazmorra en `NpcQuestion`, reagrupamiento de equipo (`HeroTeamActions.travel`, también para `.tp`), limpieza por lotes del HDV automático, aura de poder en el `GM`, chat `BM` con enlace a objeto, recibos de forjamagia por libro | |

## Decisiones

- **Contrato con el cliente.** Upstream rechaza `GC` si el cliente no anunció `YSS1` antes. Se porta tal
  cual; el helper de los smokes envía `YSS1` como el cliente de upstream, y el cliente TS lo tendrá que
  hacer (anotado en `client/docs/backlog.md` con los demás paquetes nuevos).
- **Base de datos.** Los dumps 1.8.102 ya traen el esquema nuevo. Para bases importadas de los dumps
  1.8.60, `docker/migrate-1.8.102.sh` aplica `20-migrations.sql` (columna `rune_shield_state`, recibos,
  índices) y recarga desde el dump solo las tablas estáticas que cambiaron, sin tocar personajes ni
  objetos. Comprobado: mismas filas que el dump en mapas (11.911), celdas con script (91.206),
  plantillas (12.216), drops (5.102) y PNJ (928).
- **Política del bouclier.** `server/game/config/rune-shield-policy.json` (copia de la de upstream). El
  game falla al arrancar si no está, como el Java.
- **Terreno moderno como recurso.** El Java lleva 12 MB de literales; aquí es un recurso de 99 KB
  (`modern-terrain-1.8.102.tsv.gz`) del que se reconstruyen exactamente las mismas cadenas (comprobado
  byte a byte).
- **Funciones trasladadas en S05/S05b/S05c que cambian.** Cada una tiene su entrada en
  `tools/audit/s05/moved-allow.tsv` o `s05b/moved-allow.tsv` con la parte de S07 que la cambia.
- **Desviaciones conscientes.** `MonsterTurnTrace` escribe al logger en vez de `System.out`. Los
  `throw` del Java pasan a `require`/`check` (misma excepción). Ningún `!!` nuevo: donde el Java daba
  NPE con un null, el Kotlin lo comprueba (el ratchet baja de 8.029 a 8.005).

## Comprobaciones

```text
./gradlew build detekt                          BUILD SUCCESSFUL
tools/unsafe-calls-ratchet.sh                   game 8005 (presupuesto bajado de 8029), login 158
tools/logging-ratchet.sh                        0 y 0
python3 tools/audit/literal-diff.py             referencia 1.8.102: pendientes=0
python3 tools/audit/traps.py                    referencia 1.8.102: pendientes=0 sobrantes=0
python3 tools/audit/s05/moved-bodies.py         0 diferencias sin permiso
python3 tools/audit/s05b/moved-bodies.py        0 (Player) y 0 (--class Fight)
sg docker -c tools/smoke/run_all_demonis.sh     pass=30 skip=1 fail=0
```

La suite tiene un smoke nuevo, `demonis_runeshield_smoke.py`: crea un bouclier Épique con el comando de
staff, comprueba sus metadatos `RUI1` y su descripción, lo equipa, comprueba que el estado sobrevive a
una reconexión (columna persistida) y lo destruye. A mano: la precarga de mapas responde y
`.exploration` lista las 46 zonas de Frigost y Sakaï.

Por el camino:
- **`smoke_fight.py`:** con la IA nueva, un tofu ataca y se retira detrás de un aliado, y el smoke perdía
  la línea de visión. Ahora, tras un paso, vuelve a intentar el hechizo en el mismo turno (hasta tres
  intentos).
- **`shop`:** falló una vez al no encontrar el PNJ tras teletransportarse; repetido, pasa.

## Pendiente

| # | Qué | Propuesta |
| - | --- | --- |
| 1 | El cliente TS no envía `YSS1` ni usa los paquetes nuevos | Sprint del carril del cliente |
| 2 | Previsualización de combate y fabricación desde el banco sin smoke | Añadirlos cuando el cliente TS los use; la fabricación además está apagada por defecto |
| 3 | Studio sigue fuera (S06) | Sin cambios |
