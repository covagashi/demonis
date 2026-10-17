// Port de upstream 1.8.102 (fight/preview/CombatPreview.java, sprint S07).
package fight.preview

import area.map.GameCase
import client.Player
import client.getSortStatBySortIfHas
import common.Formulas
import common.SocketManager
import feature.frigost.FrigostRuntime
import feature.frigost.quests.QuestCombats
import feature.frigost.quests.QuestCompanionCritical
import feature.frigost.quests.QuestCompanionSupport
import feature.gladiatrool.GladiaFightRules
import feature.modernclass.ModernClassEffectRegistry
import feature.modernclass.ModernSpellRegistry
import feature.modernclass.combat.EliotropePortalManager
import feature.modernclass.combat.HuppermagePortalRuntime
import feature.modernclass.combat.ModernCombatPreview
import feature.modernclass.combat.PortalMechanicStateManager
import feature.modernclass.combat.RoublardBombManager
import feature.modernclass.combat.SteamerTurretManager
import feature.modernclass.combat.ZobalRuntimeCatalog
import fight.Fight
import fight.Fighter
import fight.isCurAction
import fight.spells.Effect
import fight.spells.EffectConstant
import fight.spells.SpellGrade
import game.handler.javaSplit
import kernel.Constant
import java.util.ArrayList
import java.util.Arrays
import java.util.HashSet
import java.util.LinkedHashMap
import java.util.LinkedHashSet
import java.util.StringJoiner
import java.util.WeakHashMap

/** Protocole de survol en lecture seule : aucun lancer, coût, jet, stockage ou action.
 * Les effets conditionnels non résolus ne sont jamais remplacés par une approximation. */
object CombatPreview {
    private val READS = WeakHashMap<Player, Long>()
    private val BATCH_READS = WeakHashMap<Player, Long>()
    private val DIGITS_9 = Regex("[0-9]{1,9}")
    private val DIGITS_5 = Regex("[0-9]{1,5}")
    private val DIGITS_4 = Regex("[0-9]{1,4}")

    @JvmStatic
    fun receive(player: Player?, packet: String?) {
        if (player == null || packet == null || packet.length > 96) return
        val a = packet.split("|")
        if (a.size != 5 || !DIGITS_9.matches(a[1]) || !DIGITS_9.matches(a[2]) ||
            !DIGITS_5.matches(a[3]) || a[4] != "*" && !DIGITS_4.matches(a[4])) return
        val batch = a[4] == "*"
        val limiter = if (batch) BATCH_READS else READS
        val now = System.nanoTime()
        synchronized(limiter) {
            val last = limiter[player]
            if (last != null && now - last < (if (batch) 1_000_000_000L else 200_000_000L)) return
            limiter[player] = now
        }
        val f = player.fight
        if (f == null || f.isFinish() || f.getMap().getId().toInt() != Integer.parseInt(a[2])) return
        val prefix = "YPV|" + a[1] + "|" + player.getId() + "|" + a[2] + "|" + a[3] + "|" + a[4] + "|"
        synchronized(f) {
            val caster = f.getFighterByPerso(player)
            // Ce getter historique peut réparer l'index : ne pas l'appeler au survol.
            if (caster == null || caster.isDead() || !caster.canPlay() || f.isCurAction()) return
            val spell = player.getSortStatBySortIfHas(Integer.parseInt(a[3]))
            val cell = if (batch) null else f.getMap().getCase(Integer.parseInt(a[4]))
            if (spell == null || !batch && cell == null) return
            try {
                val before = fingerprint(f)
                val result = if (batch) batchDescribe(f, caster, spell) else describe(f, caster, spell, cell)
                if (f !== player.fight || f.isFinish() || !caster.canPlay() || f.isCurAction() || before != fingerprint(f)) return
                SocketManager.send(player, prefix + result)
            } catch (expectedInvalid: RuntimeException) {
                // Como en el Java: cualquier fallo del cálculo responde "unavailable".
                SocketManager.send(player, prefix + "unavailable|")
            }
        }
    }

