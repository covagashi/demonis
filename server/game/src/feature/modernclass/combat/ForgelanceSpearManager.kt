/*
Versión: 1.0.121-r148
Author: Demonis contributor
Script/File: ForgelanceSpearManager.java
Descripción: Garantiza una Lanza Inmortal único por Forgelance y centralise invocación, recordatorio y déplacement.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import area.map.GameCase
import feature.modernclass.ModernClassVisualRegistry
import fight.Fight
import fight.Fighter
import client.Player
import entity.monster.Monster
import game.world.World
import common.SocketManager
import client.teleport
import client.setControlledInvocationAppearance
import client.getTotalStatsWithoutFightBuffs
import fight.onFighterDie

class ForgelanceSpearManager private constructor() {
    fun spear(fight: Fight, owner: Fighter): Fighter? {
        return PortalModernRuntimeCatalog.findOwnedBusiness(fight, owner, BUSINESS_SPEAR)
    }

    fun isDisarmed(fight: Fight, owner: Fighter): Boolean {
        val spear = spear(fight, owner)
        return spear != null && !spear.isDead()
    }

    fun summon(fight: Fight, owner: Fighter, cell: GameCase?): Fighter? {
        val existing = spear(fight, owner)
        if (existing != null && !existing.isDead()) return existing
        if (cell == null || !cell.isWalkable(true) || !cell.getFighters().isEmpty()) return null
        val shell = World.world.getMonstre(440)
        if (shell == null) throw IllegalStateException("Missing modern summon shell 440")
        // Local 2.68: 10 vitalidad scaled by dueño nivel + 70% dueño HP (excluding equipment vitalidad).
        val baseHP = Math.max(0, owner.getDemonisBasePdvMax() - owner.getPlayer()!!.getTotalStatsWithoutFightBuffs().getEffect(125))
        val hp = Math.max(1, (10 * (1 + owner.getLvl() / 100.0)).toInt() + (baseHP * .70).toInt())
        val grade = Monster.MobGrade(shell, 1, owner.getLvl(), 0, 0, "0;0;0;0;0;0;0", "0,0,0,0,0", "0;0;0;1", "", hp, 0, 0, 0)
        grade.stats.clear()
        grade.stats[111] = 0
        grade.stats[128] = 0
        grade.setInFightID(fight.getNextLowerFighterGuid())
        val proxy = Player.createSourceDefinedInvocation(fight.getSigIDFighter(), grade, owner)
        proxy.setControlledInvocationAppearance("Lance Immortelle", ModernClassVisualRegistry.FORGELANCE_SPEAR_DEMONIS)
        proxy.setFight(fight)
        val lance = Fighter(fight, proxy)
        lance.setControllable(false)
        lance.setTeam(owner.getTeam())
        lance.setInvocator(owner)
        lance.setDemonisBusinessType(BUSINESS_SPEAR)
        lance.setCell(cell)
        cell.addFighter(lance)
        lance.fullPdv()
        fight.addFighterInTeam(lance, owner.getTeam())
        // Passive Retro entity: no invocación slot and no vacío turno in the timeline.
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 181, "" + owner.getId(), lance.getGmPacket('+', true).substring(3) + ";DM1857=PASSIVE_SPEAR")
        PortalModernRuntimeCatalog.applyState(fight, owner, lance, 27010, 95, -1)
        refresh(fight)
        return lance
    }

    fun recall(fight: Fight, owner: Fighter): Boolean {
        val spear = spear(fight, owner)
        if (spear == null || spear.isDead()) return false
        spear.setPdv(0)
        fight.onFighterDie(spear, owner)
        refresh(fight)
        return true
    }

    fun move(fight: Fight, owner: Fighter, cell: GameCase): Boolean {
        val spear = spear(fight, owner)
        val moved = spear != null && !spear.isDead() && PortalModernRuntimeCatalog.teleport(fight, spear, cell)
        if (moved) refresh(fight)
        return moved
    }

    fun isSpear(t: Fighter?): Boolean {
        return t != null && t.hasDemonisBusinessType(BUSINESS_SPEAR)
    }

    fun isNear(owner: Fighter?, lance: Fighter?): Boolean {
        return owner != null && lance != null && owner.getCell() != null && lance.getCell() != null && Math.max(Math.abs(owner.getCell()!!.getModernCoordX() - lance.getCell()!!.getModernCoordX()), Math.abs(owner.getCell()!!.getModernCoordY() - lance.getCell()!!.getModernCoordY())) <= 1
    }

    fun refresh(fight: Fight?) {
        if (fight == null) return
        for (owner in fight.getFighters(3)) {
            if (owner.isDead() || owner.getInvocator() != null || !feature.dualclass.ClassOwnership.matches(owner, feature.modernclass.ModernClassRegistry.FORGELANCE)) continue
            val lance = spear(fight, owner)
            val remote = lance != null && !lance.isDead()
            state(fight, owner, 3360, !remote && !owner.haveState(3735))
            state(fight, owner, 3361, remote || owner.haveState(3735))
            val near = remote && isNear(owner, lance)
            state(fight, owner, 3589, near)
        }
    }

    fun reduceIncoming(target: Fighter?, value: Int): Int {
        if (target == null || target.getFight() == null) return value
        for (t in target.getFight()!!.getFighters(3)) if (isSpear(t) && !t.isDead() && t !== target && t.getTeam() == target.getTeam() && Math.max(Math.abs(t.getCell()!!.getModernCoordX() - target.getCell()!!.getModernCoordX()), Math.abs(t.getCell()!!.getModernCoordY() - target.getCell()!!.getModernCoordY())) <= 1) return Math.round(value * .9).toInt()
        return value
    }

    companion object {
        @JvmField
        val INSTANCE = ForgelanceSpearManager()
        const val BUSINESS_SPEAR = "FORGELANCE_SPEAR_PORTAL_R133"

        private fun state(f: Fight, owner: Fighter, state: Int, present: Boolean) {
            if (present && !owner.haveState(state)) PortalModernRuntimeCatalog.applyState(f, owner, owner, 27010, state, -1)
            else if (!present && owner.haveState(state)) ModernStateProtocol.remove(f, owner, owner, 27010, state)
        }
    }
}
