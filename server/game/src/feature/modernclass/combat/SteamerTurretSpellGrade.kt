package feature.modernclass.combat
import area.map.GameCase
import common.PathFinding
import common.SocketManager
import entity.monster.Monster
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.Spell
import fight.spells.SpellGrade
import game.world.World
import java.util.ArrayList
import java.util.HashSet
import client.teleport

/** Explicit semantic mapping of seis combate-only turret acciones. SQL Ids verificado
 * unused in steamer-technical-id-collision-check.json; never character progression. */
class SteamerTurretSpellGrade private constructor(
        private val name: String, private val business: String, private val data: SteamerChildData.Rank,
        id: Int, rank: Int) :
        SpellGrade(id, rank, data.pa, data.minRange, data.range, if (data.criticalChance == 0) 0 else Math.max(2, 100 / data.criticalChance), 0,
                false, data.los, false, false, data.casts, data.perTarget, 0, 1, false, ArrayList<Int>(), -1) {

    private constructor(id: Int, rank: Int, name: String, business: String) :
            this(name, business, SteamerChildData.rank(name, if (name == "BARYCENTRE") 1 else rank, false), id, rank)

    fun criticalChance(): Int {
        return data.criticalChance
    }

    fun canTarget(f: Fight?, caster: Fighter?, cell: GameCase?): Boolean {
        if (f == null || caster == null || cell == null || !ModernInvocationControl.isMandatory(caster)
                || business != caster.getDemonisBusinessType() || SteamerTurretManager.INSTANCE.evolution(f, caster) != 3) return false
        return accepts(caster, cell)
    }

    private fun accepts(caster: Fighter, cell: GameCase): Boolean {
        val target = cell.getFirstFighter()
        if (name == "BARYCENTRE" || name == "SEXTANT") return cell === caster.getCell()
        if (name == "FARO") return cell.isWalkable(true)
        if (target == null || target.isDead() || target === caster) return false
        if (name == "ESPADON") return target.getTeam() != caster.getTeam()
        if (name == "MAINTENANCE") return target.getTeam() == caster.getTeam()
        return true
    }

    override fun applySpellEffectToFight(fight: Fight, caster: Fighter?, cell: GameCase, critical: Boolean, trap: Boolean) {
        if (canTarget(fight, caster, cell)) execute(fight, caster!!, cell, critical)
    }

    private fun execute(fight: Fight, caster: Fighter, cell: GameCase, critical: Boolean) {
        val target = cell.getFirstFighter()
        val stage = SteamerTurretManager.INSTANCE.evolution(fight, caster)
        if (name == "BARYCENTRE") {
            barycentre(fight, caster, stage, spellID, level)
            return
        }
        if (name == "SEXTANT") {
            reflect(fight, caster)
            return
        }
        if (name == "FARO") {
            Effect.applyDemonisReveal(fight, caster, cell, 3, spellID)
            return
        }
        val rank = SteamerChildData.rank(name, level, critical)
        for (e in rank.effects) {
            if (e.target.contains("*E134") && stage != 2 || e.target.contains("*E135") && stage != 3
                    || e.target.contains("*e134") && stage == 2 || e.target.contains("*e135") && stage == 3) continue
            if (e.id == 2828) Effect.applyDemonisDirectEffect(fight, caster, target, cell, spellID, level, SteamerPortalSpecials.best(caster) - 5, e.min, e.max, -1, 0, critical)
            else if (e.id == 1109) SteamerPortalSupport.healMax(fight, caster, target!!, spellID, e.min)
            else if (e.id == 6) Effect.applyDemonisDirectEffect(fight, caster, target, caster.getCell(), spellID, level, 6, e.min, e.max, -1, 0, false)
        }
    }

    companion object {
        @JvmStatic
        fun isTechnicalId(id: Int): Boolean {
            return id == 29112 || id == 13847 || id == 13844 || id == 29122 || id == 29124 || id == 29126
        }

        @JvmStatic
        fun prepare(shell: Monster.MobGrade, business: String, rank: Int) {
            val rank = Math.max(1, Math.min(3, rank))
            if (SteamerTurretManager.BUSINESS_OFFENSIVE_COURANT == business) {
                add(shell, 29112, rank, "ESPADON", "Espadon", business)
                add(shell, 29122, rank, "HARPONNAGE", "Harponnage", business)
            } else if (SteamerTurretManager.BUSINESS_DEFENSIVE == business) {
                add(shell, 13847, rank, "MAINTENANCE", "Maintenance", business)
                add(shell, 29124, rank, "FARO", "Faro", business)
            } else if (SteamerTurretManager.BUSINESS_TACTICAL == business) {
                add(shell, 13844, rank, "BARYCENTRE", "Barycentre", business)
                add(shell, 29126, rank, "SEXTANT", "Sextant", business)
            } else throw IllegalArgumentException("No semantic turret spell mapping: " + business)
        }

        @Synchronized
        private fun add(shell: Monster.MobGrade, id: Int, rank: Int, key: String, display: String, business: String) {
            var spell = World.world.getSort(id)
            if (spell != null && spell.getStatsByLevel(1) !is SteamerTurretSpellGrade) throw IllegalStateException("Technical turret ID collision: " + id)
            if (spell == null) {
                // Animation remains the native action/effect protocol; client icons/descriptions
                // are supplied by the release's explicit technical-hechizo catalog.
                spell = Spell(id, display, 0, "0,0,0", -1, 0)
                for (n in 1..3) spell.addSortStats(n, SteamerTurretSpellGrade(id, n, key, business))
                World.world.addSort(spell)
            }
            @Suppress("UNCHECKED_CAST")
            (shell.getSpells() as MutableMap<Int, SpellGrade?>)[id] = spell.getStatsByLevel(rank)
        }

        @JvmStatic
        fun runAutonomousTurn(fight: Fight?, turret: Fighter?) {
            if (fight == null || turret == null || turret.isDead() || !SteamerTurretManager.INSTANCE.isTurret(turret) || turret.isControllable()) return
            val id = if (SteamerTurretManager.INSTANCE.isOffensive(turret)) 29112 else if (SteamerTurretManager.INSTANCE.isDefensive(turret)) 13847 else 13844
            val rank = SteamerTurretManager.INSTANCE.summonRank(fight, turret)
            val spell = World.world.getSort(id)!!.getStatsByLevel(rank) as SteamerTurretSpellGrade
            val targets = ArrayList<Fighter>()
            if (id == 13844) targets.add(turret)
            else for (target in fight.getFighters(3)) if (spell.accepts(turret, target.getCell()!!)
                    && (id != 13847 || target.getPdv() < target.getPdvMax())
                    && distance(fight, turret.getCell()!!, target) <= spell.data.range
                    && (!spell.data.los || PathFinding.checkLoSBetween2Cells(fight.getMap(), turret.getCell()!!.getId(), target.getCell()!!.getId()))) targets.add(target)
            targets.sortWith { a, b ->
                val d = Integer.compare(distance(fight, turret.getCell()!!, a), distance(fight, turret.getCell()!!, b))
                if (d != 0) d else Integer.compare(a.getId(), b.getId())
            }
            var count = 0
            for (target in targets) {
                if (turret.isDead() || count >= spell.data.casts || fight.getCurFighterPa() < spell.data.pa) break
                spell.execute(fight, turret, target.getCell()!!, turret.testIfCC(spell.tauxCC, spell))
                fight.setCurFighterPa(fight.getCurFighterPa() - spell.data.pa)
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 102, "" + turret.getId(), turret.getId().toString() + ",-" + spell.data.pa)
                turret.addLaunchedSort(target, spell, turret)
                count++
            }
        }

        /** Rompe el Ame reactive activación: same fuente-defined acción, no PA or manual quota. */
        @JvmStatic
        fun reactToRangedDamage(fight: Fight, turret: Fighter, ally: Fighter, attacker: Fighter?): Boolean {
            val id = if (SteamerTurretManager.INSTANCE.isOffensive(turret)) 29112 else if (SteamerTurretManager.INSTANCE.isDefensive(turret)) 13847 else 13844
            val rank = SteamerTurretManager.INSTANCE.summonRank(fight, turret)
            val spell = World.world.getSort(id)!!.getStatsByLevel(rank) as SteamerTurretSpellGrade
            val target = if (id == 29112) attacker else if (id == 13847) ally else turret
            if (target == null || target.isDead() || !spell.accepts(turret, target.getCell()!!)) return false
            if (id == 13844) {
                val radius = SteamerTurretManager.INSTANCE.evolution(fight, turret) * 2
                if (distance(fight, turret.getCell()!!, ally) > radius && (attacker == null || distance(fight, turret.getCell()!!, attacker) > radius)) return false
            } else if (distance(fight, turret.getCell()!!, target) > spell.data.range
                    || spell.data.los && !PathFinding.checkLoSBetween2Cells(fight.getMap(), turret.getCell()!!.getId(), target.getCell()!!.getId())) return false
            spell.execute(fight, turret, target.getCell()!!, turret.testIfCC(spell.tauxCC, spell))
            return true
        }

        private fun distance(f: Fight, from: GameCase, target: Fighter): Int {
            return PathFinding.getDistanceBetween(f.getMap(), from.getId(), target.getCell()!!.getId())
        }

        private fun barycentre(f: Fight, c: Fighter, stage: Int, spell: Int, rank: Int) {
            val targets = ArrayList<Fighter>()
            val center = c.getCell()
            for (target in f.getFighters(3)) if (target !== c && !target.isDead()) {
                val dx = Math.abs(target.getCell()!!.getModernCoordX() - center!!.getModernCoordX())
                val dy = Math.abs(target.getCell()!!.getModernCoordY() - center.getModernCoordY())
                if ((dx == 0 || dy == 0) && dx + dy <= stage * 2 || dx == dy && dx <= stage) targets.add(target)
            }
            targets.sortWith { a, b -> Integer.compare(distance(f, center!!, b), distance(f, center, a)) }
            for (target in targets) Effect.applyDemonisDirectEffect(f, c, target, center, spell, rank, 5, stage * 2, stage * 2, -1, 0, false)
        }

        private fun at(f: Fight, x: Int, y: Int): GameCase? {
            for (cell in f.getMap().getCases()) if (cell.getModernCoordX() == x && cell.getModernCoordY() == y) return cell
            return null
        }

        private fun reflect(f: Fight, caster: Fighter) {
            val center = caster.getCell()
            val visited = HashSet<Int>()
            for (target in ArrayList(f.getFighters(3))) {
                if (target === caster || visited.contains(target.getId()) || !SteamerPortalSpecials.movable(target)) continue
                val source = target.getCell()
                val dx = source!!.getModernCoordX() - center!!.getModernCoordX()
                val dy = source.getModernCoordY() - center.getModernCoordY()
                if (Math.abs(dx) > 1 || Math.abs(dy) > 1) continue
                val end = at(f, center.getModernCoordX() - dx, center.getModernCoordY() - dy)
                if (end == null || !end.isWalkable(true)) continue
                val other = end.getFirstFighter()
                visited.add(target.getId())
                if (other == null) PortalModernRuntimeCatalog.teleport(f, target, end)
                else if (SteamerPortalSpecials.movable(other)) {
                    visited.add(other.getId())
                    PortalModernRuntimeCatalog.swapFighters(f, target, other)
                }
            }
        }
    }
}
