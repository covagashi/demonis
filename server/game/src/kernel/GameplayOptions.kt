/*
Versión: 1.3.7
Author: Demonis contributor
Script/File: GameplayOptions.java
Descripción: Lee las opciones gameplay locales ajoutees a Demonis para la duree de turnos y el curación completo después victoria PvM.
Ejecutar como: Demonis Game
Contexto: Windows x64 / Java 11 / Demonis Game 1.43.7
*/
package kernel;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.util.Properties;

object GameplayOptions {
    private const val TURN_SECONDS_KEY = "gameplay.combat.turnSeconds"
    private const val FULL_HEAL_AFTER_PVM_KEY = "gameplay.player.fullHealAfterPvm"
    private const val DEFAULT_TURN_SECONDS = 60
    private const val MIN_TURN_SECONDS = 5
    private const val MAX_TURN_SECONDS = 300

    @Volatile
    private var loadedTimestamp: Long = Long.MIN_VALUE

    @Volatile
    private var properties: Properties = Properties()

    private fun configFile(): File {
        val local = File("config.properties")
        if (local.isFile) {
            return local
        }
        // GameplayOptions.java:34 caía en una ruta fija de Windows (D:\Programs\...).
        // Aquí: DEMONIS_GAME_CONFIG si está definida; si no, el mismo fichero local
        // (inexistente: se usan los valores por defecto, como hacía el Java sin esa ruta).
        return System.getenv("DEMONIS_GAME_CONFIG")?.let { File(it) } ?: local
    }

    private fun config(): Properties {
        val file = configFile()
        val timestamp: Long = if (file.isFile) file.lastModified() else -1L

        if (timestamp != loadedTimestamp) {
            synchronized(GameplayOptions::class.java) {
                if (timestamp != loadedTimestamp) {
                    var next = Properties()
                    if (file.isFile) {
                        try {
                            FileInputStream(file).use { input -> next.load(input) }
                        } catch (ignored: IOException) {
                            next = Properties()
                        }
                    }
                    properties = next
                    loadedTimestamp = timestamp
                }
            }
        }

        return properties
    }

    @JvmStatic
    fun getTurnDurationMillis(): Int {
        var seconds = integer(config().getProperty(TURN_SECONDS_KEY), DEFAULT_TURN_SECONDS)
        seconds = Math.max(MIN_TURN_SECONDS, Math.min(MAX_TURN_SECONDS, seconds))
        return seconds * 1000
    }

    @JvmStatic
    fun isFullHealAfterPvm(): Boolean {
        val value = config().getProperty(FULL_HEAL_AFTER_PVM_KEY, "false")
        return "true".equals((value?.trim() ?: "false"), ignoreCase = true)
    }

    // Upstream 1.8.102 (GameplayOptions.java:72-91, sprint S07).
    /** Weapon critical failures consume AP; ending the turn is opt-in. */
    @JvmStatic
    fun isWeaponCriticalFailureEndsTurn(): Boolean =
        config().getProperty("gameplay.combat.weaponCriticalFailureEndsTurn", "false").trim().toBoolean()

    /** Attente terminale IA seulement ; les délais d'action restent inchangés. */
    @JvmStatic
    fun getMonsterEndTurnDelayMillis(): Int =
        Math.max(0, Math.min(5000, integer(config().getProperty("gameplay.combat.monsterEndTurnDelayMs"), 500)))

    @JvmStatic
    fun isMonsterTurnTraceEnabled(): Boolean =
        config().getProperty("gameplay.combat.monsterTimingTrace", "false").trim().toBoolean()

    /** Optional map hint only; disabling never disables native movement or Autopilot. */
    @JvmStatic
    fun isMapPrefetchEnabled(): Boolean =
        config().getProperty("gameplay.navigation.mapPrefetchEnabled", "false").trim().toBoolean()

    private fun integer(value: String?, fallback: Int): Int {
        if (value == null) {
            return fallback
        }
        try {
            return value.trim().toInt()
        } catch (ignored: NumberFormatException) {
            return fallback
        }
    }
}
