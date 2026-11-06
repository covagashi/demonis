/*
Versión: 1.0.121-r146
Author: Demonis contributor
Script/File: Fighter.java
Descripción: Représente un combatiente y centralise los estados temporaires necesarios a los runtimes modernos sin modificar el comportement Retro por defecto.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package fight;

import common.PathFinding;
import fight.spells.*;
import feature.frigost.FrigostRuntime;
import feature.modernclass.ModernClassEffectRegistry;
import feature.modernclass.ModernSpellRegistry;
import feature.modernclass.combat.ModernStateProtocol;
import feature.modernclass.combat.RoublardBombManager;
import feature.modernclass.combat.ZobalRuntimeCatalog;
import feature.modernclass.combat.SteamerTurretManager;
import feature.modernclass.combat.PortalMechanicStateManager;
import org.apache.commons.lang.ArrayUtils;
import area.map.GameCase;
import client.Player;
import client.other.Stats;
import common.Formulas;
import common.SocketManager;
import entity.Collector;
import entity.Prism;
import entity.monster.Monster;
import game.world.World;
import guild.Guild;
import kernel.Constant;

import java.util.*;
import java.util.stream.Collectors;
import client.parsecolortomount
import client.getWingGrade
import client.getValueOfClassObject
import client.getObjetByPos
import client.getInitiative
import client.getTotalStats
import client.refreshStats
import client.getGMStuffString

class Fighter : Comparable<Fighter> {
    @JvmField var nbrInvoc = 0
    @JvmField var inLancer = false
    @JvmField var isStatique = false
    @JvmField var toRebuff = false
    @JvmField var id = 0
    @JvmField var canPlay = false
    @JvmField var fight: Fight? = null
    @JvmField var type = 0;                                // 1 : Personaje, 2 : Mob, 5 : Recaudador
    @JvmField var mob: Monster.MobGrade? = null
    var perso: Player? = null
    private var _double: Player? = null
    @JvmField var collector: Collector? = null
    @JvmField var prism: Prism? = null
    @JvmField var team = -2
    @JvmField var cell: GameCase? = null
    @JvmField var pdvMax = 0
    @JvmField var pdv = 0
    @JvmField var isDead = false
    var hasLeft = false
    var gfxId = 0
    var isHolding: Fighter? = null
    @JvmField var holdedBy: Fighter? = null
    private var oldCible: Fighter? = null
    @JvmField var invocator: Fighter? = null
    @JvmField var levelUp = false
    @JvmField var isDeconnected = false
    private var turnRemaining = 0
    private var nbrDisconnection = 0
    private var isTraqued = false
    var stats: Stats? = null
    @JvmField var curRemovedPa = 0
    @JvmField var curRemovedPm = 0

    var state: MutableMap<Int, Int> = HashMap()

    var fightBuffs = ArrayList<Effect>()
    private var onHitBuffs = ArrayList<BuffOnHitEffect>()

    @JvmField var chatiValue: MutableMap<Int, Int> = HashMap()

    @JvmField var launchedSpell = ArrayList<LaunchedSpell>()

    // Los modificadores Zobal su aislados de estadísticas históricos a fin que su absence conserva strictement los cálculos Retro.
    private val zobalModifiers = ArrayList<ZobalModifier>()
    @JvmField var demonisBusinessType: String? = null

    @JvmField var killedBy: World.Couple<Byte, Long>? = null
    @JvmField var isControllable = false

    /** Java-style unchecked nullable escape preserving platform-tipo getter semantics. */
    @Suppress("UNCHECKED_CAST")
    private fun <T> javaNull(value: T?): T = World.uncheckedCast(value)

    constructor(f: Fight, mob: Monster.MobGrade) {
        this.fight = f
        this.type = 2
        this.mob = mob
        setId(mob.inFightId)
        this.pdvMax = mob.getPdvMax()
        this.pdv = mob.getPdv()
        this.gfxId = getDefaultGfx()
    }

    constructor(f: Fight, player: Player) {
        this.fight = f
        if (player._isClone) {
            this.type = 10
            setDouble(player)
        } else {
            this.type = 1
            this.perso = player
        }
        setId(player.getId())
        this.pdvMax = player.getMaxPdv()
        this.pdv = player.getCurPdv()
        this.gfxId = getDefaultGfx()
    }

    constructor(f: Fight, collector: Collector) {
        this.fight = f
        this.type = 5
        setCollector(collector)
        setId(-1)
        this.pdvMax = (World.world.getGuild(collector.guildId).lvl * 100)
        this.pdv = (World.world.getGuild(collector.guildId).lvl * 100)
        this.gfxId = 6000
    }

    constructor(Fight: Fight, Prisme: Prism) {
        this.fight = Fight
        this.type = 7
        setPrism(Prisme)
        setId(-1)
        this.pdvMax = Prisme.level * 10000
        this.pdv = Prisme.level * 10000
        this.gfxId = if (Prisme.alignement == 1) 8101 else 8100
        Prisme.refreshStats()
    }

    fun getId(): Int {
        return this.id
    }

    fun setId(id: Int) {
        this.id = id
    }

    fun canPlay(): Boolean {
        return this.canPlay
    }

    fun setCurRemovedPa(remove: Int) {
        this.curRemovedPa = remove
    }

    fun setCurRemovedPm(remove: Int) {
        this.curRemovedPm = remove
    }

    fun getCurRemovedPa(): Int {
        return this.curRemovedPa
    }

    fun getCurRemovedPm(): Int {
        return this.curRemovedPm
    }

    fun setCanPlay(canPlay: Boolean) {
        this.canPlay = canPlay
    }

    fun getFight(): Fight? {
        return this.fight
    }

    fun getType(): Int {
        return this.type
    }

    fun getMob(): Monster.MobGrade? {
        if (this.type == 2)
            return this.mob
        return World.uncheckedCast(null)
    }

    fun isMob(): Boolean {
        return (this.mob != null)
    }

    fun getPlayer(): Player? {
        if (this.type == 1)
            return this.perso
        return World.uncheckedCast(null)
    }

    fun getDouble(): Player? {
        return _double
    }

    fun isDouble(): Boolean {
        return (this._double != null)
    }

    fun setDouble(_double: Player?) {
        this._double = javaNull(_double)
    }

    fun getCollector(): Collector? {
        if (this.type == 5)
            return this.collector
        return World.uncheckedCast(null)
    }

    fun setControllable(state: Boolean) {
        isControllable = state
    }

    fun isControllable(): Boolean {
        return isControllable
    }

    fun isCollector(): Boolean {
        return (this.collector != null)
    }

    fun setCollector(collector: Collector?) {
        this.collector = javaNull(collector)
    }

    fun getPrism(): Prism? {
        if (this.type == 7)
            return this.prism
        return World.uncheckedCast(null)
    }

    fun setPrism(prism: Prism?) {
        this.prism = javaNull(prism)
    }

    fun isPrisme(): Boolean {
        return (this.prism != null)
    }

    fun getTeam(): Int {
        return this.team
    }


    fun getDistanceBetween(tocompare: Fighter): Int {
        return PathFinding.getDistanceBetween(fight!!.getMap(), this.getCell()!!.id, tocompare.getCell()!!.id)
    }


    fun setTeam(i: Int) {
        this.team = i
    }

    fun getTeam2(): Int {
        return this.fight!!.getTeamId(getId())
    }

    fun getOtherTeam(): Int {
        return this.fight!!.getOtherTeamId(getId())
    }

    fun getCell(): GameCase? {
        return this.cell
    }

    fun setCell(cell: GameCase?) {
        this.cell = javaNull(cell)
    }

    fun getPdvMax(): Int {
        return feature.gladiatrool.GladiaRaval.life(this, this.pdvMax + getBuffValue(EffectConstant.STATS_ADD_VITA))
    }

    fun getDemonisBasePdvMax(): Int {
        return this.pdvMax
    }

    fun getResiString(): String {
        val stats = this.stats!!
        val Neutre = stats.get(EffectConstant.STATS_ADD_RP_NEU).toString() + ","
        val Terre = stats.get(EffectConstant.STATS_ADD_RP_TER).toString() + ","
        val Feu = stats.get(EffectConstant.STATS_ADD_RP_FEU).toString() + ","
        val Eau = stats.get(EffectConstant.STATS_ADD_RP_EAU).toString() + ","
        val Agi = stats.get(EffectConstant.STATS_ADD_RP_AIR).toString() + ","
        val EsquiPA = stats.get(EffectConstant.STATS_ADD_AFLEE).toString() + ","
        val EsquiPM = stats.get(EffectConstant.STATS_ADD_MFLEE).toString() + ""

        return Neutre + Terre + Feu + Eau + Agi + EsquiPA + EsquiPM
    }


    fun getEsquivePM(): String {
        val Agi = 0.toString() + ""
        return Agi
    }

    fun removePdvMax(pdv: Int) {
        this.pdvMax = this.pdvMax - pdv
        if (this.pdv > this.pdvMax)
            this.pdv = this.pdvMax
    }

    fun getPdv(): Int {
        return feature.gladiatrool.GladiaRaval.life(this, this.pdv + getBuffValue(EffectConstant.STATS_ADD_VITA))
    }

    fun setPdvMax(pdvMax: Int) {
        this.pdvMax = pdvMax
    }

    /** Mount/mascota cambios are allowed in posicionamiento, never a cura during combate. */
    fun refreshPlacementLife(owner: Player?) {
        if (owner == null || owner !== this.perso || this.type != 1
                || this.fight == null || this.fight!!.getState() != 2) return
        val nextMax = Math.max(1, owner.getMaxPdv())
        val nextLife = Math.round(nextMax * this.pdv.toDouble() / Math.max(1, this.pdvMax)).toInt()
        this.pdvMax = nextMax
        this.pdv = Math.max(0, Math.min(nextMax, nextLife))
    }

    fun setPdv(pdv: Int) {
        this.pdv = pdv
        if (this.pdv > this.pdvMax)
            this.pdv = this.pdvMax
    }

    fun removePdv(caster: Fighter?, pdv: Int) {
        applyPdvChange(caster, pdv)
    }

    /** Keeps native reporting unchanged except daño redirected by a Steamer turret. */
    fun removePdvAndReport(caster: Fighter?, pdv: Int): Int {
        return applyPdvChange(caster, pdv)
    }

    private fun applyPdvChange(caster: Fighter?, pdv: Int): Int {
        var pdv = pdv
        var reported = pdv
        if (pdv < 0 && haveState(ModernClassEffectRegistry.STATE_ZOBAL_UNHEALABLE)) {
            return 0
        }
        if (pdv > 0 && this.fight != null) {
            pdv = RoublardBombManager.INSTANCE.adjustIncomingDamage(this, caster, pdv)
            val beforeRedirect = pdv
            pdv = SteamerTurretManager.INSTANCE.interceptIncomingDamage(this, caster, pdv)
            reported -= beforeRedirect - pdv
            pdv = PortalMechanicStateManager.INSTANCE.adjustIncomingDamage(this, caster, pdv)
            pdv = FrigostRuntime.INSTANCE.adjustIncomingDamage(this, caster, pdv)
        }
        if (pdv > 0)
            this.getFight()!!.getAllChallenges().values.stream().filter { challenge -> challenge != null }.forEach { challenge -> challenge!!.onFighterAttacked(caster!!, this) }
        val actualGladiaDamage = if (pdv > 0) Math.min(Math.max(0, getPdv()), pdv) else 0
        pdv = feature.gladiatrool.GladiaRaval.consume(this, pdv)
        val actualModernDamage = if (pdv > 0) Math.min(Math.max(0, getPdv()), pdv) else 0
        this.pdv -= pdv
        if (pdv > 0 && this.fight != null) {
            feature.modernclass.ModernErosionPolicy.damaged(this, actualModernDamage)
            RoublardBombManager.INSTANCE.onFighterDamaged(this, caster, pdv)
            SteamerTurretManager.INSTANCE.onDamageApplied(this, caster, pdv)
            feature.modernclass.combat.EliotropeRuntimeCatalog.onDamageApplied(this, caster, pdv)
            PortalMechanicStateManager.INSTANCE.onDamageApplied(this, caster, actualModernDamage)
            FrigostRuntime.INSTANCE.onDamageApplied(this, caster, pdv)
            feature.gladiatrool.GladiaFightRules.damage(this, caster, actualGladiaDamage)
        }
        return reported
    }

    /**
     * Añade un escudo temporal exprimé en porcentaje de puntos de vida máximo de la objetivo.
     */
    /**
     * Añade un escudo Demonis exprimé directement en puntos para los mecánicas modernos cuya fuente provee una valor fijo.
     */
    fun addDemonisShieldFlat(points: Int, duration: Int, caster: Fighter?, spellId: Int) {
        if (points <= 0 || duration == 0) {
            return
        }
        this.fightBuffs.add(Effect(ModernClassEffectRegistry.ZOBAL_SHIELD, points, duration,
                points, -1, -1, caster, spellId, true))
        SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, EffectConstant.EFFECTID_REDUCEDAMAGE,
                getId(), points, "", "", "", duration, spellId)
    }

    fun addDemonisShieldPercent(percent: Int, duration: Int, caster: Fighter?, spellId: Int) {
        if (percent <= 0 || duration == 0) {
            return
        }
        val points = calculateDemonisShieldPercent(getPdvMax(), percent)
        this.fightBuffs.add(Effect(ModernClassEffectRegistry.ZOBAL_SHIELD, points, duration,
                percent, -1, -1, caster, spellId, true))
        SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, EffectConstant.EFFECTID_REDUCEDAMAGE,
                getId(), points, "", "", "", duration, spellId)
    }

    /**
     * Consomme los escudos Demonis disponibles y vuelve la cantidad de daños absorbée.
     */
    /**
     * Añade un escudo temporal cuya valor es exprimée en porcentaje del nivel del lanzador.
     */
    fun addDemonisShieldLevelPercent(percent: Int, duration: Int, caster: Fighter?, spellId: Int) {
        if (percent <= 0 || duration == 0 || caster == null) {
            return
        }
        val points = Math.max(1, Math.round(caster.getLvl() * (percent / 100.0)).toInt())
        this.fightBuffs.add(Effect(ModernClassEffectRegistry.ZOBAL_SHIELD, points, duration,
                percent, -1, -1, caster, spellId, true))
        SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, EffectConstant.EFFECTID_REDUCEDAMAGE,
                getId(), points, "", "", "", duration, spellId)
    }

    fun consumeDemonisShield(incomingDamage: Int): Int {
        if (incomingDamage <= 0) {
            return 0
        }
        var remaining = incomingDamage
        var absorbed = 0
        val iterator = this.fightBuffs.iterator()
        while (iterator.hasNext() && remaining > 0) {
            val shield = iterator.next()
            if (shield.effectID != ModernClassEffectRegistry.ZOBAL_SHIELD
                    || shield.duration == 0 || shield.fixvalue <= 0) {
                continue
            }
            val consumed = Math.min(remaining, shield.fixvalue)
            shield.fixvalue = shield.fixvalue - consumed
            remaining -= consumed
            absorbed += consumed
            if (shield.fixvalue <= 0) {
                iterator.remove()
            }
        }
        return absorbed
    }

    /**
     * Quita un único escudo Demonis provenant del hechizo indicado.
     * Esta primitiva es usada por Pelage Protecteur cuando un daño de poussée dispara su segundo fase.
     */
    fun removeOneDemonisShieldBySpell(spellId: Int): Boolean {
        val iterator = this.fightBuffs.iterator()
        while (iterator.hasNext()) {
            val shield = iterator.next()
            if (shield != null && shield.effectID == ModernClassEffectRegistry.ZOBAL_SHIELD
                    && shield.getSpell() == spellId && shield.duration != 0) {
                iterator.remove()
                return true
            }
        }
        return false
    }

    /**
     * Reduce de un número de turnos la duración de efectos temporaires dissipables portados por el combatiente.
     * Los efectos permanentes, terminados o explícitamente no dissipables su preservados.
     */
    fun reduceDispellableEffectDurations(amount: Int): Int {
        if (amount <= 0) return 0
        var changed = 0
        val iterator = this.fightBuffs.iterator()
        while (iterator.hasNext()) {
            val effect = iterator.next()
            if (effect == null || effect.duration <= 0 || !effect.isUnbuffable) continue
            val before = effect.duration
            for (i in 0 until amount) {
                if (effect.duration <= 0) break
                effect.decrementDuration()
            }
            if (effect.duration != before) changed++
            if (effect.duration == 0) iterator.remove()
        }
        return changed
    }


    /**
     * Añade o reemplaza un modificateur Zobal provenant del mismo hechizo y del mismo tipo de efecto.
     */
    fun addZobalModifier(effectId: Int, value: Int, duration: Int, caster: Fighter?, spellId: Int) {
        removeZobalModifier(effectId, spellId)
        if (value == 0 || duration == 0) {
            return
        }
        this.zobalModifiers.add(ZobalModifier(effectId, value, duration, caster, spellId))
    }

    fun getZobalModifier(effectId: Int): Int {
        var total = 0
        for (modifier in this.zobalModifiers) {
            if (modifier.effectId == effectId) {
                total += modifier.value
            }
        }
        // Modern Huppermage modifiers follow live buffs, so dispel/expiry cannot leave obsoleto tacle/flee.
        if (effectId == ModernClassEffectRegistry.ZOBAL_FLEE || effectId == ModernClassEffectRegistry.ZOBAL_TACKLE)
            for (buff in this.fightBuffs)
                if (buff.effectID == effectId && buff.duration != 0
                        && (feature.modernclass.combat.HuppermageRuntimeCatalog.isHuppermageAlias(buff.getSpell())
                            || feature.modernclass.combat.OuginakRuntimeCatalog.isOuginakAlias(buff.getSpell())
                            || feature.modernclass.combat.ForgelanceRuntimeCatalog.isForgelanceAlias(buff.getSpell())))
                    total += buff.fixvalue
        return total
    }

    private fun removeZobalModifier(effectId: Int, spellId: Int) {
        val iterator = this.zobalModifiers.iterator()
        while (iterator.hasNext()) {
            val modifier = iterator.next()
            if (modifier.effectId == effectId && modifier.spellId == spellId) {
                iterator.remove()
            }
        }
    }

    fun removeZobalModifiersFromSpell(spellId: Int) {
        this.zobalModifiers.removeIf { modifier -> modifier.spellId == spellId }
    }

    /**
     * Quita los bonus permanentes portados por un antiguo máscara y répercute immédiatement la pérdida de PA/PM sobria el turno actif.
     */
    fun removeZobalMaskBuffs(vararg spellIds: Int) {
        if (spellIds == null || spellIds.size == 0) {
            return
        }
        val iterator = this.fightBuffs.iterator()
        while (iterator.hasNext()) {
            val effect = iterator.next()
            if (effect == null || !containsSpellId(spellIds, effect.getSpell())) {
                continue
            }
            val apBuff = effect.effectID == EffectConstant.STATS_ADD_PA || effect.effectID == EffectConstant.STATS_ADD_PA2
            val mpBuff = effect.effectID == EffectConstant.STATS_ADD_PM || effect.effectID == EffectConstant.STATS_ADD_PM2
            if (!apBuff && !mpBuff) {
                continue
            }
            val value = Math.max(0, effect.fixvalue)
            if (value > 0 && this.fight != null) {
                if (apBuff) {
                    val fight = this.fight!!
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 101, getId().toString() + "", getId().toString() + ",-" + value, 101)
                    if (this.canPlay()) {
                        this.setCurPa(fight, -value)
                    }
                } else if (mpBuff) {
                    val fight = this.fight!!
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 127, getId().toString() + "", getId().toString() + ",-" + value, 127)
                    if (this.canPlay()) {
                        this.setCurPm(fight, -value)
                    }
                }
            }
            iterator.remove()
        }
    }

    private fun containsSpellId(spellIds: IntArray, spellId: Int): Boolean {
        for (candidate in spellIds) {
            if (candidate == spellId) {
                return true
            }
        }
        return false
    }

    private fun refreshZobalModifiers() {
        val iterator = this.zobalModifiers.iterator()
        while (iterator.hasNext()) {
            val modifier = iterator.next()
            if (modifier.duration < 0) {
                continue
            }
            modifier.duration--
            if (modifier.duration <= 0) {
                iterator.remove()
            }
        }
    }

    private fun debuffZobalModifiers() {
        this.zobalModifiers.removeIf { modifier -> modifier.duration > 0 }
    }

    fun setDemonisBusinessType(businessType: String?) {
        this.demonisBusinessType = if (businessType == null || businessType.trim().isEmpty()) null else businessType.trim()
    }

    fun hasDemonisBusinessType(businessType: String?): Boolean {
        return businessType != null && businessType == this.demonisBusinessType
    }

    fun getDemonisBusinessType(): String? {
        return this.demonisBusinessType
    }

    fun clearZobalRuntimeState() {
        this.zobalModifiers.clear()
        this.demonisBusinessType = null
        setState(ModernClassEffectRegistry.STATE_ZOBAL_INTREPIDE, 0)
        setState(ModernClassEffectRegistry.STATE_ZOBAL_PLEUTRE, 0)
        setState(ModernClassEffectRegistry.STATE_ZOBAL_PSYCHOPATHE, 0)
        setState(ModernClassEffectRegistry.STATE_ZOBAL_UNTACKLABLE, 0)
        setState(ModernClassEffectRegistry.STATE_ZOBAL_UNHEALABLE, 0)
        this.fightBuffs.removeIf { effect -> effect != null && (
                effect.effectID == ModernClassEffectRegistry.ZOBAL_SHIELD
                        || effect.effectID == ModernClassEffectRegistry.ZOBAL_TRANSE_RESTORE
                        || effect.getSpell() == ZobalRuntimeCatalog.MASQUE_INTREPIDE
                        || effect.getSpell() == ZobalRuntimeCatalog.MASQUE_PLEUTRE
                        || effect.getSpell() == ZobalRuntimeCatalog.MASQUE_PSYCHOPATHE) }
    }

    fun addPdv(caster: Fighter?, pdv: Int) {
        var pdv = pdv
        pdv = Math.abs(pdv)
        if (pdv <= 0 || haveState(ModernClassEffectRegistry.STATE_ZOBAL_UNHEALABLE)) {
            return
        }
        /*if (pdv < 0)
            this.getFight().getAllChallenges().values().stream().filter(challenge -> challenge != null).forEach(challenge -> challenge.onFighterAttacked(caster, this));*/
        this.pdv += pdv
        if (this.fight != null) {
            FrigostRuntime.INSTANCE.onHealApplied(this, caster, pdv)
        }
    }

    /**
     * Restaura una variation temporal de PV sin la considérer como un curación. Esta primitiva es reservada al regreso différé de Transe.
     */
    private fun restoreZobalTranse(amount: Int) {
        if (amount <= 0 || this.isDead || this.pdv <= 0) {
            return
        }
        val restored = Math.min(amount, Math.max(0, getPdvMax() - getPdv()))
        if (restored <= 0) {
            return
        }
        this.pdv += restored
        if (this.fight != null) {
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this.fight!!, 7, 108, getId().toString() + "", getId().toString() + "," + restored, 108)
        }
    }


    fun isMultiman(): Boolean {
        if (this.getPlayer() != null)
            return this.getPlayer()!!.isMultiman()
        return false
    }

    fun fullPdv() {
        this.pdv = this.pdvMax
    }

    fun isFullPdv(): Boolean {
        return this.pdv == this.pdvMax
    }

    fun isDead(): Boolean {
        return this.isDead
    }

    fun setIsDead(isDead: Boolean) {
        this.isDead = isDead
    }

    fun hasLeft(): Boolean {
        return this.hasLeft
    }

    fun setLeft(hasLeft: Boolean) {
        this.hasLeft = hasLeft
    }

    fun getIsHolding(): Fighter? {
        return this.isHolding
    }

    fun setIsHolding(isHolding: Fighter?) {
        this.isHolding = javaNull(isHolding)
    }

    fun getHoldedBy(): Fighter? {
        return this.holdedBy
    }

    fun setHoldedBy(holdedBy: Fighter?) {
        this.holdedBy = javaNull(holdedBy)
    }

    fun getOldCible(): Fighter? {
        return this.oldCible
    }

    fun setOldCible(cible: Fighter?) {
        this.oldCible = javaNull(cible)
    }

    fun getInvocator(): Fighter? {
        return this.invocator
    }

    fun setInvocator(invocator: Fighter?) {
        this.invocator = javaNull(invocator)
    }

    fun isInvocation(): Boolean {
        return (this.invocator != null)
    }

    fun getLevelUp(): Boolean {
        return this.levelUp
    }

    fun setLevelUp(levelUp: Boolean) {
        this.levelUp = levelUp
    }

    fun Disconnect() {
        if (this.isDeconnected)
            return
        this.isDeconnected = true
        this.turnRemaining = Constant.FIGHT_MAXIMAL_TURN_DECO
        this.nbrDisconnection++
    }

    fun Reconnect() {
        this.isDeconnected = false
        this.turnRemaining = 0
    }

    fun isDeconnected(): Boolean {
        return !this.hasLeft && this.isDeconnected
    }

    fun getTurnRemaining(): Int {
        return this.turnRemaining
    }

    fun setTurnRemaining() {
        this.turnRemaining--
    }

    fun getNbrDisconnection(): Int {
        return this.nbrDisconnection
    }

    fun getTraqued(): Boolean {
        return this.isTraqued
    }

    fun setTraqued(isTraqued: Boolean) {
        this.isTraqued = isTraqued
    }

    fun setState(id: Int, t: Int) {
        this.state.remove(id)
        if (t != 0) this.state[id] = t
    }

    fun setState(id: Int, t: Int, casterId: Int) {
        if (t != 0) {
            if (state[id] != null) //luchador already has same estado
            {
                if (state[id] == -1 || state[id]!! > t) //infite duration estado or current estado lasts a lo largo de than parámetro estado
                    return
                else //current estado lasts shorter than parámetro estado, refresca estado
                {
                    state.remove(id)
                    state[id] = t
                }
            } else //luchador does not have parámetro estado
            {
                state[id] = t
            }
        } else //t=0 removes estado
        {
            this.state.remove(id)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight!!, 7, 950, StringBuilder(casterId.toString()).toString(), this.getId().toString() + "," + id + ",0")
        }
    }

    fun getState(id: Int): Int {
        return if (this.state[id] != null) this.state[id]!! else -1
    }

    fun haveState(id: Int): Boolean {
        if (id == ModernClassEffectRegistry.STATE_ZOBAL_UNHEALABLE && feature.gladiatrool.GladiaRaval.unhealable(this)) return true
        return this.state[id] != null && this.state[id] != 0
    }

    fun sendState(p: Player) {
        if (p.getAccount() != null && p.getGameClient() != null)
            for (state in this.state.entries)
                SocketManager.GAME_SEND_GA_PACKET(p.getGameClient(), 7.toString() + "", 950.toString() + "", getId().toString() + "", getId().toString() + "," + state.key + ",1")
    }

    fun haveInvocation(): Boolean {
        for (entry in this.getFight()!!.getTeam(this.getTeam2()).entries) {
            val f = entry.value
            if (f.isInvocation())
                if (f.getInvocator() === this)
                    return true
        }
        return false
    }

    fun nbInvocation(): Int {
        var i = 0
        for (entry in this.getFight()!!.getTeam(this.getTeam2()).entries) {
            val f = entry.value
            if (f.isInvocation() && !f.isStatique)
                if (f.getInvocator() === this)
                    i++
        }
        return i
    }

    fun getFightBuff(): ArrayList<Effect> {
        return this.fightBuffs
    }

    fun getOnHitBuff(): ArrayList<BuffOnHitEffect> {
        return this.onHitBuffs
    }

    private fun getFightBuffStats(): Stats {
        val stats = Stats()
        for (entry in this.fightBuffs)
            stats.addOneStat(entry.effectID, entry.fixvalue)
        return stats
    }

    fun getBuffValue(id: Int): Int {
        var value = 0
        for (entry in this.fightBuffs)
            if (entry.effectID == id)
                value += entry.fixvalue
        return value
    }

    fun getBuff(id: Int): Effect? {
        for (entry in this.fightBuffs)
            if (entry.effectID == id && entry.duration > 0)
                return entry
        return World.uncheckedCast(null)
    }


    fun getBuffsByEffectID(effectID: Int): ArrayList<Effect> {
        val buffs = ArrayList<Effect>()
        buffs.addAll(this.fightBuffs.stream().filter { buff -> buff.effectID == effectID }.collect(Collectors.toList()))
        return buffs
    }

    fun getTotalStatsLessBuff(): Stats {
        var stats = Stats(java.util.LinkedHashMap())
        if (this.type == 1)
            stats = this.perso!!.getTotalStats()
        if (this.type == 2)
            if (this.stats == null) {
                this.stats = this.mob!!.getStats()
                stats = this.mob!!.getStats()
            }

        if (this.type == 5)
            stats = Stats(World.world.getGuild(collector!!.guildId))
        if (this.type == 7)
            stats = prism!!.getStats()
        if (this.type == 10)
            stats = getDouble()!!.getTotalStats()
        return stats
    }

    fun hasBuff(id: Int): Boolean {
        for (entry in this.fightBuffs)
            if (entry.effectID == id && entry.duration > 0)
                return true
        return false
    }


    fun buffMobByDiff(fightDiff: Int) {
        val StateId = 100 + fightDiff
        this.setState(StateId, -1)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this.getFight()!!, 7, 950, this.getId().toString() + "", this.getId().toString() + "," + StateId + ",1", StateId)
        this.generateBuffByDiff(fightDiff)
    }

    fun generateBuffByDiff(fightDiff: Int) {
        if (fightDiff == 0)
            return

        val MG5 = this.getMob()!!.template.getGrade(5)!!
        val MG1 = this.getMob()!!.template.getGrade(1)!!

        // Se genera los HP
        val pdvMin = MG1.getPdv()
        val pdvMax = MG5.getPdv()
        var pdvmoyen = (pdvMax - pdvMin)
        if (pdvmoyen <= 0)
            pdvmoyen = 50 * MG5.level

        // Se genera los stats
        val newStats = HashMap<Int, Int>()
        newStats.putAll(MG5.stats)
        for ((key, value) in newStats) {
            var `val` = value
            val StatsMini = MG1.stats[key]!!
            val StatsMaxi = `val`

            if ((key >= EffectConstant.STATS_ADD_RP_TER && key <= EffectConstant.STATS_REM_RP_NEU) || key == EffectConstant.STATS_CREATURE) {

            } else {
                if (StatsMini == StatsMaxi) {
                    `val` = Math.round(StatsMaxi * 1.5f)
                } else {
                    `val` = ((StatsMaxi - StatsMini))
                }
                this.addBuffStats(key, `val`, Constant.SPELL_BOOSTBYDIFF, this)
                // System.out.println( "Stats "+ key + " : "+ value);
            }
        }

        // Se genera los PA
        val paMin = MG1.getPa()
        val paMax = MG5.getPa()
        var pamoyen: Int
        if (paMax > paMin) {
            pamoyen = (paMax - paMin)
        } else {
            pamoyen = 1
        }

        // Se genera los PM
        val pmMin = MG1.getPa()
        val pmMax = MG5.getPa()
        var pmmoyen: Int
        if (pmMax > pmMin) {
            pmmoyen = (pmMax - pmMin)
        } else {
            pmmoyen = 1
        }

        if (fightDiff == 1) {
            this.addBuffStats(EffectConstant.STATS_ADD_DOMA, 30 * fightDiff, Constant.SPELL_BOOSTBYDIFF, this)
            this.addBuffStats(EffectConstant.STATS_ADD_VITA, pdvmoyen, Constant.SPELL_BOOSTBYDIFF, this)
        } else {
            this.addBuffStats(EffectConstant.STATS_ADD_DOMA, 100 * fightDiff, Constant.SPELL_BOOSTBYDIFF, this)
            this.addBuffStats(EffectConstant.STATS_ADD_VITA, pdvmoyen + (Math.abs(1600 - this.getLvl())) * fightDiff, Constant.SPELL_BOOSTBYDIFF, this)
        }

        this.addBuffStats(EffectConstant.STATS_ADD_RP_FEU, 5 * fightDiff, Constant.SPELL_BOOSTBYDIFF, this)
        this.addBuffStats(EffectConstant.STATS_ADD_RP_AIR, 5 * fightDiff, Constant.SPELL_BOOSTBYDIFF, this)
        this.addBuffStats(EffectConstant.STATS_ADD_RP_EAU, 5 * fightDiff, Constant.SPELL_BOOSTBYDIFF, this)
        this.addBuffStats(EffectConstant.STATS_ADD_RP_TER, 5 * fightDiff, Constant.SPELL_BOOSTBYDIFF, this)
        this.addBuffStats(EffectConstant.STATS_ADD_RP_NEU, 5 * fightDiff, Constant.SPELL_BOOSTBYDIFF, this)
        if (!this.isInvocation()) {
            this.addBuffStats(EffectConstant.STATS_ADD_PM, pmmoyen + fightDiff - 1, Constant.SPELL_BOOSTBYDIFF, this)
            this.addBuffStats(EffectConstant.STATS_ADD_PA, pamoyen + fightDiff - 1, Constant.SPELL_BOOSTBYDIFF, this)
        }
        this.addBuffStats(EffectConstant.STATS_ADD_PERDOM, 10 * fightDiff, Constant.SPELL_BOOSTBYDIFF, this)
        this.addBuffStats(EffectConstant.STATS_ADD_PO, fightDiff, Constant.SPELL_BOOSTBYDIFF, this)
        this.addBuffStats(EffectConstant.STATS_ADD_CC, 4 * fightDiff, Constant.SPELL_BOOSTBYDIFF, this)
        this.addBuffStats(EffectConstant.STATS_ADD_SOIN, fightDiff * 20, Constant.SPELL_BOOSTBYDIFF, this)

    }

    fun addBuffStats(id: Int, `val`: Int, spellID: Int, caster: Fighter) {
        if (`val` > 0) {

            this.fightBuffs.add(Effect(id, `val`, -1, -1, -1, -1, caster, spellID, false))
            val fight = this.fight!!
            SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(fight, 7, id, getId(), `val`, "", "", "", -1, spellID)
            when (id) {
                EffectConstant.STATS_ADD_MFLEE, EffectConstant.STATS_ADD_AFLEE,
                EffectConstant.STATS_ADD_RP_EAU, EffectConstant.STATS_ADD_RP_TER,
                EffectConstant.STATS_ADD_RP_NEU, EffectConstant.STATS_ADD_RP_FEU,
                EffectConstant.STATS_ADD_RP_AIR, EffectConstant.STATS_ADD_PM,
                EffectConstant.STATS_ADD_PA ->
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, id, caster.getId().toString() + "", caster.getId().toString() + "," + `val` + "," + -1, id)
            }
        }
    }

    fun resentBuff(id: Int, `val`: Int, duration: Int, turns: Int, debuff: Boolean, spellID: Int, args: String, caster: Fighter, addingTurnIfCanPlay: Boolean) {
        var `val` = `val`
        when (id) {
            6 -> {//Devuelve de hechizo
                SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, id, getId(), -1, `val`.toString() + "", "10", "", duration, spellID)
            }

            79 -> {//Suerte éca
                `val` = Integer.parseInt(args.javaSplit(";")[0])
                val valMax = args.javaSplit(";")[1]
                val chance = args.javaSplit(";")[2]
                SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, id, getId(), `val`, valMax, chance, "", duration, spellID)
            }

            606, 607, 608, 609, 611 -> {
                // de X sobria Y turnos
                val jet = args.javaSplit(";")[5]
                val min = Formulas.getMinJet(jet)
                val max = Formulas.getMaxJet(jet)
                SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, id, getId(), min, "" + max, "" + max, "", duration, spellID)
            }

            788 -> {//Hace apparaitre mensaje el tiempo de buff sacri Chatiment de X sobria Y turnos
                `val` = Integer.parseInt(args.javaSplit(";")[1])
                val valMax2 = args.javaSplit(";")[2]
                if (Integer.parseInt(args.javaSplit(";")[0]) == 108)
                    return
                SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, id, getId(), `val`, "" + `val`, "" + valMax2, "", duration, spellID)
            }
            98, 107, 100, 108, 165, 781, 782 -> {
                //Poison insidieux, Mot d'épine (2à3), Contre(3), Flèche Empoisonnée, Tout ou rien, Mot de Régénération, Tout ou rien, Maîtrises, MAX, MIN
                `val` = Integer.parseInt(args.javaSplit(";")[0])
                val valMax1 = args.javaSplit(";")[1]
                if (valMax1.compareTo("-1") == 0 || spellID == 82 || spellID == 94)
                    SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, id, getId(), `val`, "", "", "", duration, spellID)
                else if (valMax1.compareTo("-1") != 0)
                    SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, id, getId(), `val`, valMax1, "", "", duration, spellID)
            }
            Constant.SPELL_BOOSTBYDIFF -> {
                SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, id, getId(), `val`, "", "", "", -1, spellID)
            }
            else -> {
                SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, id, getId(), `val`, "", "", "", duration, spellID)
            }
        }
    }

    fun addBuffOnHit(effectID: Int, args1: Int, args2: Int, args3: Int, chance: Int, turn: Int, onHitTrigger: EffectTrigger?, s: Effect, caster: Fighter?, spellID: Int, impactedTarget: Int) {
        val newBuffOnHit = BuffOnHitEffect(effectID, turn, args1, args2, args3, chance, caster, spellID, s, onHitTrigger, impactedTarget)
        this.onHitBuffs.add(newBuffOnHit)
    }


    // Se rehecho la función AddBuff
    fun addBuff(effectID: Int, `val`: Int, duration: Int, args1: Int, args2: Int, args3: Int, isUnbuffable: Boolean, spellID: Int, caster: Fighter?, addingTurnIfCanPlay: Boolean) {
        var `val` = `val`
        // Ciertos efectos natifs fuerzan true : conservar la métadonnée del grado
        // dedicado, solo durante su application synchrone en Gladiatrool.
        var isUnbuffable = isUnbuffable
        isUnbuffable = feature.gladiatrool.GladiaEffect.buffDispellable(this.fight!!, spellID, isUnbuffable)
        // Si es una invo estático eso mueve no
        if (this.mob != null) {
            if (ArrayUtils.contains(Constant.STATIC_INVOCATIONS, this.mob!!.template.getId()))
                return
        }

        // Se mettrai no un truc , Si es el turno del jugador se rajoute un turno (al lugar de addingTurnIfCanPlay)?

        // TODO : a eliminar - Se fuerza pero en verdad hace falta justo hacer gaffe a el llamada
        when (spellID) {
            431, 433, 437, 443, 441, Constant.SPELL_BOOSTBYDIFF -> {
                isUnbuffable = false
            }
        }

        val sValMin = args1.toString() + ""
        val sValMax = args2.toString() + ""
        if (sValMax == "-1") {
            sValMax == ""
        }
        val svalInfo = args3.toString() + ""

        // Entonces por qué se los gestiona différemment je séaún no (Je creo que su los dégats de inicio de turno así queaún no de valor)
        if (ArrayUtils.contains(Constant.BEGIN_TURN_BUFF, effectID)) {
            SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, effectID, getId(), sValMin, sValMax, duration, spellID, caster!!.getId())
        } else {
            when (effectID) {
                6 -> {//Devuelve de hechizo
                    SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, effectID, getId(), -1, `val`.toString() + "", "10", "", duration, spellID)
                }
                79 -> {//Suerte éca
                    `val` = args1
                    val valMax = args2.toString() + ""
                    val chance = args3.toString() + ""
                    SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, effectID, getId(), `val`, valMax, chance, "", duration, spellID)
                }
                606, 607, 608, 609, 611 -> {
                    // NADIE USA ESTA MIERDA : de X sobria Y turnos (bueno appaemment 2/3 hechizos de monstruos)
                    val min = args1
                    val max = args2
                    SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, effectID, getId(), min, "" + max, "" + max, "", duration, spellID)
                }
                788 -> {//Hace apparaitre mensaje el tiempo de buff sacri Chatiment de X sobria Y turnos
                    // Aparentemente no útil para el chatiment vitalesque
                    if (args1 == 108)
                        return
                    SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, effectID, id, args2, sValMax, svalInfo, "", duration, spellID)
                }
                283, 284, 285, 286, 287, 288, 289, 290, 291, 292, 293, 294 -> {
                    //Los truc de boost Hechizo
                    SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, effectID, id, sValMin, "", "" + args2, "", duration, spellID, caster!!.getId())
                }
                140, 131, 107, 108, 165, 781, 782 -> {
                    //Pass tour, Poison de PA, Mot d'épine (2à3), Contre(3), Mot de Régénération, Tout ou rien, Maîtrises, MAX, MIN
                    SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, effectID, id, args1, sValMax, "", "", duration, spellID)
                }
                Constant.SPELL_BOOSTBYDIFF -> {
                    SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, effectID, id, `val`, "", "", "", -1, spellID)
                }
                950, 951, 265 -> {
                    //MÁX, MÍN
                    //SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, effectID, id, args1, sValMax, "", "", duration, spellID);
                }
                else -> {
                    if (`val` == 0 || `val` == -1)
                        SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, effectID, getId(), args1, "", "", "", duration, spellID)
                    else
                        SocketManager.GAME_SEND_FIGHT_GIE_TO_FIGHT(this.fight!!, 7, effectID, getId(), `val`, "", "", "", duration, spellID)
                }
            }
        }

        //Si es el jugar actif que se autoBuff, se añade 1 a la duración

        this.fightBuffs.add(Effect(effectID, `val`, (if (addingTurnIfCanPlay && this.canPlay && duration != -1) duration + 1 else duration), args1, args2, args3, caster, spellID, isUnbuffable))

    }

    fun debuff(Spell: Int) {
        val it = this.fightBuffs.iterator()
        while (it.hasNext()) {
            val spellEffect = it.next()
            if (spellEffect.getSpell() == Spell) {
                if (spellEffect.effectID == ModernClassEffectRegistry.ZOBAL_TRANSE_RESTORE) {
                    restoreZobalTranse(spellEffect.fixvalue)
                }
                it.remove()
                clearRemovedModernState(spellEffect)
            }
        }
    }

    fun debuffState(stateID: Int) {
        val it = this.fightBuffs.iterator()
        while (it.hasNext()) {
            val spellEffect = it.next()
            if (spellEffect.effectID == 950 && spellEffect.fixvalue == stateID) {
                it.remove()
            }
        }
    }

    /** Limpiar only modern estado markers actually removed, preserving another live fuente. */
    fun removeModernBuff(buff: Effect?) {
        if (buff != null && ModernSpellRegistry.isModernSpell(buff.getSpell()) && this.fightBuffs.remove(buff)) clearRemovedModernState(buff)
    }

    private fun clearRemovedModernState(removed: Effect) {
        if (removed.effectID != 950 || (!ModernSpellRegistry.isModernSpell(removed.getSpell())
                && removed.getSpell() != 23988)) return
        val stateId = removed.fixvalue
        for (buff in this.fightBuffs) {
            if (buff.effectID == 950 && buff.fixvalue == stateId && buff.duration != 0) return
        }
        setState(stateId, 0)
        ModernStateProtocol.send(this.fight!!, removed.caster, this, removed.getSpell(), stateId, false)
    }

    fun debuff() {
        val it = this.fightBuffs.iterator()

        if (this.isHide())
            this.unHide(-1)

        while (it.hasNext()) {
            val spellEffect = it.next()

            when (spellEffect.getSpell()) {
                437, 431, 433, 443, 441, Constant.SPELL_BOOSTBYDIFF,
                EffectConstant.STATS_SPELL_ADD_DOM, EffectConstant.STATS_SPELL_ADD_BASE_DAMAGE -> {
                    //Castigos, SpellDiff
                    continue
                }
                197, 52, 228 -> {
                    //Potencia sylvestre, Cupidité, Etourderie mortal (DC)
                    it.remove()
                    continue
                }
            }



            if (spellEffect.isUnbuffable) {
                if (spellEffect.effectID == ModernClassEffectRegistry.ZOBAL_TRANSE_RESTORE) {
                    restoreZobalTranse(spellEffect.fixvalue)
                }
                //Se envían los paquetes si hace falta
                when (spellEffect.effectID) {
                    EffectConstant.STATS_ADD_PA, EffectConstant.STATS_ADD_PA2 -> {
                        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this.fight!!, 7, 101, getId().toString()
                                + "", getId().toString() + ",-" + spellEffect.fixvalue, 101)
                        if (this.canPlay())
                            this.setCurPa(this.getFight(), -(spellEffect.fixvalue))
                    }

                    EffectConstant.STATS_ADD_PM, EffectConstant.STATS_ADD_PM2 -> {
                        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this.fight!!, 7, 127, getId().toString()
                                + "", getId().toString() + ",-" + spellEffect.fixvalue, 127)
                        if (this.canPlay())
                            this.setCurPm(this.getFight(), -(spellEffect.fixvalue))
                    }
                    EffectConstant.STATS_REM_PM, EffectConstant.STATS_REM_PM2 -> {
                        var value = 0
                        if (this.getTotalStats().getEffect(EffectConstant.STATS_ADD_PM) < 0)
                            value = this.getTotalStats().getEffect(EffectConstant.STATS_ADD_PM) + spellEffect.fixvalue
                        else {
                            value = spellEffect.fixvalue
                        }

                        if (value > 0) {
                            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this.fight!!, 7, 127, getId().toString()
                                    + "", getId().toString() + "," + value, 127)

                            if (this.canPlay())
                                this.setCurPm(this.getFight(), value)
                        }
                    }
                    EffectConstant.STATS_REM_PA, EffectConstant.STATS_REM_PA2, EffectConstant.STATS_REM_PA3 -> {
                        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this.fight!!, 7, 101, getId().toString()
                                + "", getId().toString() + "," + spellEffect.fixvalue, 101)
                        if (this.canPlay())
                            this.setCurPa(this.getFight(), (spellEffect.fixvalue))
                    }
                }
                it.remove()
                clearRemovedModernState(spellEffect)
            } else {
                continue
            }

        }
        debuffZobalModifiers()
        val array = ArrayList(this.fightBuffs)
        if (!array.isEmpty()) {
            // Se devuelve los efectos que habría desaparecido ?
            this.rebuff()
            //this.fightBuffs.clear();
            //array.stream().filter(spellEffect -> spellEffect != null).forEach(spellEffect -> this.addBuff(spellEffect.getEffectID(), spellEffect.getFixvalue(), spellEffect.getDuration(),spellEffect.getArgs1(),spellEffect.getArgs2(),spellEffect.getArgs3(), spellEffect.isUnbuffable(), spellEffect.getSpell(), this, true));
        }

        val it2 = this.onHitBuffs.iterator()
        while (it2.hasNext()) {
            val entry = it2.next()
            if (entry == null || entry.caster!!.isDead)
                continue
            if (entry.getBuffOnHitConditions().getUnbuffable()) {
                it2.remove()
            }
        }

        if (this.perso != null && !this.hasLeft) // Envía los stats al jugadores
            SocketManager.GAME_SEND_STATS_PACKET(this.perso!!)
    }

    fun rebuff() {
        val array = ArrayList(this.fightBuffs)
        if (!array.isEmpty()) {
            // Se devuelve los efectos que habría desaparecido ?
            this.fightBuffs.clear()
            for (entry in array) {
                if (entry == null) continue
                val modern = ModernSpellRegistry.isModernSpell(entry.getSpell()) || entry.getSpell() == 23988
                    || feature.modernclass.combat.SteamerTurretSpellGrade.isTechnicalId(entry.getSpell())
                this.addBuff(entry.effectID, entry.fixvalue, entry.duration, entry.args1, entry.args2, entry.args3, entry.isUnbuffable, entry.getSpell(), if (modern) entry.caster else this, !modern)
                // Modern reactions retain their live marker identity; rebroadcast must not extend duration or change owner.
                if (modern) this.fightBuffs[this.fightBuffs.size - 1] = entry
            }
        }
    }

    fun refreshEndTurnBuff() {
        val it = this.fightBuffs.iterator()
        while (it.hasNext()) {
            val entry = it.next()
            if (entry == null || entry.caster!!.isDead)
                continue
            if (entry.decrementDuration() == 0) {
                it.remove()
                when (entry.effectID) {
                    ModernClassEffectRegistry.ZOBAL_TRANSE_RESTORE -> {
                        restoreZobalTranse(entry.fixvalue)
                    }
                    108 -> {
                        if (entry.getSpell() == 441) {
                            //Baisse de pdvs máx
                            this.pdvMax = (this.pdvMax - entry.fixvalue)

                            //Baisse de pdvs actual
                            var pdv = 0
                            if (this.pdv - entry.fixvalue <= 0) {
                                pdv = 0
                                val fight = this.fight!!
                                fight.onFighterDie(this, this.holdedBy!!)
                                fight.verifIfTeamAllDead()
                            } else
                                pdv = (this.pdv - entry.fixvalue)
                            this.pdv = pdv
                        }
                    }

                    150 -> {//Invisibilit
                        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this.fight!!, 7, 150, this.getId().toString() + "", getId().toString() + ",0")
                    }

                    950 -> { // Se quita el estado sobria la duration es terminado
                        val id = entry.fixvalue
                        if (id == -1)
                            return
                        if (ModernSpellRegistry.isModernSpell(entry.getSpell())) {
                            clearRemovedModernState(entry)
                        } else {
                            setState(id, 0)
                            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(this.fight!!, 7, 950, this.getId().toString() + "", this.getId().toString() + "," + id + ",0")
                        }
                    }
                }
            }
        }

        refreshZobalModifiers()

        val it2 = this.onHitBuffs.iterator()
        while (it2.hasNext()) {
            val entry = it2.next()
            if (entry == null || entry.caster!!.isDead)
                continue
            if (entry.decrementDuration() <= 0) {
                it2.remove()
            }
        }

    }

    fun initBuffStats() {
        if (this.type == 1)
            this.fightBuffs.addAll(this.perso!!.get_buff().values.stream().collect(Collectors.toList()))
    }

    fun applyBeginningTurnBuff(fight: Fight) {
        for (effectID in Constant.BEGIN_TURN_BUFF) {
            val buffs = ArrayList(this.fightBuffs)
            buffs.stream().filter { entry -> entry.effectID == effectID }.forEach { entry -> entry.applyBeginingBuff(fight, this) }
        }
    }

    fun getLaunchedSorts(): ArrayList<LaunchedSpell> {
        return this.launchedSpell
    }

    fun refreshLaunchedSort() {
        val copie = ArrayList(this.launchedSpell)

        var i = 0
        for (S in copie) {
            S.actuCooldown()
            if (S.cooldown <= 0) {
                this.launchedSpell.removeAt(i)
                i--
            }
            i++
        }
    }

    fun addLaunchedSort(target: Fighter?, sort: SpellGrade, fighter: Fighter) {
        val launched = LaunchedSpell(target, sort, fighter)
        this.launchedSpell.add(launched)
    }

    fun getTotalStats(): Stats {
        var stats = Stats(java.util.LinkedHashMap())
        if (this.type == 1)
            stats = this.perso!!.getTotalStats()
        if (this.type == 2) {
            stats = this.mob!!.getStats()
        }
        if (this.type == 5)
            stats = Stats(World.world.getGuild(collector!!.guildId))
        if (this.type == 7)
            stats = this.prism!!.getStats()
        if (this.type == 10)
            stats = getDouble()!!.getTotalStats()

        if (this.type != 1)
            stats = Stats.cumulStatFight(stats, getFightBuffStats())

        return stats
    }

    fun getMaitriseDmg(id: Int): Int {
        var value = 0
        for (entry in this.fightBuffs)
            if (entry.getSpell() == id)
                value += entry.fixvalue
        return value
    }

    fun getSpellValueBool(id: Int): Boolean {
        for (entry in this.fightBuffs)
            if (entry.getSpell() == id)
                return true
        return false
    }

    fun testIfCC(tauxCC: Int): Boolean {
        var tauxCC = tauxCC
        if (tauxCC < 2)
            return false

        if (this.hasBuff(EffectConstant.EFFECTID_MINIMUMDAMAGE))
            return false

        var agi = getTotalStats().getEffect(EffectConstant.STATS_ADD_AGIL)
        if (agi < 0)
            agi = 0
        tauxCC -= getTotalStats().getEffect(EffectConstant.STATS_ADD_CC)
        tauxCC = ((tauxCC * 2.9901) / Math.log(agi + 12.0)).toInt()//Influencia de el agi
        if (tauxCC < 2)
            tauxCC = 2
        if (feature.frigost.quests.QuestCompanionCritical.chanceDelta(this) != 0) return Formulas.getRandomValue(1, 10000).toLong() <= Math.round(100 * feature.frigost.quests.QuestCompanionCritical.chance(this, 100.0 / tauxCC))
        val jet = Formulas.getRandomValue(1, tauxCC)
        return (jet == tauxCC)
    }

    fun testIfCC(porcCC: Int, sSort: SpellGrade): Boolean {
        var porcCC = porcCC
        val companionCritical = feature.frigost.quests.QuestCompanionSpells.criticalPercent(this, sSort)
        if (companionCritical >= 0) return !this.hasBuff(EffectConstant.EFFECTID_MINIMUMDAMAGE) && companionCritical > 0 && Formulas.getRandomValue(1, 100) <= companionCritical

        if (sSort is feature.modernclass.combat.SteamerTurretSpellGrade || sSort is feature.modernclass.combat.RoquetSpellGrade || feature.modernclass.ModernPortalCastData.rank(sSort.spellID, sSort.level) != null)
            return feature.modernclass.ModernCriticalPolicy.roll(this, sSort)

        val perso = this.getPlayer()
        if (porcCC < 2)
            return false

        if (this.hasBuff(EffectConstant.EFFECTID_MINIMUMDAMAGE))
            return false

        var agi = getTotalStats().getEffect(EffectConstant.STATS_ADD_AGIL)
        if (agi < 0)
            agi = 0
        porcCC -= getTotalStats().getEffect(EffectConstant.STATS_ADD_CC)

        var valueCC = porcCC

        if (this.getType() == 1 && perso!!.getObjectsClassSpell().containsKey(sSort.spellID)) {
            val value = perso.getValueOfClassObject(sSort.spellID, EffectConstant.STATS_SPELL_ADD_CRIT)
            valueCC -= value
        }

        if (this.hasBuff(EffectConstant.STATS_SPELL_ADD_CRIT)) {
            if (sSort.spellID == this.getBuff(EffectConstant.STATS_SPELL_ADD_CRIT)!!.fixvalue) {
                val value = this.getBuff(EffectConstant.STATS_SPELL_ADD_CRIT)!!.args3
                valueCC -= value
            }
        }

        valueCC = ((valueCC * 2.9901) / Math.log(agi + 12.0)).toInt()
        if (valueCC < 2)
            valueCC = 2
        if (feature.frigost.quests.QuestCompanionCritical.chanceDelta(this) != 0) return Formulas.getRandomValue(1, 10000).toLong() <= Math.round(100 * feature.frigost.quests.QuestCompanionCritical.chance(this, 100.0 / valueCC))
        val jet = Formulas.getRandomValue(1, valueCC)
        return (jet == valueCC)

    }

    fun getInitiative(): Int {
        if (this.type == 1)
            return this.perso!!.getInitiative()
        if (this.type == 2)
            return this.mob!!.init
        if (this.type == 5)
            return World.world.getGuild(collector!!.guildId).lvl
        if (this.type == 7)
            return 0
        if (this.type == 10)
            return getDouble()!!.getInitiative()
        return 0
    }

    fun getPa(): Int {
        var PA = 0

        when (this.type) {
            1 -> {
                PA = (getTotalStats().getEffect(EffectConstant.STATS_ADD_PA) - getCurRemovedPa())
            }
            2 -> {
                PA = (getTotalStats().getEffect(EffectConstant.STATS_ADD_PA) + this.mob!!.getPa()) - getCurRemovedPa()
            }
            5 -> {
                PA = getTotalStats().getEffect(EffectConstant.STATS_ADD_PA) + 6 - getCurRemovedPa()
            }
            7 -> {
                PA = getTotalStats().getEffect(EffectConstant.STATS_ADD_PA) + 6 - getCurRemovedPa()
            }
            10 -> {
                PA = getTotalStats().getEffect(EffectConstant.STATS_ADD_PA) - getCurRemovedPa()
            }
        }
        if (PA < 0)
            PA = 0

        return PA
    }

    fun getPm(): Int {
        var PM = 0

        when (this.type) {
            1, 7, 10 -> {
                // personaje, prisma, clone
                PM = getTotalStats().getEffect(EffectConstant.STATS_ADD_PM) - getCurRemovedPm()
            }
            2 -> { // mob
                PM = getTotalStats().getEffect(EffectConstant.STATS_ADD_PM) + this.mob!!.getPm() - getCurRemovedPm()
            }
            5 -> { // recaudador
                PM = getTotalStats().getEffect(EffectConstant.STATS_ADD_PM) + 4 - getCurRemovedPm()
            }
        }
        if (PM < 0)
            PM = 0

        return PM
    }

    fun getPros(): Int {
        when (this.type) {
            1 -> // personaje
                return (getTotalStats().getEffect(EffectConstant.STATS_ADD_PROS) + (getTotalStats().getEffect(EffectConstant.STATS_ADD_CHAN) - this.perso!!.getPrestigeStats().getEffect(EffectConstant.STATS_ADD_CHAN)) / 10 + getBuffValue(EffectConstant.STATS_ADD_CHAN) / 10)
            2 -> // mob
                if (this.isInvocation()) // Si es un cofre anim, la suerte estgale 1000*(1+lvlinvocateur/100)
                    return (getTotalStats().getEffect(EffectConstant.STATS_ADD_PROS) + (1000 * (1 + this.getInvocator()!!.getLvl() / 100)) / 10)
                else
                    return (getTotalStats().getEffect(EffectConstant.STATS_ADD_PROS) + getBuffValue(EffectConstant.STATS_ADD_CHAN) / 10)
        }
        return 0
    }

    fun getCurPa(fight: Fight?): Int {
        return fight!!.getCurFighterPa()
    }

    fun setCurPa(fight: Fight?, pa: Int) {
        fight!!.setCurFighterPa(fight.getCurFighterPa() + pa)
    }

    fun getCurPm(fight: Fight): Int {
        return fight.getCurFighterPm()
    }

    fun setCurPm(fight: Fight?, pm: Int) {
        fight!!.setCurFighterPm(fight.getCurFighterPm() + pm)
    }

    fun canLaunchSpell(spellID: Int): Boolean {
        return this.getPlayer()!!.hasSpell(spellID) && LaunchedSpell.cooldownGood(this, spellID)
    }

    fun unHide(spellid: Int) {
        //se quita el buff invi
        if (spellid != -1) // -1 : CAC
        {
            when (spellid) {
                66, 71, 181, 196, 200, 219 -> {
                    return
                }
            }
        }
        val buffs = ArrayList<Effect>()
        buffs.addAll(getFightBuff())
        for (SE in buffs) {
            if (SE.effectID == EffectConstant.EFFECTID_INVISIBLE) {
                getFightBuff().remove(SE)
                break
            }
        }
        val fight = this.fight!!
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.EFFECTID_INVISIBLE, getId().toString() + "", getId().toString() + ",0")
        //Se actualise la posición
        SocketManager.GAME_SEND_GIC_PACKET_TO_FIGHT(fight, 7, this)
    }

    fun isHide(): Boolean {
        return hasBuff(EffectConstant.EFFECTID_INVISIBLE)
    }

    fun getPdvMaxOutFight(): Int {
        if (this.perso != null)
            return this.perso!!.getMaxPdv()
        if (this.mob != null)
            return this.mob!!.getPdvMax()
        return 0
    }

    fun getChatiValue(): MutableMap<Int, Int> {
        return this.chatiValue
    }

    fun getDefaultGfx(): Int {
        if (this.perso != null)
            return this.perso!!.getGfxId()
        if (this.mob != null)
            return this.mob!!.template.getGfxId()
        return 0
    }

    fun getVisualGfxId(): Int {
        return this.gfxId
    }

    fun setVisualGfxId(visualGfxId: Int) {
        if (visualGfxId <= 0) {
            throw IllegalArgumentException("El GFX visual de un combatiente debe ser estrictamente positivo.")
        }
        this.gfxId = visualGfxId
    }

    fun getLvl(): Int {
        if (this.type == 1)
            return this.perso!!.getLevel()
        if (this.type == 2)
            return this.mob!!.level
        if (this.type == 5)
            return World.world.getGuild(collector!!.guildId).lvl
        if (this.type == 7)
            return prism!!.level
        if (this.type == 10)
            return getDouble()!!.getLevel()
        return 0
    }


    fun xpString(str: String): String {
        if (this.perso != null) {
            val perso = this.perso!!
            var max = perso.getLevel() + 1
            if (max > World.world.getExpLevelSize())
                max = World.world.getExpLevelSize()
            return World.world.getExpLevel(perso.getLevel())!!.perso.toString() + str +
                    perso.getDisplayedNativeXp().toString() + str + World.world.getExpLevel(max)!!.perso
        }
        return "0" + str + "0" + str + "0"
    }

    fun getPacketsName(): String {
        if (this.type == 1)
            return this.perso!!.getName()
        if (this.type == 2)
            return this.mob!!.template.getId().toString() + ""
        if (this.type == 5)
            return collector!!.getFullName()
        if (this.type == 7)
            return (if (prism!!.alignement == 1) 1111 else 1112).toString() + ""
        if (this.type == 10)
            return getDouble()!!.getName()

        return ""
    }

    fun getGmPacket(c: Char, withGm: Boolean): String {
        val str = StringBuilder()
        str.append(if (withGm) "GM|" else "").append(c)
        str.append(getCell()!!.id).append(";")
        str.append("1;0;")//1; = Orientation
        str.append(getId()).append(";")
        str.append(getPacketsName()).append(";")

        when (this.type) {
            1 -> {//Personaje
                val perso = this.perso!!
                str.append(perso.getClasse()).append(";")
                str.append(this.gfxId).append("^").append(perso.get_size()).append(";")
                str.append(perso.getSexe()).append(";")
                str.append(perso.getLevel()).append(";")
                str.append(perso.get_align()).append(",")
                str.append("0").append(",")
                str.append((if (perso.is_showWings()) perso.getWingGrade() else "0")).append(",")
                str.append(perso.getLevel() + perso.getId())
                if (perso.is_showWings() && perso.getDeshonor() > 0) {
                    str.append(",")
                    str.append(if (perso.getDeshonor() > 0) 1 else 0).append(';')
                } else {
                    str.append(";")
                }
                var color1 = perso.getColor1()
                var color2 = perso.getColor2()
                var color3 = perso.getColor3()
                if (perso.getObjetByPos(Constant.ITEM_POS_MALEDICTION) != null)
                    if (perso.getObjetByPos(Constant.ITEM_POS_MALEDICTION)!!.getTemplate().getId() == 10838) {
                        color1 = 16342021
                        color2 = 16342021
                        color3 = 16342021
                    }
                str.append((if (color1 == -1) "-1" else Integer.toHexString(color1))).append(";")
                str.append((if (color2 == -1) "-1" else Integer.toHexString(color2))).append(";")
                str.append((if (color3 == -1) "-1" else Integer.toHexString(color3))).append(";")
                str.append(perso.getGMStuffString()).append(";")
                str.append(getPdv()).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_PA)).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_PM)).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_NEU)).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_TER)).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_FEU)).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_EAU)).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_AIR)).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_AFLEE)).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_MFLEE)).append(";")
                str.append(this.team).append(";")
                if (perso.isOnMount() && perso.getMount() != null)
                    str.append(perso.getMount()!!.getStringColor(perso.parsecolortomount()))
                str.append(";")
            }
            2 -> {//Mob
                str.append("-2;")
                str.append(this.gfxId).append("^").append(this.mob!!.getSize()).append(";")
                val mob = this.mob!!
                str.append(mob.getGrade()).append(";")
                str.append(mob.template.getColors()!!.replace(",", ";")).append(";")
                if (mob.template.getId() == 534) // Pandawa Ivre
                    str.append("0,1C3C,1C40,0;")
                else if (mob.template.getId() == 547) // Pandalette ivre
                    str.append("0,1C3C,1C40,0;")
                else if (mob.template.getId() == 1213) // Mago Céleste
                    str.append("0,2BA,847,0;")
                else
                    str.append("0,0,0,0;")
                str.append(this.getPdvMax()).append(";")
                str.append(mob.getPa()).append(";")
                str.append(mob.getPm()).append(";")
                str.append(mob.getResiString()).append(";")
                str.append(this.team)
            }
            5 -> {//Recaudador
                str.append("-6;")//Recaudador
                str.append("6000^100;")//GFXID^Size
                val G = World.world.getGuild(this.collector!!.guildId)
                str.append(G.lvl).append(";")
                str.append("1;")
                str.append("2;4;")
                str.append(Math.floor(G.lvl / 2.0).toInt()).append(";").append(Math.floor(G.lvl / 2.0).toInt()).append(";").append(Math.floor(G.lvl / 2.0).toInt()).append(";").append(Math.floor(G.lvl / 2.0).toInt()).append(";").append(Math.floor(G.lvl / 2.0).toInt()).append(";").append(Math.floor(G.lvl / 2.0).toInt()).append(";").append(Math.floor(G.lvl / 2.0).toInt()).append(";")//Rsistances
                str.append(this.team)
            }
            7 -> {//Prisma
                str.append("-2;")
                str.append(if (prism!!.alignement == 1) 8101 else 8100).append("^100;")
                str.append(prism!!.level).append(";")
                str.append("-1;-1;-1;")
                str.append("0,0,0,0;")
                str.append(this.getPdvMax()).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_PA)).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_PM)).append(";")
                str.append(getTotalStats().getEffect(214)).append(";")
                str.append(getTotalStats().getEffect(210)).append(";")
                str.append(getTotalStats().getEffect(213)).append(";")
                str.append(getTotalStats().getEffect(211)).append(";")
                str.append(getTotalStats().getEffect(212)).append(";")
                str.append(getTotalStats().getEffect(160)).append(";")
                str.append(getTotalStats().getEffect(161)).append(";")
                str.append(this.team)
            }
            10 -> {//Doble
                str.append(getDouble()!!.getClasse()).append(";")
                str.append(getDouble()!!.getGfxId()).append("^").append(getDouble()!!.get_size()).append(";")
                str.append(getDouble()!!.getSexe()).append(";")
                str.append(getDouble()!!.getLevel()).append(";")
                str.append(getDouble()!!.get_align()).append(",")
                str.append("1,")//FIXME
                str.append((if (getDouble()!!.is_showWings()) getDouble()!!.getALvl() else "0")).append(",")
                str.append(getDouble()!!.getId()).append(";")

                str.append((if (getDouble()!!.getColor1() == -1) "-1" else Integer.toHexString(getDouble()!!.getColor1()))).append(";")
                str.append((if (getDouble()!!.getColor2() == -1) "-1" else Integer.toHexString(getDouble()!!.getColor2()))).append(";")
                str.append((if (getDouble()!!.getColor3() == -1) "-1" else Integer.toHexString(getDouble()!!.getColor3()))).append(";")
                str.append(getDouble()!!.getGMStuffString()).append(";")
                str.append(getPdv()).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_PA)).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_PM)).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_NEU)).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_TER)).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_FEU)).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_EAU)).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_AIR)).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_AFLEE)).append(";")
                str.append(getTotalStats().getEffect(EffectConstant.STATS_ADD_MFLEE)).append(";")
                str.append(this.team).append(";")
                if (getDouble()!!.isOnMount() && getDouble()!!.getMount() != null)
                    str.append(getDouble()!!.getMount()!!.getStringColor(getDouble()!!.parsecolortomount()))
                str.append(";")
            }
        }

        return str.toString()
    }

    override fun compareTo(t: Fighter): Int {
        return (if (this.getPros() > t.getPros() && !this.isInvocation()) 1 else 0)
    }

    fun getLaunchedSpell(): ArrayList<LaunchedSpell> {
        return this.launchedSpell
    }

    // ---------------------------------------------------------------------
    // Synthetic-propiedad facades: Kotlin callers that compiled against the
    // Java class accessed getX()/isX() methods as `fighter.x`. These facades
    // keep that access working while the Java-style métodos remain disponible
    // for Java callers.
    // ---------------------------------------------------------------------

    @get:JvmName("getPlayerProp")
    val player: Player?
        get() = getPlayer()

    @get:JvmName("getDoubleProp")
    @set:JvmName("setDoubleProp")
    var double: Player?
        get() = getDouble()
        set(value) = setDouble(value)

    @get:JvmName("getTeam2Prop")
    val team2: Int
        get() = getTeam2()

    @get:JvmName("getOtherTeamProp")
    val otherTeam: Int
        get() = getOtherTeam()

    @get:JvmName("isMobProp")
    val isMob: Boolean
        get() = isMob()

    @get:JvmName("isDoubleProp")
    val isDouble: Boolean
        get() = isDouble()

    @get:JvmName("isCollectorProp")
    val isCollector: Boolean
        get() = isCollector()

    @get:JvmName("isPrismeProp")
    val isPrisme: Boolean
        get() = isPrisme()

    @get:JvmName("isMultimanProp")
    val isMultiman: Boolean
        get() = isMultiman()

    @get:JvmName("isFullPdvProp")
    val isFullPdv: Boolean
        get() = isFullPdv()

    @get:JvmName("isHideProp")
    val isHide: Boolean
        get() = isHide()

    @get:JvmName("isInvocationProp")
    val isInvocation: Boolean
        get() = isInvocation()

    @get:JvmName("getTraquedProp")
    val traqued: Boolean
        get() = getTraqued()

    @get:JvmName("getTotalStatsProp")
    val totalStats: Stats
        get() = getTotalStats()

    @get:JvmName("getTotalStatsLessBuffProp")
    val totalStatsLessBuff: Stats
        get() = getTotalStatsLessBuff()

    @get:JvmName("getDemonisBasePdvMaxProp")
    val demonisBasePdvMax: Int
        get() = getDemonisBasePdvMax()

    @get:JvmName("getResiStringProp")
    val resiString: String
        get() = getResiString()

    @get:JvmName("getEsquivePMProp")
    val esquivePM: String
        get() = getEsquivePM()

    @get:JvmName("getFightBuffProp")
    val fightBuff: ArrayList<Effect>
        get() = getFightBuff()

    @get:JvmName("getOnHitBuffProp")
    val onHitBuff: ArrayList<BuffOnHitEffect>
        get() = getOnHitBuff()

    @get:JvmName("getLaunchedSortsProp")
    val launchedSorts: ArrayList<LaunchedSpell>
        get() = getLaunchedSorts()

    @get:JvmName("getPaProp")
    val pa: Int
        get() = getPa()

    @get:JvmName("getPmProp")
    val pm: Int
        get() = getPm()

    @get:JvmName("getProsProp")
    val pros: Int
        get() = getPros()

    @get:JvmName("getInitiativeProp")
    val initiative: Int
        get() = getInitiative()

    @get:JvmName("getLvlProp")
    val lvl: Int
        get() = getLvl()

    @get:JvmName("getPdvMaxOutFightProp")
    val pdvMaxOutFight: Int
        get() = getPdvMaxOutFight()

    @get:JvmName("getDefaultGfxProp")
    val defaultGfx: Int
        get() = getDefaultGfx()

    @get:JvmName("getVisualGfxIdProp")
    @set:JvmName("setVisualGfxIdProp")
    var visualGfxId: Int
        get() = getVisualGfxId()
        set(value) = setVisualGfxId(value)

    @get:JvmName("getPacketsNameProp")
    val packetsName: String
        get() = getPacketsName()

    private class ZobalModifier(val effectId: Int, val value: Int, var duration: Int, val caster: Fighter?, val spellId: Int)


    companion object {
        // Upstream 1.8.102 (Fighter.java:406-408, sprint S07).
        @JvmStatic
        fun calculateDemonisShieldPercent(maximumLife: Int, percent: Int): Int =
            if (percent <= 0) 0 else Math.max(1, Math.round(maximumLife * (percent / 100.0)).toInt())
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

