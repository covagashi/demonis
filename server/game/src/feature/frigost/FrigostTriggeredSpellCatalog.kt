package feature.frigost

import java.util.ArrayList
import java.util.Collections
import java.util.HashMap
import client.getGrade

object FrigostTriggeredSpellCatalog {

    private val DEFINITIONS = HashMap<String, MutableList<FrigostTriggeredSpellDefinition>>()

    init {
        register(FrigostTriggeredSpellDefinition(4177, 1, 984, 4178, -1, -1, 0, FrigostTriggeredSpellTargetMode.OWNER, FrigostTriggerEvent.TURN_START))
        register(FrigostTriggeredSpellDefinition(4236, 1, 984, 4240, 4159, -1, 0, FrigostTriggeredSpellTargetMode.OWNER, FrigostTriggerEvent.TURN_START))
        register(FrigostTriggeredSpellDefinition(4263, 1, 982, 4266, -1, -1, 0, FrigostTriggeredSpellTargetMode.OWNER, FrigostTriggerEvent.TURN_START))
        register(FrigostTriggeredSpellDefinition(4263, 1, 982, 4267, -1, -1, 0, FrigostTriggeredSpellTargetMode.OWNER, FrigostTriggerEvent.TURN_START))
        register(FrigostTriggeredSpellDefinition(4263, 1, 982, 4268, -1, -1, 0, FrigostTriggeredSpellTargetMode.OWNER, FrigostTriggerEvent.TURN_START))
        register(FrigostTriggeredSpellDefinition(4263, 1, 982, 4269, -1, -1, 0, FrigostTriggeredSpellTargetMode.OWNER, FrigostTriggerEvent.TURN_START))
        register(FrigostTriggeredSpellDefinition(4263, 1, 983, 4265, 1, -1, 0, FrigostTriggeredSpellTargetMode.OWNER, FrigostTriggerEvent.TURN_END))
        register(FrigostTriggeredSpellDefinition(4263, 1, 983, 4270, -1, -1, 0, FrigostTriggeredSpellTargetMode.OWNER, FrigostTriggerEvent.TURN_END))
    }

    @JvmStatic
    fun find(sourceSpellId: Int, grade: Int, effectId: Int,
             triggeredSpellId: Int, filterId: Int, duration: Int): List<FrigostTriggeredSpellDefinition> {
        val result = DEFINITIONS.get(key(
            sourceSpellId, grade, effectId, triggeredSpellId, filterId, duration))
        return result ?: Collections.emptyList()
    }

    private fun register(definition: FrigostTriggeredSpellDefinition) {
        val key = key(definition.getSourceSpellId(), definition.getGrade(), definition.getEffectId(),
            definition.getTriggeredSpellId(), definition.getFilterId(), definition.getDuration())
        DEFINITIONS.getOrPut(key) { ArrayList() }.add(definition)
    }

    private fun key(sourceSpellId: Int, grade: Int, effectId: Int, triggeredSpellId: Int,
                    filterId: Int, duration: Int): String {
        return sourceSpellId.toString() + ":" + grade + ":" + effectId + ":" + triggeredSpellId + ":" + filterId + ":" + duration
    }
}
