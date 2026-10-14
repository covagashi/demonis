package feature.frigost

import java.util.Collections
import java.util.EnumSet

class FrigostTriggeredSpellDefinition(
    @get:JvmName("sourceSpellIdProp") val sourceSpellId: Int,
    @get:JvmName("gradeProp") val grade: Int,
    @get:JvmName("effectIdProp") val effectId: Int,
    @get:JvmName("triggeredSpellIdProp") val triggeredSpellId: Int,
    @get:JvmName("filterIdProp") val filterId: Int,
    @get:JvmName("durationProp") val duration: Int,
    @get:JvmName("chanceProp") val chance: Int,
    @get:JvmName("targetModeProp") val targetMode: FrigostTriggeredSpellTargetMode?,
    vararg events: FrigostTriggerEvent?
) {

    private val events: Set<FrigostTriggerEvent>

    init {
        val eventSet = EnumSet.noneOf(FrigostTriggerEvent::class.java)
        if (events != null) {
            for (e in events) if (e != null) eventSet.add(e)
        }
        this.events = Collections.unmodifiableSet(eventSet)
    }

    fun getSourceSpellId(): Int = sourceSpellId

    fun getGrade(): Int = grade

    fun getEffectId(): Int = effectId

    fun getTriggeredSpellId(): Int = triggeredSpellId

    fun getFilterId(): Int = filterId

    fun getDuration(): Int = duration

    fun getChance(): Int = chance

    fun getTargetMode(): FrigostTriggeredSpellTargetMode? = targetMode

    fun getEvents(): Set<FrigostTriggerEvent> = events

    fun listensTo(event: FrigostTriggerEvent?): Boolean = event != null && events.contains(event)
}
