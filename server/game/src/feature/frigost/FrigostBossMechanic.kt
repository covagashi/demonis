package feature.frigost

import fight.Fighter

interface FrigostBossMechanic {

    fun getBossTemplateId(): Int

    fun onFightStart(context: FrigostFightContext) {
    }

    fun onTurnStart(context: FrigostFightContext, current: Fighter?) {
    }

    fun onTurnEnd(context: FrigostFightContext, current: Fighter?) {
    }

    fun adjustIncomingDamage(context: FrigostFightContext, target: Fighter?, caster: Fighter?, damage: Int): Int {
        return damage
    }

    fun onDamageApplied(context: FrigostFightContext, target: Fighter?, caster: Fighter?, damage: Int) {
    }

    fun onHealApplied(context: FrigostFightContext, target: Fighter?, caster: Fighter?, amount: Int) {
    }

    fun onMoveResolved(context: FrigostFightContext, fighter: Fighter?, fromCellId: Int, toCellId: Int) {
    }

    fun onPushResolved(context: FrigostFightContext, caster: Fighter?, target: Fighter?,
                       fromCellId: Int, toCellId: Int, collision: Boolean) {
    }

    fun onPushCollision(context: FrigostFightContext, caster: Fighter?, pushed: Fighter?,
                        wallTarget: Fighter?, collisionDamage: Int) {
    }

    fun adjustMpRemoval(context: FrigostFightContext, caster: Fighter?, target: Fighter?,
                        requested: Int, computedRemoval: Int, spellId: Int): Int {
        return computedRemoval
    }

    fun onSummonCreated(context: FrigostFightContext, summon: Fighter?, summoner: Fighter?) {
    }

    fun onForcedMoveResolved(context: FrigostFightContext, caster: Fighter?, target: Fighter?,
                             fromCellId: Int, toCellId: Int, effectId: Int, spellId: Int) {
    }

    fun onGlyphCreated(context: FrigostFightContext, caster: Fighter?, centerCellId: Int,
                       spellId: Int, size: Int) {
    }

    fun onGlyphRemoved(context: FrigostFightContext, caster: Fighter?, centerCellId: Int,
                       spellId: Int, size: Int) {
    }

    fun onWeaponHitResolved(context: FrigostFightContext, caster: Fighter?, target: Fighter?,
                            targetCellId: Int) {
    }

    fun onResurrectionResolved(context: FrigostFightContext, target: Fighter?, caster: Fighter?) {
    }

    fun onFighterDeath(context: FrigostFightContext, target: Fighter?, caster: Fighter?) {
    }

    fun resolveSpellTargetCell(context: FrigostFightContext, caster: Fighter?,
                               requestedCellId: Int, spellId: Int): Int {
        return requestedCellId
    }

    fun onInvalidMoveResolution(context: FrigostFightContext, fighter: Fighter?,
                                requestedCellId: Int, resolvedCellId: Int) {
    }
}
