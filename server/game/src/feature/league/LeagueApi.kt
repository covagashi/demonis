package feature.league

import client.Player

/**
 * Contrato entre el combate puntuado (fantasmas, sprint 44) y la liga (sprint 45). Diseño en
 * `docs/pvp-fantasma.md`. La liga decide quién pelea y con qué puntos; el combate monta la pelea,
 * la juega y avisa al acabar. [LeagueHooks] los une al arrancar el game.
 */

/** Configuración de la IA del fantasma que elige su dueño (`YKZ|C`). */
data class GhostConfig(val profile: Char = 'a', val prioritySpells: List<Int> = emptyList()) {
    init {
        require(profile in PROFILES) { "perfil de fantasma desconocido: $profile" }
        require(prioritySpells.size <= MAX_PRIORITY) { "como mucho $MAX_PRIORITY hechizos prioritarios" }
    }

    companion object {
        const val PROFILES = "adr"
        const val MAX_PRIORITY = 3
    }
}

/** Una versión guardada de la instantánea de un personaje. `payload` es el JSON de `docs/pvp-fantasma.md`. */
data class GhostSnapshotRef(
    val playerId: Int,
    val accountId: Int,
    val version: Int,
    val level: Int,
    val classId: Int,
    val name: String,
)

/** Lo que la liga ya ha decidido de un combate puntuado antes de montarlo. */
data class RankedContext(
    val season: String,
    val mode: Mode,
    val attackerId: Int,
    val defenderId: Int,
    val seed: Long,
    /** Solo en [Mode.GHOST]: versión de la instantánea del defensor. */
    val snapshotVersion: Int = 0,
) {
    enum class Mode(val wire: String) { LIVE("live"), GHOST("ghost") }
}

/** Cómo acabó un combate puntuado. `winnerId` es un id de personaje real (nunca el negativo del fantasma). */
data class RankedFightResult(
    val context: RankedContext,
    /** `null` si el combate no acabó con ganador (no cuenta). */
    val winnerId: Int?,
    val durationMs: Long,
    /** Hechizos lanzados por cada lado, para el anti abuso. */
    val attackerSpellsCast: Int,
    val defenderSpellsCast: Int,
)

/** Lo implementa el combate (sprint 44): monta la pelea y devuelve si arrancó. */
interface RankedFightStarter {
    /** Pelea en vivo entre dos jugadores conectados y libres. */
    fun startLive(attacker: Player, defender: Player, context: RankedContext): Boolean

    /** Pelea del atacante contra el fantasma del defensor, montado desde esa versión de la instantánea. */
    fun startGhost(attacker: Player, snapshot: GhostSnapshotRef, config: GhostConfig, context: RankedContext): Boolean
}

/** Lo implementa la instantánea (sprint 44): guardar y leer versiones. */
interface GhostSnapshotStore {
    /** Guarda una versión nueva si el contenido cambió; devuelve la última versión. */
    fun saveIfChanged(player: Player): GhostSnapshotRef?

    fun latest(playerId: Int): GhostSnapshotRef?
}

/** Lo implementa la liga (sprint 45): puntos, registro, avisos y límites. */
interface RankedFightListener {
    fun onRankedFightEnd(result: RankedFightResult)
}

/** Lo implementa la liga: el grado de alas de un personaje alineado según su división. */
interface WingGradeSource {
    fun wingGrade(player: Player): Int
}

object LeagueHooks {
    @Volatile var starter: RankedFightStarter? = null
    @Volatile var snapshots: GhostSnapshotStore? = null
    @Volatile var listener: RankedFightListener? = null
    @Volatile var wings: WingGradeSource? = null
}
