package feature.frigost.quests

import area.map.GameCase
import common.PathFinding
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.SpellGrade
import java.util.*
import feature.frigost.quests.QuestCompanionProfile.Definition
import feature.frigost.quests.QuestCompanionProfile.Spell
import feature.frigost.quests.QuestCompanionProfile.Rank
import feature.frigost.quests.QuestCompanionProfile.Action
import client.getSortStatBySortIfHas

/** Registered companion aliases only. Native casting still owns AP, alcance,
 * cooldown, turno identity and target eligibility before entering this adapter. */
object QuestCompanionSpells {
    @Volatile
    private var registry: Map<Int, Spell> = Collections.emptyMap()
    private val INFERNO = setOf(25130, 25131, 25132, 25135, 25136, 25137)
    private val STYX = setOf(25139, 25140, 25141, 25142, 25144, 25147)
    private val MANDRIN = setOf(25151, 25153, 25155, 25156, 25158, 25159)
    private val WILL = setOf(25161, 25162, 25163, 25167, 25168, 25169)

    @JvmStatic
    fun install(definitions: Collection<Definition>) {
        val next = LinkedHashMap<Int, Spell>()
        for (d in definitions) for (s in d.spellData) {
            validate(s)
            if (s.companion != d.companion || !d.spells.containsKey(s.nativeId) || next.put(s.nativeId, s) != null) throw IllegalArgumentException("Companion alias ownership mismatch")
        }
        registry = Collections.unmodifiableMap(next)
    }

    @JvmStatic
    fun validate(s: Spell?) {
        if (s == null || s.nativeId <= 0 || !(s.companion == 84 && INFERNO.contains(s.sourceId) || s.companion == 85 && STYX.contains(s.sourceId) || s.companion == 86 && MANDRIN.contains(s.sourceId) || s.companion == 87 && WILL.contains(s.sourceId)) || s.ranks == null || s.ranks.size != (if (s.sourceId == 25137 || s.sourceId == 25144) 1 else 3)) throw IllegalArgumentException("Unsupported companion spell plan")
        var grade = 0
        for (r in s.ranks) {
            if (r.grade != ++grade || r.criticalPercent < 0 || r.criticalPercent > 100 || r.normal.isEmpty() || r.criticalPercent > 0 && r.critical.isEmpty()) throw IllegalArgumentException("Invalid companion spell rank")
            for (variant in listOf(r.normal, r.critical)) for (a in variant) {
                if (s.companion == 87) {
                    if (!setOf(98, 115, 171, 418, 421, 1160).contains(a.effect) || a.min < 0 || a.max < 0 || a.duration < 0 || a.delay != 0 || !setOf("I", "CC").contains(a.trigger) || !setOf("a,A", "A", "C").contains(a.target) || !setOf("P1", "X1", "T1", "C2").contains(a.zone)) throw IllegalArgumentException("Unreviewed Will action: " + s.sourceId + "/" + r.grade)
                    if (a.effect == 1160 && !setOf(25164, 25166, 25493).contains(a.min)) throw IllegalArgumentException("Unreviewed Will helper")
                    continue
                }
                if (s.companion == 86) {
                    if (!setOf(92, 97, 792, 1020, 1160, 406, 1078, 1163).contains(a.effect) || a.min < 0 || a.max < 0 || a.duration < 0 || a.delay < 0 || a.delay > 1 || !setOf("I", "D|DV|PD|DTE|DTB").contains(a.trigger) || !setOf("A", "C", "a", "g", "a,A", "c,A", "g,e583", "a,e583", "C,e583").contains(a.target) || !setOf("P1", "Q1,0,0,0", "L4", "C2", "A1", "C2,1").contains(a.zone)) throw IllegalArgumentException("Unreviewed Mandrin action: " + s.sourceId + "/" + r.grade + " effect=" + a.effect + " target=" + a.target + " zone=" + a.zone)
                    if (a.effect == 792 && a.min != 25492 || a.effect == 1160 && !setOf(25154, 25157, 25160).contains(a.min) || a.effect == 406 && !setOf(25157, 25158).contains(a.value)) throw IllegalArgumentException("Unreviewed Mandrin helper")
                    continue
                }
                if (s.companion == 85) {
                    if (!setOf(6, 8, 91, 96, 111, 138, 950, 951, 792, 1160, 1163, 406).contains(a.effect) || a.min < 0 || a.max < 0 || a.duration < 0 || a.delay != 0 || !setOf("I", "D").contains(a.trigger) || !setOf("a,A", "A", "a", "g", "C").contains(a.target) || !setOf("P1", "Q1,0,0,0", "C2,1", "X1", "Q1", "Q4", "A1").contains(a.zone)) throw IllegalArgumentException("Unreviewed Styx action")
                    if (a.effect == 950 && a.value != 7 && a.value != 4053 || a.effect == 951 && a.value != 4053 || a.effect == 792 && a.min != 25143 || a.effect == 1160 && a.min != 25143 || a.effect == 406 && a.value != 25142) throw IllegalArgumentException("Unreviewed Styx helper")
                    continue
                }
                if (!setOf(99, 94, 950, 776, 1109, 792, 1160, 951).contains(a.effect) || a.min < 0 || a.max < 0 || a.duration < 0 || a.delay < 0 || a.delay > 2 || "I" != a.trigger || !setOf("a,A", "A", "a").contains(a.target) || !setOf("P1", "Q1,0,0,0", "C2,1,0,0", "A1").contains(a.zone)) throw IllegalArgumentException("Unreviewed Inferno action")
                if (a.effect == 950 && a.value != 76 || a.effect == 792 && (s.sourceId != 25136 || a.min != 25563) || a.effect == 1160 && (s.sourceId != 25137 || a.min != 25138) || a.effect == 951 && (s.sourceId != 25137 || a.value != 4052)) throw IllegalArgumentException("Unreviewed Inferno helper")
            }
        }
    }

