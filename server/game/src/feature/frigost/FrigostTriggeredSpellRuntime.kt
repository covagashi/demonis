package feature.frigost

import area.map.GameCase
import common.Formulas
import common.SocketManager
import fight.Fight
import fight.Fighter
import fight.spells.Spell
import fight.spells.SpellGrade
import game.GameServer
import game.world.World
import java.util.ArrayList
import java.util.Collections
import java.util.WeakHashMap
import client.getGrade

object FrigostTriggeredSpellRuntime {

    private const val MAX_TRIGGER_DEPTH = 8

    private val states = Collections.synchronizedMap(WeakHashMap<Fight, FightState>())

    fun register(fight: Fight?, owner: Fighter?, sourceCaster: Fighter?, sourceSpellId: Int, grade: Int,
                 effectId: Int, triggeredSpellId: Int, filterId: Int, duration: Int, chance: Int) {
        if (fight == null || owner == null || triggeredSpellId <= 0) {
            return
        }
        val definitions = FrigostTriggeredSpellCatalog.find(
            sourceSpellId, grade, effectId, triggeredSpellId, filterId, duration)
        if (definitions.isEmpty()) {
            return
        }
        val state = states.computeIfAbsent(fight) { FightState() }
        for (definition in definitions) {
            val registration = Registration(owner, sourceCaster, definition, chance)
            state.registerOrRefresh(registration)
        }
    }

    fun onTurnStart(fight: Fight?, current: Fighter?) {
        dispatchOwned(fight, current, FrigostTriggerEvent.TURN_START, current, current)
    }

    fun onTurnEnd(fight: Fight?, current: Fighter?) {
        dispatchOwned(fight, current, FrigostTriggerEvent.TURN_END, current, current)
        val state = states.get(fight)
        state?.decrementOwnerDurations(current)
    }

    fun onWeaponHit(fight: Fight?, caster: Fighter?, target: Fighter?) {
        dispatchOwned(fight, target, FrigostTriggerEvent.WEAPON_HIT, caster, caster)
    }

    fun onSpellHit(fight: Fight?, caster: Fighter?, target: Fighter?) {
        dispatchOwned(fight, target, FrigostTriggerEvent.SPELL_HIT, caster, caster)
    }

    fun onApRemoved(fight: Fight?, caster: Fighter?, target: Fighter?, removed: Int) {
        if (removed > 0) {
            dispatchOwned(fight, target, FrigostTriggerEvent.AP_REMOVED, caster, caster)
        }
    }

    fun onMpRemoved(fight: Fight?, caster: Fighter?, target: Fighter?, removed: Int) {
        if (removed > 0) {
            dispatchOwned(fight, target, FrigostTriggerEvent.MP_REMOVED, caster, caster)
        }
    }

    fun onPushed(fight: Fight?, caster: Fighter?, target: Fighter?) {
        dispatchOwned(fight, target, FrigostTriggerEvent.PUSHED, caster, caster)
    }

    fun onDamage(fight: Fight?, caster: Fighter?, target: Fighter?, damage: Int, melee: Boolean) {
        if (damage <= 0) {
            return
        }
        dispatchOwned(fight, target,
            if (melee) FrigostTriggerEvent.MELEE_DAMAGE else FrigostTriggerEvent.DISTANCE_DAMAGE,
            caster, caster)
    }

    fun onDeath(fight: Fight, dead: Fighter?, killer: Fighter?) {
        val state = states.get(fight)
        if (state == null || dead == null) {
            return
        }
        val snapshot = state.snapshot()
        for (registration in snapshot) {
            if (!registration.definition.listensTo(FrigostTriggerEvent.DEATH)) {
                continue
            }
            if (!matchesDeathFilter(registration, dead)) {
                continue
            }
            val eventActor = killer ?: dead
            fire(fight, state, registration, eventActor, dead)
        }
        state.removeOwner(dead)
    }

    fun cleanup(fight: Fight?) {
        if (fight != null) {
            states.remove(fight)
        }
    }

    private fun dispatchOwned(fight: Fight?, owner: Fighter?, event: FrigostTriggerEvent?,
                              eventActor: Fighter?, targetReference: Fighter?) {
        if (fight == null || owner == null || event == null) {
            return
        }
        val state = states.get(fight) ?: return
        for (registration in state.snapshotForOwner(owner)) {
            if (registration.definition.listensTo(event)) {
                fire(fight, state, registration, eventActor, targetReference)
            }
        }
    }