    /** Target-centered cells only. Arbitrary zone centers retain the hover path.
     * Bound work/output under the fight monitor; no hidden fighter enumeration
     * in the response, RNG, cast, or speculative live-state projection. */
    @JvmStatic
    fun batchDescribe(fight: Fight, caster: Fighter, spell: SpellGrade): String {
        val deadline = System.nanoTime() + 40_000_000L
        val cells = LinkedHashSet<Int>()
        for (t in fight.getFighters(3)) {
            val tc = t.getCell()
            if (!t.isDead() && !t.isHide() && tc != null) cells.add(tc.getId())
        }
        val out = StringJoiner(";")
        var count = 0
        var size = 0
        for (cell in cells) {
            // Un único corte por vuelta (detekt): mismas condiciones y mismo orden que el Java.
            val row = if (count >= 64 || count > 0 && System.nanoTime() > deadline) null
            else cell.toString() + ":" + describe(fight, caster, spell, fight.getMap().getCase(cell)).replace('|', ':')
            if (row == null || size + row.length > 131072) break
            out.add(row)
            size += row.length + 1
            count++
        }
        return "batch|$out"
    }

    @JvmStatic
    fun safeTarget(caster: Fighter?, target: Fighter?, spell: Int): Boolean {
        if (caster == null || target == null || caster.getPlayer() == null || target.getCell() == null) return false
        val f = target.getFight()
        if (f != null && (f.getType() == Constant.FIGHT_TYPE_GLADIATROOL ||
                FrigostRuntime.INSTANCE.hasPreviewContext(f) ||
                PortalMechanicStateManager.INSTANCE.hasPreviewContext(f) ||
                EliotropePortalManager.INSTANCE.hasPreviewContext(f) ||
                RoublardBombManager.INSTANCE.hasPreviewContext(f) ||
                SteamerTurretManager.INSTANCE.hasPreviewContext(f))) return false
        if (spell == 66 || spell == 71 || spell == 196 || spell == 219 || spell == 181 || spell == 200) return false
        if (target.haveState(56) || target.hasBuff(EffectConstant.EFFECTID_SACRIFICE) ||
            target.hasBuff(EffectConstant.EFFECTID_RETURNSPELL) || target.hasBuff(EffectConstant.EFFECTID_DEROBADE) ||
            target.hasDemonisBusinessType(ZobalRuntimeCatalog.BUSINESS_GRIMACE) ||
            QuestCompanionSupport.hasIncomingBuff(target) ||
            QuestCombats.reflection(target, target.getTotalStats().getEffect(EffectConstant.STATS_RETDOM)) > 0) return false
        for (id in Constant.ON_HIT_BUFFS) if (target.hasBuff(id)) return false
        // Le survol ne résout ni déclenchement futur ni quête.
        for (b in target.getFightBuff()) if (b.isOnHitEffect || b.onHitTrigger != null) return false
        for (b in caster.getFightBuff()) if (b.isOnHitEffect || b.onHitTrigger != null) return false
        if (target.getOnHitBuff().isNotEmpty() || caster.getOnHitBuff().isNotEmpty()) return false
        // Ces moteurs peuvent modifier les dégâts hors de la formule arithmétique.
        for (actor in f?.getFighters(3) ?: emptyList<Fighter>())
            for (b in actor.getFightBuff()) if (ModernSpellRegistry.isModernSpell(b.getSpell()) &&
                b.getEffectID() != ModernClassEffectRegistry.ZOBAL_SHIELD &&
                !arithmeticBuff(b.getEffectID())) return false
        return true
    }

    private fun fingerprint(fight: Fight): String {
        val actors = fight.getFighters(3)
        require(actors.size <= 64) { "Too many actors" }
        val s = StringBuilder().append(fight.getCurPlayer()).append(':').append(fight.getCurFighterPa())
        for (f in actors) {
            val cell = f.getCell()
            s.append('|').append(f.getId()).append(',').append(f.isDead()).append(',').append(f.canPlay())
                .append(',').append(cell?.getId() ?: -1).append(',').append(f.getPdv()).append(',').append(f.getPdvMax())
                .append(',').append(f.getTotalStats().getEffects()).append(',').append(f.isHide())
            for (b in f.getFightBuff()) s.append(';').append(b.getEffectID()).append(',').append(b.fixvalue)
                .append(',').append(b.duration).append(',').append(b.args1).append(',').append(b.args2).append(',').append(b.args3)
        }
        return s.toString()
    }