    @JvmStatic
    fun registered(id: Int): Boolean = registry.containsKey(id)

    @JvmStatic
    fun castAllowed(fight: Fight?, caster: Fighter, grade: SpellGrade?, cell: GameCase?): Boolean {
        if (grade == null) return true
        val s = registry[grade.spellID]; if (s == null) return true
        if (fight == null || cell == null || !owned(caster, s) || caster.cell == null) return false
        val r = rank(s, grade.level); if (r == null) return false
        if (r.needTakenCell && cell.getFirstFighter() == null || r.needFreeCell && cell.getFirstFighter() != null || "HS!7" == r.statesCriterion && caster.haveState(7)) return false
        if (r.castInDiagonal) { val dx = Math.abs(PathFinding.getCellXCoord(fight.getMap(), cell.id) - PathFinding.getCellXCoord(fight.getMap(), caster.cell!!.id)); val dy = Math.abs(PathFinding.getCellYCoord(fight.getMap(), cell.id) - PathFinding.getCellYCoord(fight.getMap(), caster.cell!!.id)); if (dx != dy) return false }
        if (r.globalCooldown > 0) for (f in fight.getFighters(3)) if (f !== caster && f.team == caster.team && QuestCompanionCombat.isCompanion(f)) for (launched in f.getLaunchedSorts()) if (launched.spellId == grade.spellID && launched.cooldown > 0) return false
        return true
    }

    @JvmStatic
    fun criticalPercent(caster: Fighter?, grade: SpellGrade): Int {
        val s = registry[grade.spellID]; if (s == null || !owned(caster, s)) return -1
        val r = rank(s, grade.level); return if (r == null) 0 else QuestCompanionCritical.chance(caster, r.criticalPercent.toDouble()).toInt()
    }

