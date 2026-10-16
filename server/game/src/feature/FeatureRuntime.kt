package feature

import feature.bot.WorldBotManager
import feature.hdv.AutoHdvManager
import feature.navigation.AutopilotManager
import feature.navigation.WorldNavigation
import feature.stars.StarPersistenceManager
import java.util.HashMap
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("feature.FeatureRuntime")

object FeatureRuntime {

    private val nextErrorLogAt = HashMap<String, Long>()

    fun initialize() {
        WorldNavigation.initialize()
        StarPersistenceManager.initialize()
        WorldBotManager.INSTANCE.initialize()
        AutoHdvManager.INSTANCE.initialize()
    }

    fun update() {
        updateSafely("Autopilot") { AutopilotManager.update() }
        updateSafely("WorldBots") { WorldBotManager.INSTANCE.update() }
        updateSafely("AutoHdv") { AutoHdvManager.INSTANCE.update() }
        updateSafely("Stars") { StarPersistenceManager.update() }
    }

    private fun updateSafely(featureName: String, update: Runnable) {
        try {
            update.run()
        } catch (e: Exception) {
            val now = System.currentTimeMillis()
            val nextLog = nextErrorLogAt.getOrDefault(featureName, 0L)
            if (now >= nextLog) {
                log.error("[v1.5.0] Feature update failed: " + featureName
                    + " (the other features continue to run).")
                log.error("Error en updateSafely", e)
                nextErrorLogAt.put(featureName, now + 60000L)
            }
        }
    }

    fun shutdown() {
        AutopilotManager.shutdown()
        WorldBotManager.INSTANCE.shutdown()
        AutoHdvManager.INSTANCE.shutdown()
        StarPersistenceManager.shutdown()
    }
}
