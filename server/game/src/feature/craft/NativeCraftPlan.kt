// Port de upstream 1.8.102 (feature/craft/NativeCraftPlan.java, sprint S07).
package feature.craft

import client.other.Stats
import game.world.World
import job.JobConstant
import kernel.Constant
import `object`.GameObject
import `object`.ObjectTemplate

/** Detached result only. NEVER use the string GameObject constructor: it saves through ObjectData. */
object NativeCraftPlan {
    @JvmStatic
    fun copy(o: GameObject, quantity: Int): GameObject {
        require(quantity > 0 && quantity < 100000) { "Cantidad fuera de los límites." }
        require(o.javaClass == GameObject::class.java) { "Componente especial: usa el crafteo clásico." }
        val result = GameObject(
            o.getGuid(), o.getTemplate().getId(), quantity, o.getPosition(),
            Stats(HashMap(o.getStats().getMap())), o.CopyEffectStat(),
            HashMap(o.getSoulStat()), HashMap(o.getTxtStat()), o.puit, o.rarity, o.mimibiote,
        )
        result.getSpellStats().clear()
        result.getSpellStats().addAll(o.getSpellStats())
        result.setObvijevanId(o.getObvijevanId())
        result.setObvijevanPos(o.getObvijevanPos())
        result.setObvijevanLook(o.getObvijevanLook())
        return result
    }

    @JvmStatic
    fun supported(t: ObjectTemplate?): Boolean {
        return t != null && t.getType() != Constant.ITEM_TYPE_FAMILIER && t.getType() != Constant.ITEM_TYPE_CERTIF_MONTURE &&
            t.getType() != Constant.ITEM_TYPE_QUETES && t.getId() != 10207
    }

    @JvmStatic
    fun generate(t: ObjectTemplate?, level: Int, cases: Int): GameObject {
        // `t != null` es redundante con supported(t), que ya rechaza null; solo sirve para el smart cast.
        require(t != null && supported(t)) { "Esta receta especial sigue disponible en el crafteo clásico." }
        // Native supported constructor uses the Stats overload above, no side-table writer.
        val result = t.createNewItemWithoutDuplicationForJobs(
            emptyList(), 1, false,
            JobConstant.getChanceByNbrCaseByLvlnormal(level, cases),
        )
        require(result != null && result.getGuid() == -1L) { "Resultado del juego no disponible." }
        return result
    }

    @JvmStatic
    fun matchingStack(bag: Collection<GameObject>, fresh: GameObject): GameObject? {
        for (o in bag) if (World.world.getConditionManager().stackIfSimilar2(o, fresh, true)) return o
        return null
    }
}