    @JvmStatic
    fun apply(fight: Fight?, caster: Fighter?, selected: GameCase?, id: Int, grade: Int, critical: Boolean): Boolean {
        val s = registry[id]; if (s == null) return false
        if (fight == null || selected == null || !owned(caster, s) || caster!!.fight !== fight || caster.isDead() || caster.hasLeft() || caster.player!!.getSortStatBySortIfHas(id) == null) return true
        val c = caster; val sel = selected
        val rank = rank(s, grade); if (rank == null) return true
        if (c.player!!.getSortStatBySortIfHas(id)!!.level != grade) return true
        val actions = if (critical && rank.critical.isNotEmpty()) rank.critical else rank.normal
        if (s.sourceId == 25161) {
            val enemies = near(fight, c, c.cell!!, 2, false, false)
            for (target in enemies) QuestCompanionCritical.chanceBuff(c, target, -30, 2, id, 1)
            if (enemies.isNotEmpty()) QuestCompanionCritical.chanceBuff(c, c, 5 * enemies.size, 2, id, 1)
            return true
        }
        if (s.sourceId == 25163) {
            QuestCompanionCritical.chanceBuff(c, c, 20, 2, id, 1)
            near(fight, c, c.cell!!, 63, true, false).minWithOrNull(compareBy<Fighter> { f -> PathFinding.getDistanceBetween(fight.getMap(), c.cell!!.id, f.cell!!.id) }.thenBy { f -> val n = fight.getOrderPlaying().indexOf(f); if (n < 0) Integer.MAX_VALUE else n }.thenBy { f -> f.getId() })?.let { f -> QuestCompanionCritical.chanceBuff(c, f, 20, 2, id, 1) }
            return true
        }
        if (s.sourceId == 25167) {
            val base = actions.first { a -> a.effect == 418 && !a.clientOnly }
            val extra = actions.first { a -> a.effect == 418 && a.clientOnly }
            QuestCompanionCritical.eclecticism(c, base.min, extra.min, 3, id, 3); return true
        }
        if (s.sourceId == 25156) {
            val target = sel.getFirstFighter(); val split = target != null && target !== c && target.team == c.team && !target.isDead()
            QuestCompanionSupport.vitalityPercent(fight, c, c, if (split) 10 else 20, 4, id)
            if (split) QuestCompanionSupport.vitalityPercent(fight, c, target, 10, 4, id)
            return true
        }
        if (s.sourceId == 25158) { QuestCompanionSupport.taxation(fight, c, near(fight, c, c.cell!!, 2, true, false), 1, id); return true }
        if (s.sourceId == 25159) { val count = near(fight, c, c.cell!!, 2, false, false).size; if (count > 0) QuestCompanionSupport.shieldLevelPercent(fight, c, c, 100 * count, 2, id); return true }
        if (s.sourceId == 25137 || s.sourceId == 25144) {
            val first = sel.getFirstFighter()
            for (target in QuestCompanionSupport.bounce(fight, c, first, 2, s.sourceId == 25144)) {
                if (s.sourceId == 25137) QuestCompanionSupport.healPercent(fight, c, target, 10)
                else for (a in actions) if (a.effect == 111 || a.effect == 138) { target.fightBuff.removeIf { e -> e.getSpell() == id && e.caster === c && e.effectID == a.effect }; Effect.applyDemonisDirectEffect(fight, c, target, target.cell, id, grade, a.effect, a.min, a.max, -1, a.duration, false) }
            }
            return true
        }
        for (a in actions) {
            // 25563 is cosmetic only; its timed heal is the adjacent1109 line.
            if (a.effect == 1160 && s.sourceId == 25153) { for (target in QuestCompanionSupport.nearestAlignedAllies(fight, c)) QuestCompanionSupport.shieldLevelPercent(fight, c, target, 200, 2, id); continue }
            if (a.effect == 792 || a.clientOnly || a.effect == 406) continue
            for (target in targets(fight, c, sel, a)) {
                if (s.companion == 87 && (a.effect == 115 || a.effect == 171)) QuestCompanionCritical.chanceBuff(c, target, if (a.effect == 115) a.min else -a.min, a.duration, id, rank.maxStack)
                else if (s.companion == 87 && a.effect == 421) QuestCompanionCritical.resistanceLoss(c, target, a.min, a.duration, id, rank.maxStack)
                else if (a.effect == 1109) { if (a.delay > 0) QuestCompanionSupport.delayedHeal(fight, c, target, a.min, a.delay, id) else QuestCompanionSupport.healPercent(fight, c, target, a.min) }
                else if (a.effect == 1163) QuestCompanionSupport.firstDamageMultiplier(fight, c, target, a.min, a.duration, id)
                else if (a.effect == 1020) { if (a.delay > 0) QuestCompanionSupport.delayedShield(fight, c, target, a.min, a.delay, a.duration, id) else QuestCompanionSupport.shieldLevelPercent(fight, c, target, a.min, a.duration, id) }
                else { if (a.duration > 0 && a.effect == 138 && rank.maxStack > 0) { val previous = ArrayList<Effect>(); for (e in target.fightBuff) if (e.getSpell() == id && e.caster === c && e.effectID == a.effect) previous.add(e); while (previous.size >= rank.maxStack) target.fightBuff.remove(previous.removeAt(0)) }; Effect.applyDemonisDirectEffect(fight, c, target, sel, id, grade, a.effect, a.min, a.max, if (a.effect == 950) a.value else -1, a.duration, critical) }
            }
        }
        QuestCompanionCritical.afterCast(c, critical)
        return true
    }

