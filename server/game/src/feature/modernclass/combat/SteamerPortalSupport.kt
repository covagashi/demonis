package feature.modernclass.combat

import area.map.GameCase
import common.PathFinding
import common.SocketManager
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.SpellGrade
import feature.modernclass.ModernClassEffectRegistry
import java.util.ArrayList
import java.util.Collections
import java.util.HashMap
import java.util.WeakHashMap
import client.teleport

/** Portal Steamer support paths, with semantic targeting/duration complements. */
object SteamerPortalSupport {
    private val SWITCHES: MutableMap<Fight, MutableMap<Int, IntArray>> = Collections.synchronizedMap(WeakHashMap())

    @JvmStatic
    fun isTideSwitch(caster: Fighter?, spell: SpellGrade?, cell: GameCase?): Boolean {
        return spell != null && spell.spellID == 23027 && caster != null && caster.getCell() != null && cell != null && cell.getId() == caster.getCell()!!.getId()
    }

    @JvmStatic
    fun canSwitch(fight: Fight, caster: Fighter): Boolean {
        return switches(fight, caster)[1] < 2
    }

    private fun switches(fight: Fight, caster: Fighter): IntArray {
        synchronized(SWITCHES) {
            val owners = SWITCHES.computeIfAbsent(fight) { HashMap() }
            var count = owners[caster.getId()]
            if (count == null || count[0] != fight.getTurnTotal()) {
                count = intArrayOf(fight.getTurnTotal(), 0)
                owners[caster.getId()] = count
            }
            return count
        }
    }

    @JvmStatic
    fun canTarget(caster: Fighter, alias: Int, cell: GameCase): Boolean {
        val target = cell.getFirstFighter()
        if (PortalModernRuntimeCatalog.isSteamerSummonSpell(alias)) return cell.isWalkable(true) && target == null
        return when (alias) {
            23012 -> canControl(caster, target)
            23018, 23004, 23005, 23036 -> target != null && !target.isDead() && target.getTeam() == caster.getTeam() && target !== caster
            23009 -> target != null && !target.isDead() && target.getTeam() == caster.getTeam() && SteamerTurretManager.INSTANCE.isTurret(target)
            23035 -> target === caster
            23027 -> target != null && !target.isDead() && (target !== caster || canSwitch(caster.getFight()!!, caster))
            else -> cell.isWalkable(true)
        }
    }

    @JvmStatic
    fun apply(fight: Fight, caster: Fighter, cell: GameCase, data: PortalRuntimeData.RankData, critical: Boolean): Boolean {
        if (data.classId != 23) return false
        val target = cell.getFirstFighter()
        when (data.alias) {
            23018 -> {
                evolution(fight, caster, target, data, critical)
                return true
            }
            23035 -> {
                scaphandre(fight, caster, data, critical)
                return true
            }
            23027 -> {
                maree(fight, caster, target, data, critical)
                return true
            }
            23004 -> {
                if (target != null && target.getTeam() == caster.getTeam()) {
                    val distances = ArrayList<Int>()
                    for (line in data.effects(critical).map { PortalModernRuntimeCatalog.canonicalLine(it) }) if (line.startsWith("Avance de ")) distances.add(Integer.parseInt(line.substring(10, line.indexOf(" case"))))
                    if (distances.size != 2) throw IllegalStateException("Aspiration primary branches missing")
                    ZobalPortalOffense.approach(fight, caster, target.getCell()!!, distances[if (SteamerTurretManager.INSTANCE.isTurret(target)) 1 else 0])
                }
                return true
            }
            23005 -> {
                assistance(fight, caster, target, data)
                return true
            }
            23009 -> {
                if (target != null && target.getTeam() == caster.getTeam() && SteamerTurretManager.INSTANCE.isTurret(target)) {
                    SteamerTurretManager.INSTANCE.setAutomatic(fight, target, 2)
                    PortalModernRuntimeCatalog.applyState(fight, caster, target, data.alias, 5294, 2)
                    healMax(fight, caster, target, data.alias, 25)
                }
                return true
            }
            23012 -> {
                compas(fight, caster, cell)
                return true
            }
            else -> return false
        }
    }

    private fun canControl(owner: Fighter?, target: Fighter?): Boolean {
        // Use the existing native controlled-invocación sesión. Passive bombs
        // and spears have no playable turno and must never become companions.
        return owner != null && target != null && !target.isDead() && target.isInvocation()
                && target.getInvocator() === owner && target.getTeam() == owner.getTeam()
                && target.getPlayer() != null && target.getPlayer()!!.isInvocControlable
                && !ForgelanceSpearManager.INSTANCE.isSpear(target)
                && "roublard-bomb" != target.getDemonisBusinessType()
    }

