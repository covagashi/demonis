package feature.frigost

import feature.frigost.boss.MansotRoyalMechanic
import feature.frigost.boss.ObsidiantreMechanic
import feature.frigost.boss.RoyalmouthMechanic
import feature.frigost.boss.GrolloumMechanic
import feature.frigost.boss.BenLeRipateMechanic
import feature.frigost.candidate.ComteHarebourgMechanic
import feature.frigost.candidate.GlourselesteMechanic
import feature.frigost.candidate.KlimeMechanic
import feature.frigost.candidate.KolossoMechanic
import feature.frigost.candidate.KorriandreMechanic
import feature.frigost.candidate.MissizFrizzMechanic
import feature.frigost.candidate.NilezaMechanic
import feature.frigost.candidate.SylarghMechanic
import feature.frigost.candidate.TenguGivrefouxMechanic
import java.util.Collections
import java.util.LinkedHashMap

object FrigostMechanicRegistry {

    private val mechanics: Map<Int, FrigostBossMechanic>

    init {
        val registry = LinkedHashMap<Int, FrigostBossMechanic>()
        register(registry, RoyalmouthMechanic())
        register(registry, MansotRoyalMechanic())
        register(registry, BenLeRipateMechanic())
        register(registry, ObsidiantreMechanic())
        register(registry, TenguGivrefouxMechanic())
        register(registry, KorriandreMechanic())
        register(registry, KolossoMechanic())
        register(registry, GlourselesteMechanic())
        register(registry, GrolloumMechanic())
        register(registry, NilezaMechanic())
        register(registry, KlimeMechanic())
        register(registry, SylarghMechanic())
        register(registry, MissizFrizzMechanic())
        register(registry, ComteHarebourgMechanic())
        mechanics = Collections.unmodifiableMap(registry)
    }

    private fun register(registry: MutableMap<Int, FrigostBossMechanic>, mechanic: FrigostBossMechanic) {
        registry.put(mechanic.getBossTemplateId(), mechanic)
    }

    fun get(bossTemplateId: Int): FrigostBossMechanic? = mechanics[bossTemplateId]

    fun isImplemented(bossTemplateId: Int): Boolean = mechanics.containsKey(bossTemplateId)

    fun getImplementedMechanics(): Map<Int, FrigostBossMechanic> = mechanics
}
