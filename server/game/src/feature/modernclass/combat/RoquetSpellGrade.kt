package feature.modernclass.combat

import area.map.GameCase
import entity.monster.Monster
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.EffectConstant
import fight.spells.Spell
import fight.spells.SpellGrade
import game.world.World
import java.util.ArrayList
import client.getSortStatBySortIfHas

/** Accrocs, Dofus 2.68 hechizo 13752 / niveles 42588..42590, Roquet 5865 only.
 * Technical invocación hechizo, not a 23rd class hechizo and never persisted to a personaje.
 */
class RoquetSpellGrade private constructor(rank: Int) : SpellGrade(ID, rank, 3, 1, 1, 5, 0, true, false, false, false,
        0, 1, 0, 1, false, ArrayList<Int>(), -1) {

    init {
        // 20% critical -> Retro denominator 5. One cast per target, no cooldown.
        addEffectSpell(Effect(95, ID, rank, minimum(rank, false, false),
                minimum(rank, false, false) + 2, -1, "Pa", 0, 0, false, "", 0, -1, -1))
        addEffectSpell(Effect(95, ID, rank, minimum(rank, false, true),
                minimum(rank, false, true) + 2, -1, "Pa", 0, 0, true, "", 0, -1, -1))
    }

    override fun applySpellEffectToFight(fight: Fight, caster: Fighter?, cell: GameCase,
                                         critical: Boolean, trap: Boolean) {
        if (caster == null || caster.getFight() !== fight
                || !ModernInvocationControl.isMandatory(caster)
                || OuginakRuntimeCatalog.BUSINESS_ROQUET != caster.getDemonisBusinessType()) return
        val target = cell.getFirstFighter()
        if (target == null || target.isDead() || target.getTeam() == caster.getTeam()) return
        // Fuente masks L,M vs J: enemigo invocaciones/monstruos vs enemigo jugadores.
        // Controlled invocaciones have Jugador proxies pero must remain in the L,M branch.
        val playerTarget = target.getPlayer() != null && !target.isInvocation()
        val min = minimum(level, playerTarget, critical)
        Effect.applyDemonisDirectEffect(fight, caster, target, cell, ID, level, 95,
                min, min + 2, -1, 0, critical)
    }

    companion object {
        const val ID = 13752

        @Synchronized
        private fun registeredSpell(): Spell {
            var spell = World.world.getSort(ID)
            if (spell != null) {
                for (rank in 1..3) {
                    if (spell.getStatsByLevel(rank) !is RoquetSpellGrade)
                        throw IllegalStateException("Accrocs spell ID collision: " + ID)
                }
                return spell
            }
            // Existing converted Dofus 2.68 VFX 3913 -> Retro 33913. No loader rewrite.
            spell = Spell(ID, "Accrocs", 33913, "2,0,0", -1, 0)
            for (rank in 1..3) spell.addSortStats(rank, RoquetSpellGrade(rank))
            World.world.addSort(spell)
            return spell
        }

        @JvmStatic
        fun prepare(independentShell: Monster.MobGrade, rank: Int) {
            val bounded = Math.max(1, Math.min(3, rank))
            @Suppress("UNCHECKED_CAST")
            (independentShell.getSpells() as MutableMap<Int, SpellGrade?>)[ID] = registeredSpell().getStatsByLevel(bounded)
        }

        @JvmStatic
        fun actionBudget(roquet: Fighter, rank: Int) {
            roquet.getPlayer()!!.getStats().getEffects()[EffectConstant.STATS_ADD_PA] = 6
            roquet.getPlayer()!!.getStats().getEffects()[EffectConstant.STATS_ADD_PM] = if (rank >= 3) 4 else 3
        }

        @JvmStatic
        fun minimum(rank: Int, playerTarget: Boolean, critical: Boolean): Int {
            val bounded = Math.max(1, Math.min(3, rank))
            return if (playerTarget) 31 + (bounded - 1) * 20 + (if (critical) 10 else 0)
                    else 12 + (bounded - 1) * 6 + (if (critical) 3 else 0)
        }

        /** Reactive child24004 has its own half-daño tabla, not the attacking Ouginak hechizo's rango. */
        @JvmStatic
        fun react(fight: Fight, roquet: Fighter, target: Fighter) {
            val learned = if (roquet.getPlayer() == null) null else roquet.getPlayer()!!.getSortStatBySortIfHas(ID)
            val rank = learned?.level ?: 1
            val playerTarget = target.getPlayer() != null && !target.isInvocation()
            val min = if (playerTarget) (if (rank == 1) 15 else if (rank == 2) 25 else 30) else (if (rank == 1) 6 else if (rank == 2) 9 else 12)
            Effect.applyDemonisDirectEffect(fight, roquet, target, roquet.getCell(), ID, rank, 95, min, min + 1, -1, 0, false)
        }
    }
}
