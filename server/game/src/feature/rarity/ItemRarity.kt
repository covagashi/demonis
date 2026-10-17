package feature.rarity

import feature.hdv.AutoHdvRules
import fight.spells.EffectConstant
import `object`.GameObject
import `object`.ObjectTemplate
import java.util.*
import java.util.concurrent.ThreadLocalRandom

object ItemRarity {
    enum class Origin { DROP_PVM_NATIVE, DROP_PVM_SMARTLOOT }

    const val COMMON = 100
    const val RARE = 101
    const val EPIC = 102
    const val LEGENDARY = 103

    /** Same weapon family classification as the native inventory filters. No extra effects.
     * Upstream 1.8.102 (ItemRarity.java:13-20). */
    @JvmField val TYPES: Set<Int> = eligibleTypes()
    private fun eligibleTypes(): Set<Int> {
        val types = HashSet(setOf(kernel.Constant.ITEM_TYPE_AMULETTE, kernel.Constant.ITEM_TYPE_ANNEAU, 10, 11, 16, 17))
        for (type in kernel.Constant.ITEM_SUPERTYPE_ARME) types.add(type)
        return java.util.Collections.unmodifiableSet(types)
    }
    @JvmField val SCALABLE: Set<Int> = setOf(118, 119, 123, 124, 125, 126, 174)

    private val PERCENT = intArrayOf(100, 105, 110, 115)
    private val NAMES = arrayOf("Común", "Raro", "Épico", "Legendario")
    private val COLORS = arrayOf("#FFFFFF", "#0070DD", "#A335EE", "#FF8000")

    @JvmStatic
    fun tier(raw: Int): Int = if (raw >= COMMON && raw <= LEGENDARY) raw - COMMON else 0

    @JvmStatic
    fun percent(raw: Int): Int = PERCENT[tier(raw)]

    @JvmStatic
    fun name(raw: Int): String = NAMES[tier(raw)]

    @JvmStatic
    fun color(raw: Int): String = COLORS[tier(raw)]

    @JvmStatic
    fun scale(value: Int, raw: Int): Int = Math.toIntExact((value.toLong() * percent(raw) + 50) / 100)

    /** 10,000 equiprobable slots. Only createPvm llamadas this in production. */
    @JvmStatic
    fun roll(slot: Int): Int {
        if (slot < 0 || slot >= 10000) throw IllegalArgumentException("RNG slot out of bounds")
        return if (slot < 8500) COMMON else if (slot < 9700) RARE else if (slot < 9970) EPIC else LEGENDARY
    }

    @JvmStatic
    fun eligible(t: ObjectTemplate?): Boolean {
        if (feature.runeshield.RuneShieldSystem.isRuneShield(t)) return false // Upstream 1.8.102 (ItemRarity.java:34).
        if (t == null || !TYPES.contains(t.getType()) || t.getStrTemplate() == null || t.getStrTemplate().isEmpty()) return false
        if (AutoHdvRules.internal(t.getId(), t.getName(), t.getStrTemplate(), t.getConditions())) return false
        var positive = false
        for (row in t.getStrTemplate().javaSplit(",")) {
            try {
                val f = row.javaSplit("#"); val id = Integer.parseInt(f[0], 16)
                if (EffectConstant.IS_SPELL_BOOST_EFFECT(id) || (id >= 970 && id <= 975) || id == 2020 || id == 2149) return false
                if (SCALABLE.contains(id) && (Integer.parseInt(f[1], 16) > 0 || Integer.parseInt(f[2], 16) > 0)) positive = true
            } catch (invalid: RuntimeException) {
                return false
            }
        }
        return positive
    }