    private fun owned(caster: Fighter?, s: Spell): Boolean = QuestCompanionCombat.isCompanion(caster) && ("FRIGOST_COMPANION_" + s.companion) == caster!!.demonisBusinessType

    private fun rank(s: Spell, grade: Int): Rank? = s.ranks.firstOrNull { r -> r.grade == grade }

    private fun near(fight: Fight, caster: Fighter, center: GameCase, radius: Int, allies: Boolean, includeCaster: Boolean): List<Fighter> {
        val out = ArrayList<Fighter>(); for (f in fight.getFighters(3)) if (!f.isDead() && !f.hasLeft() && f.cell != null && (f.team == caster.team) == allies && (includeCaster || f !== caster) && PathFinding.getDistanceBetween(fight.getMap(), center.id, f.cell!!.id) <= radius) out.add(f); return out
    }

    private fun targets(fight: Fight, caster: Fighter, selected: GameCase, action: Action): List<Fighter> {
        val out = ArrayList<Fighter>()
        val x = PathFinding.getCellXCoord(fight.getMap(), selected.id); val y = PathFinding.getCellYCoord(fight.getMap(), selected.id)
        for (f in fight.getFighters(3)) {
            if (f.isDead() || f.hasLeft() || f.cell == null) continue
            val ally = f.team == caster.team
            if (action.target == "a" && !ally || action.target == "A" && ally || action.target == "g" && (!ally || f === caster) || action.target == "C" && f !== caster) continue
            val dx = Math.abs(PathFinding.getCellXCoord(fight.getMap(), f.cell!!.id) - x); val dy = Math.abs(PathFinding.getCellYCoord(fight.getMap(), f.cell!!.id) - y); val d = dx + dy
            var inside = when {
                action.zone == "P1" -> d == 0
                action.zone!!.startsWith("Q1") -> d == 1
                action.zone == "X1" -> d <= 1
                action.zone == "Q4" -> (dx == 0 || dy == 0) && d > 0 && d <= 4
                else -> d > 0 && d <= 2
            }
            if (action.target == "C") inside = true
            // L4: selected celda and three following celdas in native dirección.
            if (action.zone == "L4") inside = PathFinding.getCellListFromAreaString(fight.getMap(), selected.id, caster.cell!!.id, "Ld").contains(f.cell)
            if (action.zone == "T1") inside = PathFinding.getCellListFromAreaString(fight.getMap(), selected.id, caster.cell!!.id, "Tb").contains(f.cell)
            if (inside) out.add(f)
        }
        out.sortBy { f -> f.getId() }; return out
    }
}
