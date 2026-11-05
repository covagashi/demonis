package feature.aggression

/**
 * Pippop sin agresiones (sprint 40, decisión del usuario del 4-nov-2026): nadie pelea sin querer.
 * Los grupos de monstruos no lanzan combate por distancia (`options.monsterAggro`) y un jugador no
 * agrede a otro en el mapa (`options.playerAggression`); el PvP queda en el Kolizeum. Las dos
 * opciones vienen apagadas. Prismas y percepteurs se siguen atacando como en el Java.
 */
object Aggression {

    const val DEFAULT_MONSTER_AGGRO = false
    const val DEFAULT_PLAYER_AGGRESSION = false

    /** Respuesta a un `GA906` cuando la agresión entre jugadores está apagada. */
    const val REFUSED_MESSAGE = "Las agresiones entre jugadores están desactivadas. El PvP se juega en el Kolizeum."

    /** Distancia de agresión efectiva de un grupo: 0 (nunca ataca solo) con la opción apagada. */
    @JvmStatic
    fun aggroDistance(monsterAggro: Boolean, distance: Int): Int = if (monsterAggro) distance else 0

    /**
     * Honor que cuesta bajar las alas (`PlayerAlignment.toggleWings`, 5 % en el Java). Sin
     * agresiones las alas no exponen a nada y el rango queda congelado hasta la liga del sprint 45.
     */
    @JvmStatic
    fun wingsHonorLoss(playerAggression: Boolean, honor: Int): Int = if (playerAggression) honor * 5 / 100 else 0
}