    @JvmStatic
    fun compas(fight: Fight, caster: Fighter, center: GameCase?) {
        val target = if (center == null) null else center.getFirstFighter()
        if (!canControl(caster, target)) return
        if (SteamerTurretManager.INSTANCE.isTurret(target)) SteamerTurretManager.INSTANCE.controlWithCompas(fight, target!!)
        else target!!.setControllable(true)
        target.getFightBuff().removeIf { e -> e.getSpell() == 23012 && e.effectID == 98002 && e.caster === caster }
        target.addBuff(98002, 1, -1, 1, -1, 0, false, 23012, caster, true)
    }

    private fun evolution(fight: Fight, caster: Fighter, target: Fighter?, data: PortalRuntimeData.RankData, critical: Boolean) {
        if (target == null || target.isDead() || target.getTeam() != caster.getTeam()) return
        if (SteamerTurretManager.INSTANCE.isTurret(target)) {
            val previous = SteamerTurretManager.INSTANCE.evolution(fight, target)
            SteamerTurretManager.INSTANCE.evolve(fight, target, 1)
            healMax(fight, caster, target, data.alias, if (previous < 3) 50 else 25)
        } else {
            // maxStack=2, owner scoped; do not delete a second Steamer's buffs.
            val prior = ArrayList<Effect>()
            for (e in target.getFightBuff()) if (e.getSpell() == data.alias && e.effectID == 138 && e.caster === caster) prior.add(e)
            while (prior.size >= 2) target.getFightBuff().remove(prior.removeAt(0))
            val power = ZobalPortalSupport.value(data.effects(critical), "", " Puissance")
            Effect.applyDemonisDirectEffect(fight, caster, target, target.getCell(), data.alias, data.grade, 138, power, power, -1, 2, critical)
        }
    }

    private fun scaphandre(fight: Fight, caster: Fighter, data: PortalRuntimeData.RankData, critical: Boolean) {
        val values = ArrayList<Int>()
        for (line in data.effects(critical).map { PortalModernRuntimeCatalog.canonicalLine(it) }) if (line.startsWith("Bouclier : ")) values.add(Integer.parseInt(line.substring(11, line.indexOf("%"))))
        if (values.size != 2) throw IllegalStateException("Scaphandre primary branches missing")
        for (target in fight.getFighters(3)) if (!target.isDead() && (target === caster || (target.getTeam() == caster.getTeam() && SteamerTurretManager.INSTANCE.isTurret(target)))) {
            target.getFightBuff().removeIf { e -> e.getSpell() == data.alias && e.effectID == ModernClassEffectRegistry.ZOBAL_SHIELD && e.caster === caster }
            target.addDemonisShieldLevelPercent(values[if (target === caster) 0 else 1], 2, caster, data.alias)
        }
        PortalModernRuntimeCatalog.applyState(fight, caster, caster, data.alias, 96, 1)
    }

    private fun maree(fight: Fight, caster: Fighter, target: Fighter?, data: PortalRuntimeData.RankData, critical: Boolean) {
        if (target == null || target.isDead()) return
        if (target === caster) {
            if (!canSwitch(fight, caster)) return
            switches(fight, caster)[1]++
            val high = PortalMechanicStateManager.INSTANCE.toggleSteamerTide(fight, caster)
            caster.setState(5282, if (high) -1 else 0)
            ModernStateProtocol.send(fight, caster, caster, data.alias, 5282, high)
        } else {
            if (caster.haveState(7) || target.haveState(7) || caster.haveState(6) || target.haveState(6)) return
            PortalModernRuntimeCatalog.swapFighters(fight, caster, target)
            if (target.getTeam() != caster.getTeam()) PortalModernRuntimeCatalog.applyLine(fight, caster, target, target.getCell(), data, data.effects(critical)[0], critical, 0)
        }
    }

    private fun assistance(fight: Fight, caster: Fighter, target: Fighter?, data: PortalRuntimeData.RankData) {
        if (target == null || target === caster || target.getTeam() != caster.getTeam() || target.haveState(7) || target.haveState(6)) return
        val dir = PathFinding.getDirBetweenTwoCase(caster.getCell()!!.getId(), target.getCell()!!.getId(), fight.getMap(), true)
        var id = caster.getCell()!!.getId()
        for (i in 0 until 70) {
            id = PathFinding.GetCaseIDFromDirrection(id, dir, fight.getMap(), true)
            val next = fight.getMap().getCase(id)
            if (next == null || next === target.getCell() || !next.isWalkable(true)) break
            if (next.getFighters().isEmpty()) {
                PortalModernRuntimeCatalog.teleport(fight, target, next)
                break
            }
        }
        if (SteamerTurretManager.INSTANCE.isTurret(target)) healMax(fight, caster, target, data.alias, 25)
    }

    @JvmStatic
    fun healMax(fight: Fight, caster: Fighter, target: Fighter, spell: Int, percent: Int) {
        val before = target.getPdv()
        val amount = Math.min(Math.max(0, target.getPdvMax() - before), Math.max(0, target.getPdvMax() * percent / 100))
        target.addPdv(caster, amount)
        val added = target.getPdv() - before
        if (added > 0) SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 100, "" + caster.getId(), target.getId().toString() + "," + added)
    }
}