    @JvmStatic
    fun describe(fight: Fight, caster: Fighter, spell: SpellGrade, selected: GameCase?): String {
        if (!ModernSpellRegistry.isModernSpell(spell.getSpellID()) && spell.effects.stream().anyMatch { e -> e.getChance() > 0 })
            return chanceEnvelope(fight, caster, spell, selected)
        return describeResolved(fight, caster, spell, selected, spell.effects)
    }

    private fun describeResolved(fight: Fight, caster: Fighter, spell: SpellGrade, selected: GameCase?, sourceEffects: List<Effect>): String {
        val id = spell.getSpellID()
        val modern = if (ModernSpellRegistry.isModernSpell(id)) ModernCombatPreview.plan(fight, caster, id, spell.level, checkNotNull(selected)) else null
        if (modern != null && modern.status != "ok" && modern.status != "partial") return modern.status + "|"
        val effects = ArrayList(sourceEffects)
        if (modern != null) {
            effects.clear()
            for (h in modern.hits) effects.add(h.descriptor())
        }
        if (effects.size > 64) return "unavailable|"
        var composition = composition(effects)
        if (modern != null) composition = if (modern.status == "partial") 1 else 0
        if (composition < 0) return "conditional|"
        if (composition == 2) return "utility|"
        if (composition == 3) return "deferred|"
        val ranges = LinkedHashMap<Int, Range>()
        val casterRange = Range(caster)
        for (effectIndex in effects.indices) {
            val effect = effects[effectIndex]
            val hit = modern?.hits?.get(effectIndex)
            val e = effect.getEffectID()
            val damage = damageEffect(e)
            val heal = healEffect(e)
            val shield = e == ModernClassEffectRegistry.ZOBAL_SHIELD
            // Non-HP effects no longer veto the entire spell. The preflight
            // below proves that they cannot alter a later numeric line.
            if (if (hit == null) !numeric(effect) else !ModernCombatPreview.numeric(hit)) continue
            val lo = effect.args1
            val hi = if (effect.args2 < lo) lo else effect.args2
            if (lo < 0 || hi > 100000) return "unavailable|"
            val recipients = ArrayList<Fighter?>()
            if (hit != null) recipients.addAll(hit.targets)
            else if (e == 109) recipients.add(caster)
            else for (cell in effect.previewCells(fight, caster, selected)) recipients.add(cell.getFirstFighter())
            for (target in recipients) {
                // Ne révéler aucune cible cachée, même en zone, ni position d'un mort.
                if (target == null || target.isDead() || target.isHide()) continue
                val r = ranges.computeIfAbsent(target.getId()) { if (target === caster) casterRange else Range(target) }
                if (!safeTarget(caster, target, id)) {
                    r.unknown = true
                } else if (damage && (r.hasHeal || r.hasShield || stealEffect(e) && target === caster) || !damage && r.hasDamage) {
                    // L'érosion peut changer le plafond d'un soin/bouclier après des dégâts.
                    // Tant que ce séquencement n'est pas modélisé, refuser la ligne mixte.
                    r.unknown = true
                } else {
                    r.hasDamage = r.hasDamage or damage
                    r.hasHeal = r.hasHeal or heal
                    r.hasShield = r.hasShield or shield
                    val low = Formulas.getAlteredJet(lo, hi, target, caster)
                    val high = if (caster.hasBuff(EffectConstant.EFFECTID_MINIMUMDAMAGE)) low else Formulas.getAlteredJet(hi, hi, target, caster)
                    val branch = if (effect.isCriticalEffect()) 1 else 0
                    for (endpoint in 0 until 2) {
                        val amount = if (endpoint == 0) low else high
                        val index = branch * 2 + endpoint
                        if (damage) {
                            var value = QuestCompanionCritical.calculation(caster, target, branch == 1).use {
                                if (hit != null) ModernCombatPreview.damage(fight, caster, target, hit, amount)
                                else if (e == 82) amount
                                else if (e in 85..89 || e == 671) lifeDamage(caster, target, e, amount)
                                else if (e == 672) punishment(caster, target, amount)
                                else Formulas.previewDamage(fight, caster, target, if (e == 109) -1 else EffectConstant.getElemSwitchEffect(e), amount, id)
                            }
                            if (hit == null && (e in 91..100 || e == 109)) {
                                value = Formulas.applyZobalMeleeDamageModifier(fight, caster, target, value, false, false)
                                value = HuppermagePortalRuntime.adjustFinalDamage(caster, target, value)
                            }
                            if (e != 109 && !(e in 85..89 || e == 671)) value = GladiaFightRules.incomingDamage(fight, target, value)
                            val absorbed = Math.min(r.shield[index], Math.max(0, value))
                            r.shield[index] -= absorbed
                            value -= absorbed
                            value = PortalMechanicStateManager.INSTANCE.previewIncomingDamage(target, caster, value)
                            // Display potential damage, not remaining HP (e.g. a
                            // 500-damage spell on an 8HP Tofu must not read "8").
                            val actual = Math.min(r.hp[index], Math.max(0, value))
                            r.hp[index] -= actual
                            r.damage[index] += Math.max(0, value)
                            if (stealEffect(e)) {
                                val steal = if (caster.haveState(ModernClassEffectRegistry.STATE_ZOBAL_UNHEALABLE)) 0
                                else Math.min(Math.max(0, caster.getPdvMax() - casterRange.hp[index]), Effect.calculateLifeStealHealFromActualDamage(actual))
                                casterRange.hp[index] += steal
                                r.steal[index] += steal
                            }
                        } else if (heal) {
                            var value = Math.max(0, if (hit != null) ModernCombatPreview.heal(caster, target, hit, amount)
                            else if (e == 143) amount + caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_SOIN) - caster.getTotalStats().getEffect(EffectConstant.STATS_REM_SOIN)
                            else effect.previewHeal(caster, target, amount))
                            if (target.haveState(ModernClassEffectRegistry.STATE_ZOBAL_UNHEALABLE)) value = 0
                            val actual = Math.min(Math.max(0, target.getPdvMax() - r.hp[index]), value)
                            r.hp[index] += actual
                            r.heal[index] += actual
                        } else {
                            val value = Fighter.calculateDemonisShieldPercent(target.getPdvMax(), lo)
                            r.gainShield[index] += value
                            r.shield[index] += value
                        }
                    }
                }
            }
        }
        val rows = StringJoiner("!")
        for ((key, r) in ranges) {
            val row = StringBuilder().append(key)
            if (r.unknown) {
                row.append("~unknown")
            } else {
                row.append(if (effects.stream().anyMatch { it.isCriticalEffect() }) "~okc" else "~ok")
                for (values in arrayOf(r.damage, r.heal, r.steal, r.gainShield)) for (v in values) row.append('~').append(v)
            }
            rows.add(row.toString())
        }
        return (if (composition == 1) "partial|" else "ok|") + rows
    }

    private fun numeric(effect: Effect): Boolean {
        val id = effect.getEffectID()
        return ((damageEffect(id) || id == 81 || id == 108 || id == 143) && effect.previewDuration() == 0 ||
            id == ModernClassEffectRegistry.ZOBAL_SHIELD && effect.previewDuration() != 0) &&
            effect.trigger <= 0 && !effect.isOnHitEffect && effect.onHitTrigger == null
    }

    private fun damageEffect(id: Int): Boolean = id == 82 || id in 85..89 || id in 91..100 || id == 109 || id == 671 || id == 672
    private fun healEffect(id: Int): Boolean = id == 81 || id == 108 || id == 143 || id == 1109 || id == 2998 || id == 2999 || id == 3000
    private fun stealEffect(id: Int): Boolean = id == 82 || id in 91..95
    private fun arithmeticBuff(id: Int): Boolean = id in 111..128 || id == 138 || id in 152..179 || id in 210..219 || id in 240..269 || id == 293 || id == 776 || id == 1172

    // Native HP-based handler, including its integer divisions (not a redesigned
    // formula). Do not scale these values by elemental characteristics.
    private fun lifeDamage(c: Fighter, t: Fighter, effect: Int, amount: Int): Int {
        var elem = EffectConstant.getElemSwitchEffect(effect)
        val rp = intArrayOf(214, 210, 211, 213, 212)
        val rf = intArrayOf(241, 242, 243, 240, 244)
        val pvpP = intArrayOf(254, 250, 251, 253, 252)
        val pvpF = intArrayOf(264, 260, 261, 263, 262)
        if (elem < 0 || elem > 4) elem = 0
        var resist = t.getTotalStats().getEffect(rp[elem])
        var fixed = t.getTotalStats().getEffect(rf[elem])
        if (t.getPlayer() != null) {
            resist += t.getTotalStats().getEffect(pvpP[elem])
            fixed += t.getTotalStats().getEffect(pvpF[elem])
        }
        var value = c.getPdv() / 100 * amount - fixed
        value -= (value.toFloat() / 100).toInt() * resist
        for (b in t.getBuffsByEffectID(EffectConstant.EFFECTID_REDUCEDAMAGE)) value -= b.fixvalue * (100 + t.getTotalStats().getEffect(126) / 2 + t.getTotalStats().getEffect(118) / 2) / 100
        return Math.max(0, value)
    }

    private fun punishment(c: Fighter, t: Fighter, amount: Int): Int {
        val cos = Math.cos(2 * Math.PI * (c.getPdv().toDouble() / c.getPdvMax() - 0.5))
        var value = (Math.pow(cos + 1, 2.0) / 4 * (amount.toDouble() / 100) * c.getPdvMaxOutFight()).toInt()
        val resistance = t.getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_NEU)
        value -= value * (resistance / 100)
        return Math.max(0, Math.round(value * (1 + c.getTotalStats().getEffect(EffectConstant.STATS_ADD_FINALDMG) / 100.0)).toInt())
    }

    /** Enumerate native mutually-exclusive chance buckets, never sum alternatives.
     * Bounds include the legacy roll=0 no-effect outcome. No RNG is consumed. */
    private fun chanceEnvelope(f: Fight, c: Fighter, spell: SpellGrade, selected: GameCase?): String {
        if (spell.effects.size > 32) return "unavailable|"
        val results = ArrayList<String>()
        val seen = HashSet<String>()
        for (roll in 0 until 100) {
            val effects = ArrayList<Effect>()
            val signature = StringBuilder()
            for (critical in booleanArrayOf(false, true)) {
                var start = 0
                var launched = false
                for (i in spell.effects.indices) {
                    val e = spell.effects[i]
                    if (e.isCriticalEffect() == critical) {
                        val chance = e.getChance()
                        var excluded = false
                        if (chance > 0) {
                            excluded = QuestCombats.randomEffectExcluded(f, c, roll, start, chance) || launched
                            start += chance
                            if (!excluded) launched = true
                        }
                        if (!excluded) {
                            if (e.trigger > 0 || e.onHitTrigger != null || e.isOnHitEffect) return "conditional|"
                            signature.append(i).append(',')
                            effects.add(Effect(e.getEffectID(), spell.getSpellID(), spell.level, e.args1, e.args2, e.args3, e.areaEffect, 0, e.previewDuration(), critical, e.jet, e.effectTarget, -1, -1))
                        }
                    }
                }
            }
            if (seen.add(signature.toString())) {
                if (effects.isEmpty()) {
                    results.add("ok|")
                } else {
                    val s = describeResolved(f, c, spell, selected, effects)
                    if (!s.startsWith("ok|") && !s.startsWith("partial|")) return "conditional|"
                    results.add(s)
                }
            }
        }
        val rows = LinkedHashMap<String, MutableList<IntArray>>()
        val unknown = HashSet<String>()
        val critical = spell.effects.stream().anyMatch { it.isCriticalEffect() }
        for (result in results) for (row in result.split("|")[1].javaSplit("!")) {
            if (row.isNotEmpty()) {
                val a = row.javaSplit("~")
                if (a.size != 18) unknown.add(a[0]) else rows.computeIfAbsent(a[0]) { ArrayList() }
            }
        }
        val out = StringJoiner("!")
        for (id in rows.keys) {
            val min = IntArray(16)
            val max = IntArray(16)
            Arrays.fill(min, Int.MAX_VALUE)
            for (result in results) {
                val values = IntArray(16)
                for (row in result.split("|")[1].javaSplit("!")) {
                    val a = row.javaSplit("~")
                    if (a.size == 18 && a[0] == id) for (i in 0 until 16) values[i] = Integer.parseInt(a[i + 2])
                }
                for (i in 0 until 16) {
                    min[i] = Math.min(min[i], values[i])
                    max[i] = Math.max(max[i], values[i])
                }
            }
            val row = StringBuilder(id)
            if (unknown.contains(id)) {
                row.append("~unknown")
            } else {
                row.append(if (critical) "~okc" else "~ok")
                for (i in 0 until 16) row.append('~').append(if (i % 2 == 0) min[i] else max[i])
            }
            out.add(row.toString())
        }
        for (id in unknown) if (!rows.containsKey(id)) out.add("$id~unknown")
        return "partial|$out"
    }

    // These native handlers change points/range or unrelated stats, not HP,
    // elemental stats, shields, positions or the arithmetic of the hovered hit.
    // Context/on-hit guards in safeTarget remain mandatory for each target.
    private fun independent(effect: Effect): Boolean {
        if (effect.trigger > 0 || effect.isOnHitEffect || effect.onHitTrigger != null) return false
        return when (effect.getEffectID()) {
            77, 78, 101, 111, 127, 128, 168, 169,
            116, 117, 320, 115, 122, 124,
            160, 161, 162, 163, 171, 176, 177, 182 -> true
            else -> false
        }
    }

    /** Full numeric, direct component, utility, deferred, or genuinely conditional.
     * Iterate each native normal/critical branch in its original effect order.
     * Never apply an effect or mutate fighter stats merely to obtain a preview. */
    @JvmStatic
    fun composition(effects: List<Effect>): Int {
        var hasNumeric = false
        var annex = false
        var deferred = false
        for (effect in effects) {
            if (effect.getChance() > 0) return -1 // Native chance scheduler is not a sum.
            hasNumeric = hasNumeric or numeric(effect)
            val id = effect.getEffectID()
            deferred = deferred or ((id in 91..100 || id == 81 || id == 108) && effect.previewDuration() != 0)
        }
        if (!hasNumeric) {
            if (deferred) return 3
            // Do not fabricate zero damage for instant kills, life-based effects,
            // traps or runtime handlers. Plain utility spells have a distinct UI.
            for (effect in effects) if (!independent(effect) && !plainUtility(effect)) return -1
            return 2
        }
        for (i in effects.indices) {
            val effect = effects[i]
            if (numeric(effect)) {
                val id = effect.getEffectID()
                if (id in 85..89 || id == 671 || id == 672) for (j in 0 until i)
                    if (effects[j].isCriticalEffect() == effect.isCriticalEffect() && numeric(effects[j])) return -1
            } else {
                annex = true
                var laterNumeric = false
                for (j in i + 1 until effects.size) if (effects[j].isCriticalEffect() == effect.isCriticalEffect() && numeric(effects[j])) laterNumeric = true
                // A push, stat steal, debuff or state before damage can change its
                // target/geometry/formula. No fake projection of such sequencing.
                if (laterNumeric && !independent(effect)) return -1
            }
        }
        return if (annex) 1 else 0
    }

    private fun plainUtility(effect: Effect): Boolean {
        if (effect.trigger > 0 || effect.isOnHitEffect || effect.onHitTrigger != null) return false
        val id = effect.getEffectID()
        return id == 4 || id == 6 || id == 8 || id == 180 || id == 181 || id == 185 || id == 150 ||
            id in 105..126 && id != 109 || id in 138..145 && id != 141 && id != 143 ||
            id in 152..157 || id in 178..184 || id in 210..219 ||
            id in 240..249 || id in 281..294 || id == 750 || id == 950 || id == 951
    }

    private class Range(target: Fighter) {
        val hp = IntArray(4)
        val shield = IntArray(4)
        val damage = IntArray(4)
        val heal = IntArray(4)
        val steal = IntArray(4)
        val gainShield = IntArray(4)
        var unknown = false
        var hasDamage = false
        var hasHeal = false
        var hasShield = false

        init {
            Arrays.fill(hp, Math.max(0, target.getPdv()))
            var amount = 0
            for (b in target.getFightBuff()) if (b.getEffectID() == ModernClassEffectRegistry.ZOBAL_SHIELD && b.duration != 0) amount += Math.max(0, b.fixvalue)
            Arrays.fill(shield, amount)
        }
    }
}