    private fun fire(fight: Fight, state: FightState, registration: Registration,
                     eventActor: Fighter?, targetReference: Fighter?) {
        if (registration.owner == null || registration.owner.isDead() || state.depth >= MAX_TRIGGER_DEPTH) {
            return
        }
        if (!passesChance(registration)) {
            return
        }
        val targetCellId = resolveTargetCell(registration, eventActor, targetReference)
        val targetCell = fight.getMap().getCase(targetCellId) ?: return
        val grade = resolveTriggeredGrade(registration.definition.getTriggeredSpellId(),
            registration.definition.getGrade())
        if (grade == null) {
            GameServer.a("[FRIGOST-V8] Hechizo activado inencontrable : "
                + registration.definition.getTriggeredSpellId() + " grade " + registration.definition.getGrade())
            return
        }

        state.depth++
        try {
            val sort = grade.spellID.toString() + "," + targetCellId + "," + grade.spriteID + "," +
                grade.level + "," + grade.spriteInfos
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 300,
                registration.owner.getId().toString(), sort)
            grade.applySpellEffectToFight(fight, registration.owner, targetCell, false, false)
        } finally {
            state.depth--
        }
    }

    private fun passesChance(registration: Registration): Boolean {
        val chance = registration.chance
        if (chance <= 0 || chance >= 100) {
            return true
        }
        return Formulas.getRandomValue(1, 100) <= chance
    }

    private fun resolveTargetCell(registration: Registration?, eventActor: Fighter?, targetReference: Fighter?): Int {
        if (registration == null || registration.definition.getTargetMode() == null) {
            return -1
        }
        return when (registration.definition.getTargetMode()) {
            FrigostTriggeredSpellTargetMode.OWNER -> if (registration.owner!!.getCell() == null) -1 else registration.owner.getCell()!!.getId()
            FrigostTriggeredSpellTargetMode.EVENT_ACTOR -> {
                if (eventActor != null && eventActor.getCell() != null) {
                    eventActor.getCell()!!.getId()
                } else if (targetReference == null || targetReference.getCell() == null) {
                    -1
                } else {
                    targetReference.getCell()!!.getId()
                }
            }
            else -> -1
        }
    }

    private fun matchesDeathFilter(registration: Registration, dead: Fighter): Boolean {
        val filterId = registration.definition.getFilterId()
        if (filterId <= 0) {
            return dead.getId() == registration.owner!!.getId()
        }
        val mob = dead.getMob()
        return mob != null && mob.hasTemplate() && mob.template.getId() == filterId
    }

    private fun resolveTriggeredGrade(spellId: Int, preferredGrade: Int): SpellGrade? {
        val spell = World.world.getSort(spellId) ?: return null
        var grade = spell.getStatsByLevel(preferredGrade)
        if (grade != null) {
            return grade
        }
        for (level in Math.min(6, Math.max(1, preferredGrade)) downTo 1) {
            grade = spell.getStatsByLevel(level)
            if (grade != null) {
                return grade
            }
        }
        for (level in 1..6) {
            grade = spell.getStatsByLevel(level)
            if (grade != null) {
                return grade
            }
        }
        return null
    }

    private class FightState {
        private val registrations = ArrayList<Registration>()
        var depth = 0

        fun registerOrRefresh(candidate: Registration) {
            for (existing in registrations) {
                if (existing.sameIdentity(candidate)) {
                    existing.remainingTurns = candidate.remainingTurns
                    return
                }
            }
            registrations.add(candidate)
        }

        fun snapshot(): List<Registration> = ArrayList(registrations)

        fun snapshotForOwner(owner: Fighter?): List<Registration> {
            val result = ArrayList<Registration>()
            for (registration in registrations) {
                if (registration.owner != null && owner != null
                    && registration.owner.getId() == owner.getId()) {
                    result.add(registration)
                }
            }
            return result
        }

        fun decrementOwnerDurations(owner: Fighter?) {
            if (owner == null) {
                return
            }
            val iterator = registrations.iterator()
            while (iterator.hasNext()) {
                val registration = iterator.next()
                if (registration.owner!!.getId() != owner.getId() || registration.remainingTurns < 0) {
                    continue
                }
                registration.remainingTurns--
                if (registration.remainingTurns <= 0) {
                    iterator.remove()
                }
            }
        }

        fun removeOwner(owner: Fighter?) {
            if (owner == null) {
                return
            }
            registrations.removeIf { registration -> registration.owner!!.getId() == owner.getId() }
        }
    }

    private class Registration(owner: Fighter?, sourceCaster: Fighter?,
                               definition: FrigostTriggeredSpellDefinition, effectChance: Int) {
        val owner: Fighter? = owner
        private val sourceCaster: Fighter? = sourceCaster
        val definition: FrigostTriggeredSpellDefinition = definition
        val chance: Int = if (effectChance > 0) effectChance else definition.getChance()
        var remainingTurns: Int = if (definition.getDuration() == 0) 1 else definition.getDuration()

        fun sameIdentity(other: Registration?): Boolean {
            return other != null
                && owner!!.getId() == other.owner!!.getId()
                && definition.getSourceSpellId() == other.definition.getSourceSpellId()
                && definition.getGrade() == other.definition.getGrade()
                && definition.getEffectId() == other.definition.getEffectId()
                && definition.getTriggeredSpellId() == other.definition.getTriggeredSpellId()
                && definition.getFilterId() == other.definition.getFilterId()
                && definition.getTargetMode() == other.definition.getTargetMode()
                && definition.getEvents() == other.definition.getEvents()
        }
    }
}