    /** Creates a fresh unit first, rolls exactly once after eligibility and explicit origin. */
    @JvmStatic
    fun createPvm(t: ObjectTemplate, origin: Origin): GameObject? {
        Objects.requireNonNull(origin, "Explicit PvM origin required")
        val o = t.createNewItem(1, false, 0)
        if (!"false".equals(System.getProperty("demonis.rarity.enabled"), ignoreCase = true) && !java.nio.file.Files.exists(java.nio.file.Paths.get("rarity-disabled.flag")) && eligible(t)) applyFresh(o, roll(ThreadLocalRandom.current().nextInt(10000)))
        return o
    }

    private fun applyFresh(o: GameObject?, raw: Int) {
        if (o!!.getRarity() != COMMON || o.getQuantity() != 1 || !eligible(o.getTemplate())) throw IllegalStateException("Not a fresh eligible instance")
        if (raw < COMMON || raw > LEGENDARY) throw IllegalArgumentException("Unknown V1 rarity")
        for (e in o.getStats().getMap().entries) if (SCALABLE.contains(e.key) && e.value > 0) e.setValue(scale(e.value, raw))
        o.setRarity(raw); o.setModification()
    }

    /** Prueba proceso flag AND staff authorization. No cambio to normal probabilities. */
    @JvmStatic
    fun createDebug(t: ObjectTemplate, raw: Int, staffLevel: Int): GameObject? {
        if (!java.lang.Boolean.getBoolean("demonis.rarity.debug") || staffLevel < 5) throw SecurityException("Rarity debug disabled")
        val o = t.createNewItem(1, false, 0); applyFresh(o, raw); return o
    }

    /** Authorized native jet reset retains a tier; never performs another rarity roll. */
    @JvmStatic
    fun retainOnReroll(old: GameObject, fresh: GameObject?) {
        if (tier(old.getRarity()) > 0) applyFresh(fresh, old.getRarity())
    }

    @JvmStatic
    fun natural(o: GameObject, effect: Int, maximum: Boolean): Int {
        for (row in o.getTemplate().getStrTemplate().javaSplit(",")) try {
            val f = row.javaSplit("#"); if (Integer.parseInt(f[0], 16) != effect) continue
            val min = Integer.parseInt(f[1], 16); val max = Integer.parseInt(f[2], 16); val v = if (maximum && max > 0) max else min
            return if (SCALABLE.contains(effect) && v > 0) scale(v, o.getRarity()) else v
        } catch (ignored: RuntimeException) {
        }
        return 0
    }

    /** Effective template reference only. No template or instancia mutation. */
    @JvmStatic
    fun reference(o: GameObject): String {
        if (tier(o.getRarity()) == 0) return o.getTemplate().getStrTemplate()
        val result = StringJoiner(","); for (row in o.getTemplate().getStrTemplate().javaSplit(",")) {
            val f = row.javaSplit("#").toTypedArray(); try {
                val effect = Integer.parseInt(f[0], 16); if (SCALABLE.contains(effect)) for (i in 1..2) {
                    val v = Integer.parseInt(f[i], 16); if (v > 0) f[i] = Integer.toHexString(scale(v, o.getRarity()))
                }
            } catch (ignored: RuntimeException) {
            }
            result.add(f.joinToString("#"))
        }
        return result.toString()
    }

    @JvmStatic
    fun naturalWeight(o: GameObject, maximum: Boolean): Int {
        var total = 0
        for (row in reference(o).javaSplit(",")) try {
            val f = row.javaSplit("#"); val id = Integer.parseInt(f[0], 16); var weapon = false; for (w in kernel.Constant.ARMES_EFFECT_IDS) if (w == id) weapon = true
            if (weapon) continue
            total += Math.floor(natural(o, id, maximum) * job.JobAction.getPwrPerEffet(id)).toInt()
        } catch (ignored: RuntimeException) {
        }
        return total
    }

    @JvmStatic
    fun description(o: GameObject): Map<String, Any?> = mapOf("raw" to o.getRarity(), "tier" to tier(o.getRarity()), "label" to name(o.getRarity()), "percent" to percent(o.getRarity()), "color" to color(o.getRarity()), "reference" to reference(o))
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

