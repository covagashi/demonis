/*
Versión: 1.0.121-r146
Author: Demonis contributor
Script/File: Effect.java
Descripción: Ejecuta los primitives de efectos de combate y raccorde los mecánicas modernos a los procesamientos Retro existants.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package fight.spells

import area.map.GameCase
import client.Player
import common.Formulas
import common.PathFinding
import common.SocketManager
import entity.monster.Monster
import fight.Fight
import fight.Fighter
import fight.traps.Glyph
import fight.traps.Trap
import feature.frigost.FrigostRuntime
import feature.frigost.FrigostTriggeredSpellRuntime
import feature.modernclass.ModernClassEffectRegistry
import feature.modernclass.ModernSpellRegistry
import feature.modernclass.combat.ModernStateProtocol
import feature.modernclass.combat.PortalMechanicStateManager
import feature.modernclass.combat.RoublardBombManager
import feature.modernclass.combat.RoublardRuntimeCatalog
import feature.modernclass.combat.ZobalRuntimeCatalog
import feature.modernclass.combat.ZobalMaskManager
import game.GameServer
import game.world.World
import kernel.Constant
import org.apache.commons.lang3.ArrayUtils
import util.TimerWaiter

import java.util.*
import java.util.concurrent.TimeUnit
import org.slf4j.LoggerFactory
import client.modifStatByInvocator
import client.addKamas
import fight.getAllTrapsinAera
import fight.onFighterDie
import fight.removeTraped
import fight.getGTL

private val log = LoggerFactory.getLogger("fight.spells.Effect")

open class Effect {
    // Parametre
    private var id = 0 // ID de el efecto
    @get:JvmName("getEffectIDProp")
    var effectID = 0 // ID de el efecto
    private var isCCEffect = false // Si es un efecto de CC
    private var demonisNoCollisionDamage = false
    private var demonisModernDiagonal = false
    var effectTarget = 0 // Los targets que es sensato touché -
    var areaEffect: String? = null // La zona de impacto de el efecto
    var cell: GameCase? = null // La celda de lanzamiento de el efecto
        private set
    var args1 = 0 // A menudo mín (fijo cuando args2 =-1)
    var args2 = 0 // A menudo máx (puede ser a -1)
    var args3 = 0 // A menudo información complementario (puede ser vacío)
    var caster: Fighter? = null
    // Parámetro opcional
    var jet: String? = null // el tirada en dado (puede ser vacío) (además se va el déprécier je piensa, Inútil)
    private var type = EffectConstant.EFFECT_TYPE_SPELL // 0 = hechizo, 1 = Cac, (Añadir de otro ??), 2 = consommables
    private var elem = -1 // element de el efecto (-1 : SIN ELEM, 0 : NEUTRO, 1 : TIERRA, 2 : AGUA, 3 : FUEGO, 4 : ÁREA)

    // Para tipo Hechizo
    private var isSpell = false
    private var spellID = -1  // ID del hechizo
    private var gradeSpell = 0 // Grado del hechizo
    private var chanceToLaunch = 0
    var turn = 0
    @JvmField
    var trigger = -1
    @JvmField
    var onHitTrigger: EffectTrigger? = null  //  A terme faudrait cambiar el IsOnHitEffect por un 'Declanchement' Se habría 0 = debut de turno, 1= fin de turno, 2 = OnHit (Porque y'a de veneno en inicio y en fin en fuera de caso particular tipo Nervure)
    private var isBuff = false

    // Para Cac
    private var weaponID = 0
    private var weaponType = 0

    // Para los buffs
    open var isUnbuffable = true
    var fixvalue = 0
    var duration = 0
    @JvmField
    var isNewTurnEffect = false
    @JvmField
    var isEndTurnEffect = false
    @JvmField
    var isDirectEffect = false
    @JvmField
    var isOnHitEffect = false
    private var isPoison = false

    private var demonisBestElementHeal = false
    private var demonisHealCharacteristic = -1

    // Para los effetsOnHit
    @JvmField
    var impactedTarget = 0 // 0 - el effetOnHit se lanza sobria aquel que posee el efecto, 1 - se lanza sobria aquel que 'proc' el efecto

    // Un constructeur para los Efectos de Hechizo al carga de la BDD
    constructor(ID: Int, spellID: Int, spellGrade: Int, args1: Int, args2: Int, args3: Int, areaEffect: String?, chanceTolaunch: Int, turn: Int, isCCeffet: Boolean, jet: String?, effectTarget: Int, trigger: Int, triggerID: Int) {
        this.effectID = ID
        this.jet = jet
        this.areaEffect = areaEffect
        this.effectTarget = effectTarget
        this.spellID = spellID
        this.gradeSpell = spellGrade
        this.args1 = args1 // A menudo mín (fijo cuando args2 =-1)
        this.args2 = args2 // A menudo máx
        this.args3 = args3 // A menudo información complementario
        this.turn = turn
        if (turn > 0)
            this.isBuff = true

        if (chanceTolaunch != 0 && chanceTolaunch != 100)
            this.chanceToLaunch = chanceTolaunch

        this.isCCEffect = isCCeffet
        this.trigger = trigger
        when (this.trigger) {
            1 -> this.isOnHitEffect = true
            2 -> this.isNewTurnEffect = true
            3 -> this.isEndTurnEffect = true
            -1 -> this.isDirectEffect = true
            else -> this.isDirectEffect = true
        }

        if (this.isOnHitEffect && triggerID != -1) {
            this.onHitTrigger = World.world.getEffectTrigger(triggerID)
        }
    }

    // Un constructeur para los Copy
    constructor(effectID: Int, spellID: Int, spellGrade: Int, args1: Int, args2: Int, args3: Int, areaEffect: String?, turn: Int, isCCeffet: Boolean, jet: String?, effectTarget: Int, caster: Fighter?, type: Int, WeaponType: Int, WeaponID: Int, chanceTolaunch: Int, trigger: Int, onHitTrigger: EffectTrigger?) {
        this.effectID = effectID
        this.jet = jet
        this.areaEffect = areaEffect
        this.effectTarget = effectTarget
        this.spellID = spellID
        this.gradeSpell = spellGrade
        this.args1 = args1 // A menudo mín (fijo cuando args2 =-1)
        this.args2 = args2 // A menudo máx
        this.args3 = args3 // A menudo información complementario
        this.turn = turn
        this.duration = turn
        this.isCCEffect = isCCeffet
        this.caster = caster
        this.type = type
        this.weaponType = WeaponType
        this.weaponID = WeaponID
        if (turn > 0)
            this.isBuff = true

        if (chanceTolaunch != 0 && chanceTolaunch != 100)
            this.chanceToLaunch = chanceTolaunch

        this.isCCEffect = isCCeffet
        this.trigger = trigger
        when (this.trigger) {
            1 -> this.isOnHitEffect = true
            2 -> this.isNewTurnEffect = true
            3 -> this.isEndTurnEffect = true
            -1 -> this.isDirectEffect = true
            else -> this.isDirectEffect = true
        }

        if (this.isOnHitEffect && onHitTrigger != null) {
            this.onHitTrigger = onHitTrigger
        }

    }

    // Un constructeur para los efectos de armas
    constructor(effectID: Int, WeaponID: Int, WeaponType: Int, jet: String, args1: Int, args2: Int) {
        this.effectID = effectID
        this.jet = jet
        this.weaponID = WeaponID
        this.weaponType = WeaponType
        this.args1 = args1 // mínimo de dégat
        this.args2 = args2 // máximo de dégat
        this.args3 = 0
        this.isCCEffect = false
        this.turn = 0

        //this.areaEffect = PathFinding.getCiblesByZoneByWeapon(this, WeaponType, getMap().getCase(cellID), caster.getCell().getId());
        this.type = EffectConstant.EFFECT_TYPE_CAC
        // Hacer una función para haber la zona según el arma usada
        //this.areaEffect = getAreaEffect();
    }

    // Eso es un constructeur para los Objetos consommables
    constructor(aID: Int, aArgs: String, aSpell: Int, aSpellLevel: Int, transform: Boolean) {
        effectID = aID
        val argsblur = aArgs
        spellID = aSpell
        gradeSpell = aSpellLevel
        turn = 0
        type = EffectConstant.EFFECT_TYPE_CONSOMMABLE

        try {
            if (transform) {
                args1 = Integer.parseInt(argsblur.javaSplit(";")[0], 16)
                args2 = Integer.parseInt(argsblur.javaSplit(";")[1], 16)
                args3 = Integer.parseInt(argsblur.javaSplit(";")[2], 16)
            } else {
                args1 = Integer.parseInt(argsblur.javaSplit(";")[0])
                args2 = Integer.parseInt(argsblur.javaSplit(";")[1])
                args3 = Integer.parseInt(argsblur.javaSplit(";")[2])
            }

            if (argsblur.javaSplit(";").size >= 4)
                jet = argsblur.javaSplit(";")[3]
        } catch (ignored: Exception) {

        }
    }

    // El famoso constructeur para los buffs sobria los Personaje (a gusano cómo se hace)
    constructor(ID: Int, buffValue: Int, duration: Int, args1: Int, args2: Int, args3: Int, caster: Fighter?, spellID: Int, isUnbuffable: Boolean) {
        this.effectID = ID
        this.fixvalue = buffValue
        this.spellID = spellID
        this.args1 = args1 // A menudo mín (fijo cuando args2 =-1)
        this.args2 = args2 // A menudo máx
        this.args3 = args3 // A menudo información complementario
        this.duration = duration
        this.caster = caster
        this.isUnbuffable = isUnbuffable
        this.areaEffect = "Pa"
    }

    // Un constructeur para los buffsOnHit, sí porque no de valor es un buff oculto
    constructor(ID: Int, duration: Int, args1: Int, args2: Int, args3: Int, chance: Int, caster: Fighter?, spellID: Int) {
        this.effectID = ID
        this.spellID = spellID
        this.args1 = args1 // A menudo mín (fijo cuando args2 =-1)
        this.args2 = args2 // A menudo máx
        this.args3 = args3 // A menudo información complementario
        this.chanceToLaunch = chance
        this.duration = duration
        this.caster = caster
    }

    open fun getCopy(): Effect {
        return Effect(this.effectID, this.spellID, this.gradeSpell, this.args1, this.args2, this.args3, this.areaEffect, this.turn, this.isCCEffect, this.jet, this.effectTarget, this.caster, this.type, this.weaponType, this.weaponID, this.chanceToLaunch, this.trigger, this.onHitTrigger)
    }

    // El switch para los efectos sin objetivo necessaire
    open fun applyEffectWithoutTarget(fight: Fight, dmge: Int) {
        when (this.effectID) {
            4 -> this.applyEffect_4(fight)//Téléportation (Huida/Bond del félin/ Bond del iop)
            50 -> this.applyEffect_50(fight)//Llevar
            51 -> this.applyEffect_51(fight)//jeter
            109 -> this.applyEffect_109(fight, dmge)//Daño para el lanzador
            120 -> this.applyEffect_AddAP(this.caster, fight, dmge)//Bonus PA al lanzador
            180 -> this.applyEffect_180(fight)//Doble del sram
            181, 200 -> this.applyEffect_181(fight)//Invoca una criatura / Control Invocación
            185 -> this.applyEffect_185(fight)//Invoca una creature estático
            400 -> this.applyEffect_400(fight)//Crear un  trampa
            401, 402 -> this.applyEffect_402(fight)//Crear una glifo / Glifo de Blop
            780 -> this.applyEffect_780(fight)//ya spirituelle
            783 -> this.applyEffect_783(fight)//Empuja hasta a la casilla visé sin do piojo
            784 -> this.applyEffect_784(fight)//Raulebaque
            ModernClassEffectRegistry.ROUBLARD_BOMB_SPAWN -> RoublardBombManager.INSTANCE.spawn(fight, this.caster!!, this.cell!!)
            ModernClassEffectRegistry.ROUBLARD_BOMB_DETONATE -> RoublardBombManager.INSTANCE.detonate(fight, this.caster!!, this.cell!!)
            ModernClassEffectRegistry.ROUBLARD_BOMB_POWDER -> RoublardBombManager.INSTANCE.addPowder(fight, this.caster!!, this.cell!!)
            ModernClassEffectRegistry.ROUBLARD_BOMB_SWAP -> RoublardBombManager.INSTANCE.swapWithBomb(fight, this.caster!!, this.cell!!)
            ModernClassEffectRegistry.ROUBLARD_RUNTIME_DISPATCH -> RoublardRuntimeCatalog.apply(fight, this.caster, this.cell, this.spellID, this.gradeSpell, this.isCCEffect)
            ModernClassEffectRegistry.ZOBAL_SET_MASK -> ZobalMaskManager.INSTANCE.setMask(fight, this.caster!!, this.args3)
            else -> GameServer.a("Sin efecto de hechizo " + this.effectID + " Dev para el hechizo " + this.spellID + " sin objetivo necesario")
        }
    }

    // El switch para los efectos con todas los objetivos directement necessaire
    fun applyEffectOnAllTargetDirectly(fight: Fight, cibles: ArrayList<Fighter>) {
        when (this.effectID) {
            90 -> applyEffect_90(cibles, fight)//Transfert de vida
            else -> GameServer.a("Sin efecto de hechizo " + this.effectID + " Dev para el hechizo " + this.spellID + " que requiere todos los objetivos de una vez")
        }
    }

    // El enorme switch Casilla para los diferentes efecto de hechizos que necessite la objetivo
    open fun applyEffectOnTarget(fight: Fight, target0: Fighter, dmge: Int) {
        var target = target0
        var isCac = false
        if (this.type == 1) {
            isCac = true
        }

        if (target.isDead())
            return

        this.elem = EffectConstant.getElemSwitchEffect(this.effectID)

        // Caso particuliers si la objetivo a de efectos específico (tipo sacrificio)
        if (ArrayUtils.contains(EffectConstant.IS_DIRECTDAMMAGE_EFFECT, this.effectID) && this.turn == 0) {
            // Se debuff invisibilité Si es un hechizo de dégat direct
            val caster = this.caster!!
            if (caster.isHide())
                caster.unHide(this.spellID)
            // Se gestiona los caso específico de protección de target
            target = getRealTargetSwitchBuff(fight, target)

            if (!this.isPoison) {
                // Se gestiona los caso específico tipo Dérobade
                getRealEffectSwitchBuff(fight, target)
            }

        }
        if (!this.isOnHitEffect) {
            when (this.effectID) {
                // Los efectos de déplacement con objetivo
                5 -> applyEffect_5(target, fight)//Repele de X casilla
                6 -> applyEffect_6(target, fight)//Atrae de X casilla
                423 -> applyEffect_423(target, fight)//Avanza el lanzador de X casillas hacia la objetivo
                2127 -> applyEffect_6(target, fight)//se Atrae de X casilla (se verá más tard para invertir)
                8 -> applyEffect_8(target, fight)//Echange los posición de 2 jugador
                // Los efectos especiales de MP
                77 -> applyEffect_77(target, fight, dmge)//Vuelo de PM
                78 -> applyEffect_AddMP(target, fight, false, dmge)//Bonus PM
                127 -> applyEffect_RetMP(target, fight, dmge)//Retirada PM
                128 -> applyEffect_AddMP(target, fight, true, dmge)//+PM
                169 -> applyEffect_169(target, fight, dmge)//Pérdida PM no esquivable
                // Los efectos especiales de PA
                84 -> applyEffect_84(target, fight, dmge)//Vuelo de PA
                101 -> applyEffect_RetAP(target, fight, dmge)//Retirada PA
                111 -> applyEffect_AddAP(target, fight, dmge)//+ X PA
                168 -> applyEffect_168(target, fight, dmge)//Pérdida PA no esquivable
                // Los efectos de Cura
                81 -> applyEffect_81(target, fight, isCac, dmge)// Cura, PDV devueltos
                108 -> applyEffect_108(target, fight, isCac, dmge)//Curación
                143 -> applyEffect_143(target, fight, dmge)// PDV rendu (curación sin boost de intel pero justo de +curación ???)
                // Los efectos de dégat
                82 -> applyEffect_82(target, fight, dmge)//Vuelo de Vida fijo
                85, 86, 87, 88, 89 -> applyEffect_PerVitaMaxDmg(target, fight, dmge)//Daño %vida
                91, 92, 93, 94, 95 -> applyEffect_LifeSteal(target, fight, isCac, dmge)//Vuelo de Vida
                96, 97, 98, 99, 100 -> applyEffect_DamageElem(target, fight, isCac, dmge)//Daño
                275, 276, 277, 278, 279, 295, 296, 297, 298, 299 -> applyEffect_PerVitaLostDmg(target, fight, dmge)//Daños : X% de la vida faltante de el atacante
                671 -> applyEffect_671(target, fight, dmge)//Daños : X% de la vida de el atacante (neutro)
                672 -> applyEffect_672(target, fight)//Daños : X% de la vida de el atacante (neutro) - A la celda visé
                // Los efectos de alcance
                116, 117 -> applyEffect_PO(target, fight, dmge)//Malus PO / Bonus PO
                320 -> applyEffect_320(fight, target, dmge)//Vuelo de PO
                // Los boost en valor definida al lanzamiento
                105, 110, 112, 114, 115, 118, 119, 121, 122, 123, 124, 125, 126, 138, 142, 144, 145, 152, 153, 154, 155, 156, 157, 160, 161, 162, 163, 171, 176, 177, 178, 179, 182, 183, 184, 186, 210, 211, 212, 213, 214, 215, 216, 217, 218, 219, 240, 241, 242, 243, 244, 245, 246, 247, 248, 249, 265, EffectConstant.STATS_ADD_FLEE, EffectConstant.STATS_REM_FLEE, EffectConstant.STATS_REM_TACKLE, EffectConstant.STATS_ADD_TACKLE, EffectConstant.STATS_ADD_PUSH_DAMAGE -> applyEffect_Buff(target, fight, true, dmge)
                ModernClassEffectRegistry.ROUBLARD_PULSAR_DAMAGE -> applyDemonisPulsarDamage(fight, target, dmge)
                ModernClassEffectRegistry.ZOBAL_SHIELD -> target.addDemonisShieldPercent(Math.max(0, this.args1), this.turn, this.caster, this.spellID)
                ModernClassEffectRegistry.ZOBAL_FURIA_POWER -> applyDemonisFuriaPower(fight)
                // Los efectos speciaux
                130 -> applyEffect_130(fight, target, dmge)//Vuelo de kamas
                131 -> applyEffect_131(target)//Veneno : X Pdv  por PA
                132 -> applyEffect_132(target, fight)//Quita los envoutements
                140 -> applyEffect_140(target)//Pasar el turno
                141 -> applyEffect_141(fight, target)//Mata la objetivo
                149 -> applyEffect_149(fight, target)//Cambio el apariencia
                150 -> applyEffect_150(fight, target)//Invisibilité
                164, 220 -> applyEffect_BuffMinValue(target)// Daños reducidos en x% / Devuelve daño
                165 -> applyEffect_165()// Maîtrises
                202 -> applyEffect_202(fight, target)//Perception
                266 -> applyEffect_266(fight, target, dmge)//Vuelo Suerte
                267 -> applyEffect_267(fight, target, dmge)//Vuelo vitalidad
                268 -> applyEffect_268(fight, target, dmge)//Vuelo agitlité
                269 -> applyEffect_269(fight, target, dmge)//Vuelo intell
                270 -> applyEffect_270(fight, target, dmge)//Vuelo sabiduría
                271 -> applyEffect_271(fight, target, dmge)//Vuelo fuerza
                // Todo eso es de boost sin valor, justo un hechizo con efecto tenido en cuenta más tard
                9, 79, 106, 107, 765, 281, 282, 283, 284, 285, 286, 287, 288, 289, 290, 291, 292, 294, 750, 776, 781, 782 -> applyEffect_SpellBuff(target)
                293 -> applyEffect_SpellBuffUnbuffable(target)//Boost los dégats de un hechizo después lanzamiento (gestionado en otra parte également).
                405 -> applyEffect_405(target, fight)//mata una invoca para en añadir una
                666 -> {
                }//No de efecto complementario
                670 -> {
                }// TODO : no dev pero jamás usado por dofus
                786 -> applyEffect_786(fight)//EFECTO : Curación el lanzador después de el ataque
                787 -> {
                }//Aplica un hechizo sobria la objetivo
                788 -> applyEffect_788(target)//Chatiment de X sobria Y turnos
                982, 983, 984 -> applyEffect_FrigostTriggeredSpell(target, fight)
                950 -> applyEffect_950(fight, target)//Aplica Estado X
                951 -> applyEffect_951(fight, target)//Quita Estado X
                else -> GameServer.a("Sin efecto de hechizo " + effectID + " Dev para el hechizo " + spellID)
            }
        } else {
            // Se va creado un nouvel efecto sin la condición
            // Se creado un buff oculto que se lanza cuando tapé
            var CopySpell: Effect? = null
            when (effectID) {
                89 -> {
                    CopySpell = Effect(this.effectID, this.spellID, this.gradeSpell, this.args1, this.args2, this.args3, this.areaEffect, 0, this.isCCEffect, this.jet, this.effectTarget, this.caster, this.type, -1, -1, this.chanceToLaunch, -1, null)
                    target.addBuff(this.effectID, 0, this.turn, this.args1, this.args2, this.args3, true, this.spellID, this.caster, true)
                }
                EffectConstant.EFFECTID_PASSTURN -> CopySpell = Effect(this.effectID, this.spellID, this.gradeSpell, this.args1, this.args2, this.args3, this.areaEffect, 1, this.isCCEffect, this.jet, this.effectTarget, this.caster, this.type, -1, -1, this.chanceToLaunch, -1, null)
                108 -> CopySpell = Effect(this.effectID, this.spellID, this.gradeSpell, this.args1, this.args2, this.args3, this.areaEffect, 0, this.isCCEffect, this.jet, this.effectTarget, this.caster, this.type, -1, -1, this.chanceToLaunch, -1, null)// Los curaciones en OnHit se lanza todos directement ?
                950, 951 -> CopySpell = Effect(this.effectID, this.spellID, this.gradeSpell, this.args1, this.args2, this.args3, this.areaEffect, this.turn, this.isCCEffect, this.jet, this.effectTarget, this.caster, this.type, -1, -1, this.chanceToLaunch, -1, null)
                else -> CopySpell = Effect(this.effectID, this.spellID, this.gradeSpell, this.args1, this.args2, this.args3, this.areaEffect, this.turn, this.isCCEffect, this.jet, this.effectTarget, this.caster, this.type, -1, -1, this.chanceToLaunch, -1, null)
                //target.addBuff(this.effectID,0,this.turn,this.args1,this.args2,this.args3,true,this.spellID,this.caster, true);
            }
            var duration = this.turn
            if ((caster === target) && target.canPlay())
                duration += 1
            target.addBuffOnHit(this.effectID, this.args1, this.args2, this.args3, this.chanceToLaunch, duration, this.onHitTrigger, CopySpell, this.caster, this.spellID, this.impactedTarget)
            // Se rajoute cuando mismo el buff para el haber en la barra de efecto
        }

        // Si la objetivo es muerta después de el efecto
        if (target.pdv <= 0 && !target.isDead()) {
            target.pdv = 0
            fight.onFighterDie(target, this.caster!!)
        }

    }

    // Nueva función para aplicar los buffs onHit, Así que la se hace un truc que va justo verificador los BuffOnHit relleno en la lista y si el déclanchement es validado en función de el efecto ID lanzado
    private fun applyEffectAfterHit(fight: Fight, target: Fighter, caster: Fighter, damageDone: Int) {
        if (this.isPoison) // Los venenos no aplican los Efecto Se Golpe
            return

        if (damageDone > 0 && ArrayUtils.contains(EffectConstant.IS_DIRECTDAMMAGE_EFFECT, this.effectID)) {
            FrigostRuntime.INSTANCE.onDamageEffectResolved(fight, caster, target, damageDone)
        }

        target.onHitBuff.sortBy { it.effectID }
        Collections.reverse(target.onHitBuff)

        // Nueva gestión de efecto OnHit
        for (onHitEffect in target.onHitBuff) {
            run loop@{
                // gestión de la suerte de el efecto onHit (Sí eso existe sobria el Ougah)
                if (onHitEffect.getChance() != 0 && onHitEffect.getChance() != 100) {
                    val r = Random()
                    val randomNumber = r.nextInt(100) + 1
                    if (randomNumber >= onHitEffect.getChance()) {
                        return@loop
                    }
                }

                // Se verificación si el effect_ID es en los Ids de déclanchement voulu
                if (onHitEffect.getBuffOnHitConditions().getEffectsTriggering().contains(this.effectID)) {
                    //System.out.println("Hay uno " + this.effectID + " / " + onHitEffect.getSpellEffectToApply().getEffectID() );
                    val toApply = onHitEffect.getSpellEffectToApply()
                    when (onHitEffect.effectID) {
                        786 -> {// Árbol de Vida, curación aquel que el tape
                            if (damageDone < 1) {
                                return@loop
                            }
                            var healFinal = damageDone
                            val pdvMax = caster.pdvMax
                            if ((healFinal + caster.pdv) > pdvMax)
                                healFinal = pdvMax - caster.pdv
                            if (healFinal < 1)
                                healFinal = 0

                            caster.removePdv(caster, -healFinal)
                            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 108, target.id.toString() + "", caster.id.toString() + "," + healFinal, this.effectID)
                        }
                        788 -> {
                            if (damageDone < 1) {
                                return@loop
                            }
                            val taux = if (caster.player == null) 1 else 2
                            var gain = damageDone / taux
                            var max = 0
                            val stat = toApply.effectID
                            try {
                                max = toApply.args1
                            } catch (e: Exception) {
                                log.error("Error en applyEffectAfterHit", e)
                                return@loop
                            }

                            //se quita al máx posible la valor ya ganado sobria el chati
                            val oldValue = if (target.chatiValue[stat] == null) 0 else target.chatiValue[stat]!!
                            max -= oldValue
                            //Si ganancia demasiado gran, se el reduce al máx
                            if (gain > max) gain = max

                            if (gain == 0)
                                return@loop

                            //Se pone a día los valores de chatis
                            val newValue = oldValue + gain

                            if (stat == 108) {
                                // Chatiment vitalesque probablemente a retomar
                                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, stat, target.id.toString() + "", target.id.toString() + "," + gain + "," + 5, elem)
                                target.pdv = target.pdv + gain
                                if (target.player != null) SocketManager.GAME_SEND_STATS_PACKET(target.player!!)
                            } else {
                                target.chatiValue[stat] = newValue
                                target.addBuff(stat, gain, toApply.duration, toApply.args1, -1, -1, true, toApply.getSpell(), target, true)
                                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, stat, target.id.toString() + "", target.id.toString() + "," + gain + "," + 5, elem)
                            }
                        }
                        950 -> {// se añade un estado
                            val etatId = toApply.args3
                            target.setState(etatId, toApply.duration)
                            target.addBuff(toApply.effectID, etatId, toApply.duration, toApply.args1, -1, -1, false, toApply.getSpell(), caster, true)
                            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, onHitEffect.effectID, target.id.toString() + "", target.id.toString() + "," + etatId + ",1")
                        }
                        951 -> {// se elimina un estado
                            if (!target.haveState(toApply.args3))
                                return@loop
                            //se quita el tat
                            val etatId2 = toApply.args3
                            target.setState(etatId2, 0)
                            target.debuffState(etatId2)
                            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 950, target.id.toString() + "", target.id.toString() + "," + etatId2 + ",0")
                        }
                        else -> {
                            val dmg = Formulas.getRandomJet(onHitEffect.getSpellEffectToApply().args1, onHitEffect.getSpellEffectToApply().args2, caster)
                            if (onHitEffect.getBuffOnHitConditions().getTarget() == 1) {
                                //System.out.println("Golpe sobre el objetivo" + onHitEffect.getSpellEffectToApply().effectID);
                                onHitEffect.getSpellEffectToApply().applyEffectOnTarget(fight, caster, dmg)
                            } else {
                                //System.out.println("Golpe sobre el lanzador" + onHitEffect.getSpellEffectToApply().effectID);
                                onHitEffect.getSpellEffectToApply().applyEffectOnTarget(fight, target, dmg)
                            }
                        }
                    }
                }
            }
        }
    }

    private fun applyEffect_PO(target: Fighter, fight: Fight, dmg: Int)//Malus PO
    {
        val `val` = Formulas.getAlteredJet(dmg, args2, target, caster!!)
        target.addBuff(effectID, `val`, turn, args1, args2, args3, true, spellID, caster, true)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, effectID, caster!!.id.toString() + "", target.id.toString() + "," + `val` + "," + turn, this.effectID)

        // TODO : se es sobria que es útil ????
		/*if (target.canPlay() && target == caster)
			target.getTotalStats().addOneStat(effectID, val);*/
    }

    private fun applyEffect_320(fight: Fight, target: Fighter, dmg: Int) {
        val value = Formulas.getAlteredJet(dmg, args2, target, caster!!)

        target.addBuff(EffectConstant.STATS_REM_PO, value, turn, args1, args2, args3, true, spellID, caster, true)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_REM_PO, caster!!.id.toString() + "", target.id.toString() + "," + value + "," + turn, this.effectID)

        val num = value
        if (num != 0) {
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_ADD_PO, caster!!.id.toString() + "", caster!!.id.toString() + "," + num + "," + turn, this.effectID)
            val caster = this.caster!!
            caster.addBuff(EffectConstant.STATS_ADD_PO, num, turn, args1, args2, args3, true, spellID, caster, true)
            //Ganancia de PO durante el turno de juego
            if (caster.canPlay())
                caster.totalStats.addOneStat(EffectConstant.STATS_ADD_PO, num)
        }
    }

    //Buff con valor a calcular porque variable
    private fun applyEffect_Buff(target: Fighter, fight: Fight, isUnbuffable: Boolean, dmg: Int): Int {
        val `val` = Formulas.getAlteredJet(dmg, args2, target, caster!!)
        target.addBuff(effectID, `val`, turn, args1, args2, args3, isUnbuffable, spellID, caster, true)
        sendClientBuff(fight, effectID, `val`, target.id, false)
        return `val`
    }

    // Se rajouter un buff boost
    private fun applyEffect_SpellBuff(target: Fighter) {
        target.addBuff(effectID, -1, turn, args1, args2, args3, true, spellID, caster, true)
    }

    // Se rajouter un buff boost
    private fun applyEffect_SpellBuffUnbuffable(target: Fighter) {
        target.addBuff(effectID, -1, turn, args1, args2, args3, false, spellID, caster, true)
    }


    // Teleportation
    private fun applyEffect_4(fight: Fight) { // Teleportation
        if (feature.modernclass.combat.ModernMovementPolicy.immovable(caster)) return
        val cell = this.cell!!
        if (cell.isWalkable(true) && !fight.isOccuped(cell.getId()))//Si la casilla es toma, vaviterse que los jugadores se montent encima *-*
        {
            val caster = this.caster!!
            val fromCellId = caster.cell!!.getId()
            caster.cell!!.getFighters().clear()
            caster.setCell(cell)
            caster.cell!!.addFighter(caster)
            this.sendClientAction(fight, caster.id, caster.id, cell.getId(), this.effectID)
            FrigostRuntime.INSTANCE.onForcedMoveResolved(
                    fight, caster, caster, fromCellId, cell.getId(), this.effectID, spellID)
            this.checkTraps(fight, caster, 1200.toShort())
        } else {
            GameServer.a("Casilla ya ocupada")
        }
        return
    }

    // Se empuja
    private fun applyEffect_5(target: Fighter, fight: Fight) {
        if (feature.modernclass.combat.ModernMovementPolicy.immovable(target)) return
        // Si es una invo estático eso mueve no
        if (target.mob != null) {
            if (ArrayUtils.contains(Constant.STATIC_INVOCATIONS, target.mob!!.template.id))
                return
        }

        // Si se a el estado enraciné se mueve no
        if (target.haveState(EffectConstant.ETAT_ENRACINE))
            return
        if (target.haveState(157) || feature.modernclass.combat.ForgelanceSpearManager.INSTANCE.isSpear(target)) return // Modern spear cannot be pushed.
        if (demonisModernDiagonal && feature.modernclass.combat.ModernDiagonalMovement.apply(fight, caster!!, target, this.cell!!, args1, true, demonisNoCollisionDamage, spellID)) return

        var cell = this.cell
        if (target.cell!!.getId() == this.cell!!.getId() || spellID == 73)
            cell = feature.modernclass.combat.EliotropeSpellProjection.origin(caster, spellID)

        val pushFromCellId = target.cell!!.getId()
        var newCellId = PathFinding.newCaseAfterPush(fight, cell!!, target.cell!!, args1)
        val collision = newCellId < 0

        if (newCellId == 0)
            return

        if (newCellId < 0) {
            var a = -newCellId
            val factor = Formulas.getRandomJet(Constant.DO_POU_DOMMAGE)
            val pushingLevel = feature.gladiatrool.GladiaPolicy.pushingLevel(
                    fight.getType() == Constant.FIGHT_TYPE_GLADIATROOL,
                    if (caster!!.isInvocation()) caster!!.invocator!!.lvl else caster!!.lvl)
            // No e modificar el arrondi histórico fuera de arena.
            var b = pushingLevel / 50.0
            if (b < 0.1) b = 0.1

            var finalDmg = (factor * b * a).toInt()
            finalDmg += caster!!.totalStats.getEffect(EffectConstant.STATS_ADD_PUSH_DAMAGE)
            finalDmg += feature.modernclass.combat.HuppermagePortalRuntime.pushResistancePenalty(target)

            if (finalDmg < 1) finalDmg = 1
            if (finalDmg > target.pdv) finalDmg = target.pdv

            if (target.hasBuff(184)) {
                finalDmg -= target.getBuff(184)!!.fixvalue//Réduction physique
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 105, caster!!.id.toString() + "", target.id.toString() + "," + target.getBuff(184)!!.fixvalue)
            }
            if (target.hasBuff(105)) {
                finalDmg -= target.getBuff(105)!!.fixvalue//Inmune
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 105, caster!!.id.toString() + "", target.id.toString() + "," + target.getBuff(105)!!.fixvalue)
            }
            // La resistencia de poussée Portal queda neutro para todos los combatientes que no portent este estado técnica.
            finalDmg = PortalMechanicStateManager.INSTANCE.adjustPushDamage(target, caster, finalDmg)
            if (demonisNoCollisionDamage) finalDmg = 0
            if (finalDmg > 0) {
                if (finalDmg > 200) finalDmg = Formulas.getRandomValue(189, 211)
                target.removePdv(caster, finalDmg)
                PortalMechanicStateManager.INSTANCE.onPushDamage(target)
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 100, caster!!.id.toString() + "", target.id.toString() + ",-" + finalDmg)
                if (target.pdv <= 0) {
                    fight.onFighterDie(target, caster!!)
							/*if (target.canPlay() && target.getPlayer() != null) fight.endTurn(false);
							else if (target.canPlay()) target.setCanPlay(false);*/
                    return
                }
            }
            a = args1 - a
            newCellId = PathFinding.newCaseAfterPush(fight, cell, target.cell!!, a)

            val dir = PathFinding.getDirBetweenTwoCase(cell.getId(), target.cell!!.getId(), fight.getMap(), true)
            val nextCase = fight.getMap().getCase(PathFinding.GetCaseIDFromDirrection(target.cell!!.getId(), dir, fight.getMap(), true))

            if (!demonisNoCollisionDamage && nextCase != null && nextCase.getFirstFighter() != null) {
                val wallTarget = nextCase.getFirstFighter()!!
                finalDmg /= 2
                if (finalDmg < 1) finalDmg = 1
                finalDmg = PortalMechanicStateManager.INSTANCE.adjustPushDamage(wallTarget, caster, finalDmg)
                if (finalDmg > 0) {
                    wallTarget.removePdv(caster, finalDmg)
                    PortalMechanicStateManager.INSTANCE.onPushDamage(wallTarget)
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 100, caster!!.id.toString() + "", wallTarget.id.toString() + ",-" + finalDmg)
                    FrigostRuntime.INSTANCE.onPushCollision(fight, caster!!, target, wallTarget, finalDmg)
                    if (wallTarget.pdv <= 0)
                        fight.onFighterDie(wallTarget, caster!!)
                } else {
                    FrigostRuntime.INSTANCE.onPushCollision(fight, caster!!, target, wallTarget, 0)
                }
            }

            if (newCellId == 0)
                return
            if (fight.getMap().getCase(newCellId) == null)
                return
        }

        target.cell!!.getFighters().clear()
        target.cell = fight.getMap().getCase(newCellId)!!
        target.cell!!.addFighter(target)

        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 5, caster!!.id.toString() + "", target.id.toString() + "," + newCellId)
        FrigostRuntime.INSTANCE.onPushResolved(fight, caster!!, target, pushFromCellId, newCellId, collision)
        feature.modernclass.combat.ForgelanceSpearManager.INSTANCE.refresh(fight)
        feature.gladiatrool.GladiaRoyalmouth.pushed(fight, caster, target, pushFromCellId, newCellId, collision)
        Trap.doTraps(fight, target)
        //this.cell = target.getCell();

        return
    }

    // Se atrae
    private fun applyEffect_6(target: Fighter, fight: Fight) {
        if (feature.modernclass.combat.ModernMovementPolicy.immovable(target)) return
        if (feature.modernclass.combat.ForgelanceSpearManager.INSTANCE.isSpear(target)) return

        if (target.haveState(EffectConstant.ETAT_ENRACINE))
            return
        if (target.haveState(157)) return
        if (demonisModernDiagonal && feature.modernclass.combat.ModernDiagonalMovement.apply(fight, caster!!, target, this.cell!!, args1, false, true, spellID)) return

        var eCell = cell
        //Si mismo casilla
        if (target.cell!!.getId() == cell!!.getId()) {
            //se toma la celda lanzador
            eCell = feature.modernclass.combat.EliotropeSpellProjection.origin(caster, spellID)
        }
        var newCellID = PathFinding.newCaseAfterPush(fight, eCell!!, target.cell!!, -args1)
        if (newCellID == 0)
            return

        if (newCellID < 0)//Si at bloqu
        {
            val a = -(args1 + newCellID)
            newCellID = PathFinding.newCaseAfterPush(fight, (if (demonisModernDiagonal) eCell else caster!!.cell)!!, target.cell!!, a)
            if (newCellID == 0)
                return

            if (fight.getMap().getCase(newCellID) == null)
                return
        }

        val fromCellId = target.cell!!.getId()
        target.cell!!.getFighters().clear()
        target.cell = fight.getMap().getCase(newCellID)!!
        target.cell!!.addFighter(target)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 5, caster!!.id.toString() + "", target.id.toString() + "," + newCellID)
        FrigostRuntime.INSTANCE.onForcedMoveResolved(
                fight, caster!!, target, fromCellId, newCellID, this.effectID, spellID)
        this.checkTraps(fight, target, 1500.toShort())
        //this.cell = target.getCell();
        return
    }

    // El lanzador avanza hacia la objetivo sin desplazar esta última.
    private fun applyEffect_423(target: Fighter?, fight: Fight) {
        if (target == null || caster == null || caster!!.isDead())
            return
        val caster = this.caster!!
        if (caster.haveState(EffectConstant.ETAT_ENRACINE))
            return
        if (target.cell == null || caster.cell == null || target.cell!!.getId() == caster.cell!!.getId())
            return

        val fromCellId = caster.cell!!.getId()
        var newCellId = PathFinding.newCaseAfterPush(fight, target.cell!!, caster.cell!!, -args1)
        if (newCellId == 0)
            return
        if (newCellId < 0) {
            val reachableDistance = -(args1 + newCellId)
            if (reachableDistance == 0)
                return
            newCellId = PathFinding.newCaseAfterPush(fight, target.cell!!, caster.cell!!, reachableDistance)
            if (newCellId <= 0)
                return
        }

        val destination = fight.getMap().getCase(newCellId)
        if (destination == null || destination.getFirstFighter() != null)
            return
        caster.cell!!.getFighters().clear()
        caster.cell = destination
        caster.cell!!.addFighter(caster)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 423, caster.id.toString() + "", caster.id.toString() + "," + newCellId)
        FrigostRuntime.INSTANCE.onForcedMoveResolved(
                fight, caster, caster, fromCellId, newCellId, this.effectID, spellID)
        this.checkTraps(fight, caster, 1500.toShort())
    }

    // Se intercambia de posición
    private fun applyEffect_8(target: Fighter, fight: Fight) {
        if (feature.modernclass.combat.ModernMovementPolicy.immovable(caster) || feature.modernclass.combat.ModernMovementPolicy.immovable(target)) return

        if (target == null)
            return//no debería llegar
        if (target.haveState(EffectConstant.ETAT_ENRACINE))
            return//Estabilización
        val caster = this.caster!!
        if (caster.haveState(EffectConstant.ETAT_PESANTEUR))
            return//Gravedad
        if (target.haveState(EffectConstant.ETAT_PESANTEUR))
            return//Gravedad
        if (target.haveState(EffectConstant.ETAT_PORTE)) {
            if (caster.player != null) {
                caster.player!!.sendMessage("No es posible usar este hechizo con alguien que está en estado portado")
            }
            return
        }
        if (target.haveState(EffectConstant.ETAT_PORTEUR)) {
            if (caster.player != null) {
                caster.player!!.sendMessage("No es posible usar este hechizo con alguien que está en estado portador")
            }
            return
        }
        if (caster.haveState(EffectConstant.ETAT_PORTE)) {
            if (caster.player != null) {
                caster.player!!.sendMessage("No es posible usar este hechizo porque estás en estado portado")
            }
            return
        }
        if (caster.haveState(EffectConstant.ETAT_PORTEUR)) {
            if (caster.player != null) {
                caster.player!!.sendMessage("No es posible usar este hechizo porque estás en estado portador")
            }
            return
        }

        //se quita los personajes de casillas
        target.cell!!.getFighters().clear()
        caster.cell!!.getFighters().clear()
        //se retiene las casillas
        val exTarget = target.cell
        val exCaster = caster.cell
        val targetFromCellId = exTarget!!.getId()
        val casterFromCellId = exCaster!!.getId()
        //se cambio las casillas
        target.cell = exCaster
        caster.cell = exTarget
        //se añade los luchadores a las casillas
        target.cell!!.addFighter(target)
        caster.cell!!.addFighter(caster)

        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4, caster.id.toString() + "", target.id.toString() + "," + exCaster.getId())
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4, caster.id.toString() + "", caster.id.toString() + "," + exTarget.getId())
        FrigostRuntime.INSTANCE.onForcedMoveResolved(
                fight, caster, target, targetFromCellId, target.cell!!.getId(), this.effectID, spellID)
        FrigostRuntime.INSTANCE.onForcedMoveResolved(
                fight, caster, caster, casterFromCellId, caster.cell!!.getId(), this.effectID, spellID)

        this.checkTraps(fight, target, 1500.toShort())
        this.checkTraps(fight, caster, 1500.toShort())
        //this.cell = target.getCell();
        return
    }

    // Dérobade
    private fun applyEffect_9(target: Fighter) {
        target.addBuff(effectID, -1, turn, args1, args2, args3, true, spellID, caster, true)
    }

    // Llevar
    private fun applyEffect_50(fight: Fight) {
        //Llevar
        val cell = this.cell ?: return
        val target = cell.getFirstFighter() ?: return
        if (feature.modernclass.combat.ModernMovementPolicy.immovable(target)) return
        if (feature.modernclass.combat.ForgelanceSpearManager.INSTANCE.isSpear(target)) return
        if (target.mob != null)
            for (i in Constant.STATIC_INVOCATIONS)
                if (i == target.mob!!.template.id)
                    return
        if (target.haveState(6)) return//Estabilización

        //se quita el llevado de su casilla
        target.cell!!.getFighters().clear()
        //se lui definida su nueva casilla
        target.cell = caster!!.cell

        //se aplica los estados
        target.setState(EffectConstant.ETAT_PORTE, 1)
        val caster = this.caster!!
        caster.setState(EffectConstant.ETAT_PORTEUR, 1)
        //se vincula los 2 Luchador
        target.setHoldedBy(caster)
        caster.isHolding = target

        //Se envían los paquetes
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 50, caster.id.toString() + "", "" + target.id, this.effectID)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 950, target.id.toString() + "", target.id.toString() + "," + EffectConstant.ETAT_PORTE + ",1")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 950, caster.id.toString() + "", caster.id.toString() + "," + EffectConstant.ETAT_PORTEUR + ",1")
        TimerWaiter.addNext(Runnable { fight.setCurAction("") }, 1500L, TimeUnit.MILLISECONDS)
    }

    // Jeter
    private fun applyEffect_51(fight: Fight) {
        //Si casilla no libre
        val cell = this.cell ?: return
        if (!cell.isWalkable(true) || cell.getFighters().size > 0) return
        val caster = this.caster!!
        val target = caster.isHolding ?: return
        val fromCellId = target.cell!!.getId()

        //se añade el llevado a su casilla
        target.setCell(cell)
        target.cell!!.addFighter(target)

        //se quita los estados
        target.setState(EffectConstant.ETAT_PORTE, 0, caster.id) //infinite duration
        caster.setState(EffectConstant.ETAT_PORTEUR, 0, caster.id) //infinite duration

        //se dado-vincula los 2 Luchador
        target.setHoldedBy(null)
        caster.setIsHolding(null)

        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 51, caster.id.toString() + "", cell.getId().toString() + "")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 950, target.id.toString() + "", target.id.toString() + "," + EffectConstant.ETAT_PORTE + ",0")
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 950, caster.id.toString() + "", caster.id.toString() + "," + EffectConstant.ETAT_PORTEUR + ",0")
        FrigostRuntime.INSTANCE.onForcedMoveResolved(
                fight, caster, target, fromCellId, target.cell!!.getId(), this.effectID, spellID)

        this.checkTraps(fight, target, 500.toShort())
    }

    // Vuelo PM - Finito !
    private fun applyEffect_77(target: Fighter, fight: Fight, dmge: Int) {
        val value = applyEffect_RetMP(target, fight, dmge)

        if (value < 1)
            return

        if (value != 0) {
            if (turn != 0)
                caster!!.addBuff(EffectConstant.STATS_ADD_PM2, value, turn, args1, args2, args3, false, spellID, caster, false)

            sendClientBuff(fight, EffectConstant.STATS_ADD_PM2, value, caster!!.id, false)
            val caster = this.caster!!
            if (caster.canPlay())
                caster.setCurPm(fight, value)
        }
    }

    //Bonus PM (debuffable) (Casi no usado) - Finito !
    private fun applyEffect_AddMP(target: Fighter, fight: Fight, isUnbuffable: Boolean, dmg: Int) {
        val `val` = applyEffect_Buff(target, fight, isUnbuffable, dmg)
        if (target.canPlay())
            target.setCurPm(fight, `val`)

        //sendClientBuff(fight,effectID,val,target.getId(),false);
    }

    //Retirada PM (debuffable) - Finito !
    private fun applyEffect_RetMP(target: Fighter, fight: Fight, dmg: Int): Int {
        val value = Formulas.getAlteredJet(dmg, args2, target, caster!!)
        var retrait = Formulas.getPointsLost('m', value, caster!!, target)
        retrait = FrigostRuntime.INSTANCE.adjustMpRemoval(fight, caster!!, target, value, retrait, spellID)

        if ((value - retrait) > 0)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 309, caster!!.id.toString() + "", target.id.toString() + "," + (value - retrait), this.effectID)

        if (retrait <= 0)
            return 0

        if (turn != 0) {
            target.addBuff(effectID, retrait, turn, args1, args2, args3, true, spellID, caster, true)
            sendClientBuff(fight, EffectConstant.STATS_REM_PM, retrait, target.id, true)
        } else {
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_REM_PM, caster!!.id.toString() + "", target.id.toString() + "," + -retrait, this.effectID)
            // Si el próximo turno del jugadores es el turno actual se el posición directement,
            if (fight.fighterByOrdreJeu === target) {
                target.setCurPm(fight, -retrait)
            } else { // si no se el prepara para su debut de próximo turno próximo
                target.curRemovedPm = target.curRemovedPm + retrait
            }
        }

        FrigostRuntime.INSTANCE.onMpRemoved(fight, caster!!, target, retrait)
        feature.gladiatrool.GladiaFightRules.pointsRemoved(fight, target, retrait)
        applyEffectAfterHit(fight, target, caster!!, retrait)
        return value
    }

    // Rehecho a probar // - PA, no esquivables
    private fun applyEffect_168(cible: Fighter, fight: Fight, dmg: Int) {
        val value = Formulas.getAlteredJet(dmg, args2, cible, caster!!)
        cible.addBuff(effectID, value, turn, args1, args2, args3, true, spellID, caster, true)

        //if (turn <= 1 )
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_REM_PA, cible.id.toString() + "", cible.id.toString() + ",-" + value, this.effectID)

        if (fight.fighterByOrdreJeu === cible)
            fight.setCurFighterPa(fight.getCurFighterPa() - value)

        feature.gladiatrool.GladiaFightRules.pointsRemoved(fight, cible, value)
        applyEffectAfterHit(fight, cible, caster!!, value)
    }

    // Rehecho a probar // - PM, no esquivables
    private fun applyEffect_169(cible: Fighter, fight: Fight, dmg: Int) {
        feature.frigost.quests.QuestCombats.mpAttempt(fight, cible, dmg)

        val value = Formulas.getAlteredJet(dmg, args2, cible, caster!!)

        // Si es un buff por eso varios turnos o infinito si -1 (y potencialmente débuffable)
        if (turn != 0) {
            cible.addBuff(effectID, value, turn, args1, args2, args3, true, spellID, caster, true)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_REM_PM, cible.id.toString() + "", cible.id.toString() + ",-" + value, this.effectID)
        } // Si es justo para el próximo turno del jugador,
        else {
            // Si el próximo turno del jugadores es el turno actual se el posición directement,
            if (fight.fighterByOrdreJeu === cible) {
                fight.setCurFighterPm(fight.getCurFighterPm() - value)
            } else { // si no se el prepara para su debut de próximo turno próximo
                cible.curRemovedPm = cible.curRemovedPm + value
            }
        }

        // Es es justo que se verifica si la objetivo a un efecto se Golpe que proc sobria del retirada PM potencialmente
        feature.gladiatrool.GladiaFightRules.pointsRemoved(fight, cible, value)
        applyEffectAfterHit(fight, cible, caster!!, value)

    }

    // Cura (PV rendu)
    private fun applyEffect_81(target: Fighter, fight: Fight, isCaC: Boolean, dmg: Int) {
        if (turn == 0) {
            val heal = Formulas.getAlteredJet(dmg, args2, target, caster!!)

            // Why ??????   heal = getMaxMinSpell(cible, heal);
            val pdvMax = target.pdvMax
            var healFinal = Formulas.calculFinalHeal(caster!!, heal, isCaC, spellID)

            if ((healFinal + target.pdv) > pdvMax)
                healFinal = pdvMax - target.pdv
            if (healFinal < 1)
                healFinal = 0

            target.addPdv(caster, healFinal)
            sendClientHeal(fight, target.id, healFinal)
            applyEffectAfterHit(fight, target, caster!!, healFinal)
        } else {
            target.addBuff(effectID, 0, turn, args1, args2, args3, true, spellID, caster, true)
        }
    }

    // Vuelo de vida (valor fijo)
    private fun applyEffect_82(target: Fighter, fight: Fight, dmg: Int) {
        if (turn == 0) {
            var finalDommage = Formulas.getAlteredJet(dmg, args2, target, caster!!)
            //finalDommage = applyOnHitBuffs(finalDommage, target, caster, fight, Constant.ELEMENT_NULL);//S'il y a des buffs spciaux
            if (finalDommage > target.pdv)
                finalDommage = target.pdv//El objetivo va a morir

            finalDommage = target.removePdvAndReport(caster, finalDommage)
            sendClientDamage(fight, target.id, finalDommage)

            applyEffectAfterHit(fight, target, caster!!, finalDommage)

            //Vuelo de vida
            var heal = Math.abs(finalDommage) / 2
            val caster = this.caster!!
            if ((caster.pdv + heal) > caster.pdvMax)
                heal = caster.pdvMax - caster.pdv

            caster.addPdv(caster, heal)
            sendClientHeal(fight, caster.id, heal)
        } else {
            target.addBuff(effectID, 0, turn, args1, args2, args3, true, spellID, caster, true)
        }
    }

    // Vuelo PA corrigé !
    private fun applyEffect_84(target: Fighter, fight: Fight, dmg: Int) {
        val value = Formulas.getAlteredJet(dmg, args2, target, caster!!)
        val `val` = Formulas.getPointsLost('a', value, caster!!, target)
        if (`val` < value)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 308, caster!!.id.toString() + "", target.id.toString() + "," + (value - `val`), this.effectID)

        if (`val` < 1)
            return

        if (turn != 0) {
            target.addBuff(effectID, `val`, turn, args1, args2, args3, true, spellID, caster, true)
            sendClientBuff(fight, EffectConstant.STATS_ADD_PA, `val`, target.id, true)
        } else {
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_REM_PA, target.id.toString() + "", target.id.toString() + ",-" + `val`, this.effectID)
            // Si el próximo turno del jugadores es el turno actual se el posición directement,
            if (fight.fighterByOrdreJeu === target) {
                if (fight.getType() == Constant.FIGHT_TYPE_GLADIATROOL)
                    fight.setCurFighterPa(fight.getCurFighterPa() - `val`)
                else fight.setCurFighterPa(fight.getCurFighterPm() - value)
            } else { // si no se el prepara para su debut de próximo turno próximo
                target.curRemovedPa = target.curRemovedPa + (if (fight.getType() == Constant.FIGHT_TYPE_GLADIATROOL) `val` else value)
            }
        }

        feature.gladiatrool.GladiaFightRules.pointsRemoved(fight, target, `val`)
        applyEffectAfterHit(fight, target, caster!!, `val`)

        val num = `val`
        if (num >= 1) {
            sendClientBuff(fight, EffectConstant.STATS_ADD_PA2, `val`, caster!!.id, false)
            //SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 120, caster.getId() + "", caster.getId() + "," + num + "," + turns, this.effectID);

            val caster = this.caster!!
            caster.addBuff(EffectConstant.STATS_ADD_PA2, num, turn, args1, args2, args3, true, spellID, caster, true)

            //Ganancia de PA durante el turno de juego
            if (caster.canPlay())
                caster.setCurPa(fight, num)
        }
    }

    // Daño %vita (Tipo Furie, Palabra Stimulant)
    private fun applyEffect_PerVitaMaxDmg(target: Fighter, fight: Fight, dmge: Int) {
        if (turn == 0) {
            var resP = 0
            var resF = 0

            // Gestión de rési según el element
            when (elem) {
                EffectConstant.ELEMENT_NEUTRE -> {
                    resP = target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_NEU)
                    resF = target.totalStats.getEffect(EffectConstant.STATS_ADD_R_NEU)
                    if (target.player != null)//Si es un jugador, se añaden las resistencias de escudo
                    {
                        resP += target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_NEU)
                        resF += target.totalStats.getEffect(EffectConstant.STATS_ADD_R_PVP_NEU)
                    }
                }
                EffectConstant.ELEMENT_TERRE -> {
                    resP = target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_TER)
                    resF = target.totalStats.getEffect(EffectConstant.STATS_ADD_R_TER)
                    if (target.player != null)//Si es un jugador, se añaden las resistencias de escudo
                    {
                        resP += target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_TER)
                        resF += target.totalStats.getEffect(EffectConstant.STATS_ADD_R_PVP_TER)
                    }
                }
                EffectConstant.ELEMENT_EAU -> {
                    resP = target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_EAU)
                    resF = target.totalStats.getEffect(EffectConstant.STATS_ADD_R_EAU)
                    if (target.player != null)//Si es un jugador, se añaden las resistencias de escudo
                    {
                        resP += target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_EAU)
                        resF += target.totalStats.getEffect(EffectConstant.STATS_ADD_R_PVP_EAU)
                    }
                }
                EffectConstant.ELEMENT_FEU -> {
                    resP = target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_FEU)
                    resF = target.totalStats.getEffect(EffectConstant.STATS_ADD_R_FEU)
                    if (target.player != null)//Si es un jugador, se añaden las resistencias de escudo
                    {
                        resP += target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_FEU)
                        resF += target.totalStats.getEffect(EffectConstant.STATS_ADD_R_PVP_FEU)
                    }
                }
                EffectConstant.ELEMENT_AIR -> {
                    resP = target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_AIR)
                    resF = target.totalStats.getEffect(EffectConstant.STATS_ADD_R_AIR)
                    if (target.player != null)//Si es un jugador, se añaden las resistencias de escudo
                    {
                        resP += target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_AIR)
                        resF += target.totalStats.getEffect(EffectConstant.STATS_ADD_R_PVP_AIR)
                    }
                }
                else -> {
                }
            }

            val dmg = Formulas.getAlteredJet(dmge, args2, target, caster!!)//%age de pdv inflig
            var `val` = caster!!.pdv / 100 * dmg//Valor de dgats
            //retirada de la rsist fijo
            `val` -= resF
            val reduc = (`val`.toFloat() / 100f).toInt() * resP//Reduc %resis
            `val` -= reduc
            var armor = 0

            // Se cálculo aquí los reduction TODO a revisar es raro
            for (SE in target.getBuffsByEffectID(EffectConstant.EFFECTID_REDUCEDAMAGE)) {
                val intell = target.totalStats.getEffect(EffectConstant.STATS_ADD_INTE)
                val carac = target.totalStats.getEffect(EffectConstant.STATS_ADD_FORC)
                val value = SE.fixvalue
                val a = value * (100 + (intell / 2) + (carac / 2)) / 100
                armor += a
            }



            if (armor > 0) {
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.EFFECTID_REDUCEDAMAGE, caster!!.id.toString() + "", target.id.toString() + "," + armor, this.effectID)
                `val` -= armor
            }
            if (`val` < 0)
                `val` = 0



            if (`val` > target.pdv)
                `val` = target.pdv//El objetivo va a morir

            `val` = target.removePdvAndReport(target, `val`)
            sendClientDamage(fight, target.id, `val`)

        } else {    // Es-lo que eso al final no es que de OnHit Y je creo que sí así que se va hacer eso plutot
            target.addBuff(effectID, args1, turn, args1, args2, args3, true, spellID, caster, true)//se aplica un buff
        }
    }

    // Daño %vita para el lanzador (Tipo Furie, Palabra Stimulant)
    private fun applyEffect_PerVitaLostDmg(target: Fighter, fight: Fight, dmge: Int) {
        if (turn == 0) {
            var resP = 0
            var resF = 0

            // Gestión de rési según el element
            when (elem) {
                EffectConstant.ELEMENT_NEUTRE -> {
                    resP = target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_NEU)
                    resF = target.totalStats.getEffect(EffectConstant.STATS_ADD_R_NEU)
                    if (target.player != null)//Si es un jugador, se añaden las resistencias de escudo
                    {
                        resP += target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_NEU)
                        resF += target.totalStats.getEffect(EffectConstant.STATS_ADD_R_PVP_NEU)
                    }
                }
                EffectConstant.ELEMENT_TERRE -> {
                    resP = target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_TER)
                    resF = target.totalStats.getEffect(EffectConstant.STATS_ADD_R_TER)
                    if (target.player != null)//Si es un jugador, se añaden las resistencias de escudo
                    {
                        resP += target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_TER)
                        resF += target.totalStats.getEffect(EffectConstant.STATS_ADD_R_PVP_TER)
                    }
                }
                EffectConstant.ELEMENT_EAU -> {
                    resP = target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_EAU)
                    resF = target.totalStats.getEffect(EffectConstant.STATS_ADD_R_EAU)
                    if (target.player != null)//Si es un jugador, se añaden las resistencias de escudo
                    {
                        resP += target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_EAU)
                        resF += target.totalStats.getEffect(EffectConstant.STATS_ADD_R_PVP_EAU)
                    }
                }
                EffectConstant.ELEMENT_FEU -> {
                    resP = target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_FEU)
                    resF = target.totalStats.getEffect(EffectConstant.STATS_ADD_R_FEU)
                    if (target.player != null)//Si es un jugador, se añaden las resistencias de escudo
                    {
                        resP += target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_FEU)
                        resF += target.totalStats.getEffect(EffectConstant.STATS_ADD_R_PVP_FEU)
                    }
                }
                EffectConstant.ELEMENT_AIR -> {
                    resP = target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_AIR)
                    resF = target.totalStats.getEffect(EffectConstant.STATS_ADD_R_AIR)
                    if (target.player != null)//Si es un jugador, se añaden las resistencias de escudo
                    {
                        resP += target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_PVP_AIR)
                        resF += target.totalStats.getEffect(EffectConstant.STATS_ADD_R_PVP_AIR)
                    }
                }
                else -> {
                }
            }

            //int dmg = Formulas.getAlteredJet(dmge,args2, target);//%age de pdv inflig
            var `val` = (caster!!.pdvMax - caster!!.pdv) / 100 * dmge//Valor de dgats
            //retirada de la rsist fijo
            `val` -= resF
            val reduc = (`val`.toFloat() / 100f).toInt() * resP//Reduc %resis
            `val` -= reduc
            var armor = 0

            // Se cálculo aquí los reduction TODO a revisar es raro
            for (SE in target.getBuffsByEffectID(EffectConstant.EFFECTID_REDUCEDAMAGE)) {
                val intell = target.totalStats.getEffect(EffectConstant.STATS_ADD_INTE)
                val carac = target.totalStats.getEffect(EffectConstant.STATS_ADD_FORC)
                val value = SE.fixvalue
                val a = value * (100 + (intell / 2) + (carac / 2)) / 100
                armor += a
            }

            if (armor > 0) {
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.EFFECTID_REDUCEDAMAGE, caster!!.id.toString() + "", target.id.toString() + "," + armor, this.effectID)
                `val` -= armor
            }
            if (`val` < 0)
                `val` = 0



            if (`val` > target.pdv)
                `val` = target.pdv//El objetivo va a morir

            `val` = target.removePdvAndReport(target, `val`)
            sendClientDamage(fight, target.id, `val`)

        } else {    // Es-lo que eso al final no es que de OnHit Y je creo que sí así que se va hacer eso plutot
            target.addBuff(effectID, args1, turn, args1, args2, args3, true, spellID, caster, true)//se aplica un buff
        }
    }


    // Don de vida
    private fun applyEffect_90(cibles: ArrayList<Fighter>, fight: Fight) {

        val value = Formulas.getRandomJet(args1, args2, caster)
        var `val` = value * (caster!!.pdv / 100)

        //Cálculo de Doms recus por el lanzador
        var finalDommage = `val`//Se hay de buffs spciaux

        if (finalDommage > caster!!.pdv)
            finalDommage = caster!!.pdv//Lanzador va morir

        finalDommage = caster!!.removePdvAndReport(caster, finalDommage)

        finalDommage = -finalDommage
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 100, caster!!.id.toString() + "", caster!!.id.toString() + "," + finalDommage, this.effectID)

        //Application del curación
        for (target in cibles) {
            if (target.isDead())
                continue
            // Si el curación es encima
            if ((`val` + target.pdv) > target.pdvMax)
                `val` = target.pdvMax - target.pdv


            target.addPdv(caster, `val`)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 100, caster!!.id.toString() + "", target.id.toString() + ",+" + `val`, 108)
            //applyEffectAfterHit(fight,target,caster,finalDommage);
        }



        // Se mata el lanzador si él tenía más bastante de vida ? (extraño porque es imposible se toma un porcentaje de la vida actual)
        val caster = this.caster!!
        if (caster.pdv <= 0)
            fight.onFighterDie(caster, caster)

    }

    // Del curación fijo que  tiene en cuenta que los bonus /malus en curación (sin el intel)
    private fun applyEffect_143(cible: Fighter, fight: Fight, dmge: Int) {
        if (turn <= 0) {
            val `val` = Formulas.getAlteredJet(dmge, args2, cible, caster!!)
            if (`val` == -1) return

            val caster = this.caster!!
            val heals = caster.totalStats.getEffect(EffectConstant.STATS_ADD_SOIN) - caster.totalStats.getEffect(EffectConstant.STATS_REM_SOIN)
            var healfinal = `val` + heals
            if (healfinal < 1)
                healfinal = 0
            if ((healfinal + cible.pdv) > cible.pdvMax)
                healfinal = cible.pdvMax - cible.pdv
            if (healfinal < 1)
                healfinal = 0

            cible.addPdv(caster, healfinal)
            sendClientHeal(fight, cible.id, healfinal)
            applyEffectAfterHit(fight, cible, caster, healfinal)

        } else {
            cible.addBuff(effectID, 0, turn, args1, args2, args3, true, spellID, caster, true)//se aplica un buff
        }
    }

    //Vuelo de vida (todo elem confondu)
    private fun applyEffect_LifeSteal(target: Fighter, fight: Fight,
                                      isCaC: Boolean, dmge: Int) {
        if (!isBuff) {
            val dmg = Formulas.getAlteredJet(dmge, args2, target, caster!!)
            var finalDommage = this.calculFinalDommage(fight, caster, target, this.elem, dmg, false, isCaC, spellID)
            finalDommage = applySpecificCasesBeforeDamage(finalDommage, target, caster!!, fight, this.elem)
            //Puede ser del Cura si Suerte de eca así que

            if (finalDommage >= 0) {
                if (finalDommage > target.pdv)
                    finalDommage = target.pdv//El objetivo va a morir

                finalDommage = target.removePdvAndReport(caster, finalDommage)
                sendClientDamage(fight, target.id, finalDommage)

                feature.modernclass.combat.HuppermagePortalRuntime.onElementalDamage(fight, caster, target, this.elem, finalDommage)
                var steal = finalDommage / 2
                if ((steal + caster!!.pdv) > caster!!.pdvMax)
                    steal = caster!!.pdvMax - caster!!.pdv

                sendClientHeal(fight, caster!!.id, steal)
                caster!!.addPdv(caster, steal)
            }

            applyEffectAfterHit(fight, target, caster!!, finalDommage)

        } else {
            // valor no determinada a el avanza a calcular a cada proc (degat x a X durante x turno)
            target.addBuff(effectID, 0, turn, args1, args2, args3, true, spellID, caster, true)//se aplica un buff
        }
    }

    //Ataque elementaire básico
    private fun applyEffect_DamageElem(target: Fighter, fight: Fight,
                                       isCaC: Boolean, dmge: Int) {
        if (turn == 0) {
            val dmg = Formulas.getAlteredJet(dmge, args2, target, caster!!)
            var finalDommage = this.calculFinalDommage(fight, this.caster, target, this.elem, dmg, false, isCaC, spellID)
            finalDommage = applySpecificCasesBeforeDamage(finalDommage, target, this.caster!!, fight, this.elem)

            if (finalDommage >= 0) {
                if (finalDommage > target.pdv)
                    finalDommage = target.pdv//El objetivo va a morir
                finalDommage = target.removePdvAndReport(caster, finalDommage)
                sendClientDamage(fight, target.id, finalDommage)

            }

            feature.modernclass.combat.HuppermagePortalRuntime.onElementalDamage(fight, caster, target, this.elem, finalDommage)
            applyEffectAfterHit(fight, target, this.caster!!, finalDommage)

        } else {
            target.addBuff(this.effectID, 0, this.turn, this.args1, this.args2, this.args3, true, this.spellID, this.caster, true)//se aplica un buff
        }
    }

    private fun applyEffect_RetAP(target: Fighter, fight: Fight, dmge: Int) {
        val value = Formulas.getAlteredJet(dmge, args2, target, caster!!)
        val remove = Formulas.getPointsLost('a', value, caster!!, target)

        if ((value - remove) > 0)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 308, caster!!.id.toString() + "", target.id.toString() + "," + (value - remove), this.effectID)

        if (remove < 0)
            return



        if (turn != 0) {
            target.addBuff(effectID, remove, turn, args1, args2, args3, true, spellID, caster, true)
            sendClientBuff(fight, EffectConstant.STATS_REM_PA, remove, target.id, true)
        } else {
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_REM_PA, target.id.toString() + "", target.id.toString() + ",-" + remove, this.effectID)
            // Si el próximo turno del jugadores es el turno actual se el posición directement,
            if (fight.fighterByOrdreJeu === target) {
                fight.setCurFighterPa(fight.getCurFighterPa() - remove)
            } else { // si no se el prepara para su debut de próximo turno próximo
                target.curRemovedPa = target.curRemovedPa + remove
            }
        }

        FrigostRuntime.INSTANCE.onApRemoved(fight, caster!!, target, remove)
        feature.gladiatrool.GladiaFightRules.pointsRemoved(fight, target, remove)
        applyEffectAfterHit(fight, target, caster!!, remove)
    }

    // Heal  TODO : Why ????   if (isCaC) return;
    private fun applyEffect_108(cible: Fighter, fight: Fight, isCaC: Boolean, dmge: Int) {
        if (turn <= 0) {
            val heal = Formulas.getAlteredJet(dmge, args2, cible, caster!!)

            // Why ??????   heal = getMaxMinSpell(cible, heal);
            val pdvMax = cible.pdvMax
            var healFinal = if (demonisHealCharacteristic >= 0)
                Formulas.calculFinalHealWithCharacteristic(caster!!, heal, isCaC, spellID, caster!!.totalStats.getEffect(demonisHealCharacteristic))
            else if (demonisBestElementHeal)
                Formulas.calculFinalHealWithCharacteristic(caster!!, heal, isCaC, spellID,
                        Math.max(Math.max(caster!!.totalStats.getEffect(118), caster!!.totalStats.getEffect(126)),
                                Math.max(caster!!.totalStats.getEffect(123), caster!!.totalStats.getEffect(119))))
            else
                Formulas.calculFinalHeal(caster!!, heal, isCaC, spellID)

            healFinal = feature.modernclass.combat.EliotropeFinalEffect.adjust(caster, cible, spellID, healFinal)
            if ((healFinal + cible.pdv) > pdvMax)
                healFinal = pdvMax - cible.pdv
            if (healFinal < 1)
                healFinal = 0
            cible.removePdv(caster, -healFinal)
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 108, caster!!.id.toString() + "", cible.id.toString() + "," + healFinal, this.effectID)
            applyEffectAfterHit(fight, cible, caster!!, healFinal)
        } else {
            cible.addBuff(effectID, 0, turn, args1, args2, args3, true, spellID, caster, true)//se aplica un buff
        }
    }

    //Daño para el lanzador (no todo el tiempo fijo) - Eso no existe en buff
    private fun applyEffect_109(fight: Fight, dmge: Int) {
        val dmg = Formulas.getAlteredJet(dmge, args2, caster, caster!!)
        var finalDommage = calculFinalDommage(fight, caster, caster, -1, dmg, false, false, spellID)
        //finalDommage = applyOnHitBuffs(finalDommage, caster, caster, fight, Constant.ELEMENT_NULL);//S'il y a des buffs spciaux

        if (finalDommage > caster!!.pdv)
            finalDommage = caster!!.pdv//Lanzador va morir
        finalDommage = caster!!.removePdvAndReport(caster, finalDommage)

        sendClientDamage(fight, caster!!.id, finalDommage)

    }

    // Vuelo de kamas eso no existe en buff
    private fun applyEffect_130(fight: Fight, target: Fighter, dmge: Int) {
        val kamas = Formulas.getAlteredJet(dmge, args2, target, caster!!)
        val caster = this.caster!!
        if (caster.player == null) return

        if (target.player != null) {
            target.player!!.addKamas(-kamas.toLong())
            if (target.player!!.kamas < 0)
                target.player!!.kamas = 0
        } else {
            if (target.mob != null) {
                return
            }

            if (target.isInvocation()) {
                return
            }
        }

        caster.player!!.addKamas(kamas.toLong())
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 130, caster.id.toString() + "", kamas.toString() + "", this.effectID)
    }

    // Veneno : X Pdv  por PA
    private fun applyEffect_131(target: Fighter) {
        target.addBuff(effectID, args1, turn, args1, args2, args3, true, spellID, caster, true)
        //target.addBuff(effectID, minvalue, turns, 1, true, spell, args, caster, true);
    }

    // Se Unbuff
    private fun applyEffect_132(target: Fighter, fight: Fight) {
        target.debuff()
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 132, caster!!.id.toString() + "", target.id.toString() + "", this.effectID)
        target.rebuff()
        //target.toRebuff =true;
    }

    // Pasada el próximo turno
    private fun applyEffect_140(target: Fighter) {
        target.addBuff(effectID, 0, 1, args1, args2, args3, false, spellID, caster, true)
        //target.addBuff(effectID, 0, 1, 1, true, spell, args, caster, true);
    }

    // Se mata todo simplement
    private fun applyEffect_141(fight: Fight, target: Fighter) {
        fight.onFighterDie(target, caster!!)
    }

    // Cambio el apariencia
    private fun applyEffect_149(fight: Fight, target: Fighter) {
        var id = -1

        try {
            id = args3
        } catch (e: Exception) {
            log.error("Error en applyEffect_149", e)
        }
        if (spellID == 686) {
            if (target.player != null
                    && target.player!!.sexe == 1
                    || target.mob != null
                    && target.mob!!.template.id == 547)
                id = 8011
        }

        if (id == -1)
            id = target.defaultGfx

        target.addBuff(effectID, id, turn, args1, args2, args3, true, spellID, caster, true)
        val defaut = target.defaultGfx
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, effectID, caster!!.id.toString() + "", target.id.toString() + "," + defaut + "," + id + "," + (if (target.canPlay()) turn + 1 else turn), this.effectID)
    }

    // BUFF NO VALOR NEEDED
    private fun applyEffect_150(fight: Fight, target: Fighter) {
        if (turn == 0)
            return

        target.addBuff(effectID, 0, turn, args1, args2, args3, true, spellID, caster, true)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, effectID, caster!!.id.toString() + "", target.id.toString() + "," + (turn - 1), this.effectID)

    }

    // BUFF MÍN VALOR NEEDED ONLY
    private fun applyEffect_BuffMinValue(target: Fighter) {
        val `val` = args1
        if (`val` == -1) return
        target.addBuff(effectID, args1, turn, args1, args2, args3, true, spellID, caster, true)
    }

    // BUFF MÁX VALOR NEEDED ONLY
    private fun applyEffect_165() {
        val value = args2
        if (value == -1) return
        caster!!.addBuff(effectID, args2, turn, args1, args2, args3, true, spellID, caster, true)
    }

    // Don PA
    private fun applyEffect_AddAP(target: Fighter?, fight: Fight, dmge: Int) {
        val `val` = applyEffect_Buff(target!!, fight, true, dmge)
        //Ganancia de PA durante el turno de juego
        if (target.canPlay() && target === caster)
            target.setCurPa(fight, `val`)
    }

    // Doble/Clone
    private fun applyEffect_180(fight: Fight) {
        val cell = this.cell!!.getId()
        if (!this.cell!!.getFighters().isEmpty())
            return

        val id = fight.nextLowerFighterGuid
        val clone = Player.ClonePerso(caster!!.player!!, -id - 10000, (caster!!.player!!.maxPdv - ((caster!!.lvl - 1) * 5 + 50)))
        clone.fight = fight

        val fighter = Fighter(fight, clone)
        fighter.fullPdv()
        fighter.team = caster!!.team
        fighter.setInvocator(caster)

        fight.getMap().getCase(cell)!!.addFighter(fighter)
        fighter.cell = fight.getMap().getCase(cell)!!

        fight.getOrderPlaying().add((fight.getOrderPlaying().indexOf(caster) + 1), fighter)
        fight.addFighterInTeam(fighter, caster!!.team)

        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 180, caster!!.id.toString() + "", fighter.getGmPacket('+', true).substring(3), this.effectID)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 999, caster!!.id.toString() + "", fight.getGTL(), this.effectID)

        Trap.doTraps(fight, fighter)
    }

    // Invocación
    private fun applyEffect_181(fight: Fight) {
        val current = this.caster
        var cell = this.cell!!.getId()
        if (cell == current!!.cell!!.getId()) {
            val cellToCheck1 = PathFinding.getCaseIdWithPo(cell, 'b', 1)
            val cellToCheck2 = PathFinding.getCaseIdWithPo(cell, 'd', 1)
            val cellToCheck3 = PathFinding.getCaseIdWithPo(cell, 'f', 1)
            val cellToCheck4 = PathFinding.getCaseIdWithPo(cell, 'h', 1)
            if (fight.getMap().getCase(cellToCheck1) != null && fight.getMap().getCase(cellToCheck1)!!.fighters.isEmpty() && fight.getMap().getCase(cellToCheck1)!!.isWalkable(false, true, -1)) {
                cell = cellToCheck1
            } else if (fight.getMap().getCase(cellToCheck2) != null && fight.getMap().getCase(cellToCheck2)!!.fighters.isEmpty() && fight.getMap().getCase(cellToCheck2)!!.isWalkable(false, true, -1)) {
                cell = cellToCheck2
            } else if (fight.getMap().getCase(cellToCheck3) != null && fight.getMap().getCase(cellToCheck3)!!.fighters.isEmpty() && fight.getMap().getCase(cellToCheck3)!!.isWalkable(false, true, -1)) {
                cell = cellToCheck3
            } else if (fight.getMap().getCase(cellToCheck4) != null && fight.getMap().getCase(cellToCheck4)!!.fighters.isEmpty() && fight.getMap().getCase(cellToCheck4)!!.isWalkable(false, true, -1)) {
                cell = cellToCheck4
            }
        }
        if (!fight.getMap().getCase(cell)!!.fighters.isEmpty())
            return

        var id = -1
        var level = -1

        try {
            val mobs = args1.toString() + ""
            val levels = args2.toString() + ""

            if (mobs.contains(":")) {
                val split = mobs.javaSplit(":").toTypedArray()
                id = Integer.parseInt(split[Formulas.getRandomValue(0, split.size - 1)])
            } else {
                id = Integer.parseInt(mobs)
            }

            if (levels.contains(":")) {
                val split = levels.javaSplit(":").toTypedArray()
                level = Integer.parseInt(split[Formulas.getRandomValue(0, split.size - 1)])
            } else {
                level = Integer.parseInt(levels)
            }
        } catch (e: Exception) {
            log.error("Error en applyEffect_181", e)
        }

        var MG: Monster.MobGrade? = null
        val monster = feature.gladiatrool.GladiaRuntime.summon(fight, this.spellID, id)
        if (monster == null) return
        try {
            MG = feature.gladiatrool.GladiaRuntime.summonGrade(fight, this.spellID, monster, level)
            if (MG == null && fight.getType() == Constant.FIGHT_TYPE_GLADIATROOL && this.spellID >= 30000 && this.spellID <= 30399)
                throw IllegalStateException("Grado exacto de invocación Gladiatrool ausente")
            if (MG == null) {
                MG = monster.getRandomGrade()
                if (MG == null) return
            }
            MG = MG.getCopy()
        } catch (e1: Exception) {
            log.error("Error en applyEffect_181", e1)
        }

        if (id == -1 || level == -1 || MG == null)
            return

        if (fight.getType() == Constant.FIGHT_TYPE_PVM && caster!!.mob != null && caster!!.team == 1) {
            if (fight.getdifficulty() > 0)
                MG.GrowMGByDiff(fight.getdifficulty())
        }
        MG.setInFightID(fight.nextLowerFighterGuid)

        var F: Fighter
        val caster = this.caster!!
        if (caster.player != null) {
            var leadercontrolinvo = false
            if (caster.player!!.slaveLeader != null) {
                if (fight.isInFight(caster.player!!.slaveLeader!!)) {
                    leadercontrolinvo = caster.player!!.slaveLeader!!.controleinvo
                }
            }
            if ((caster.player!!.controleinvo || leadercontrolinvo) && id != 285 && id != 262) {
                val mobControlable = Player.createInvoControlable(caster.fight!!.getSigIDFighter(), MG, caster)
                F = Fighter(fight, mobControlable)
                F.setControllable(true)
                F.team = caster.team
                caster.player!!.addCompagnon(F.player!!)
                mobControlable.fight = fight
            } else {
                MG.modifStatByInvocator(caster)
                F = Fighter(fight, MG)
                F.team = caster.team
            }
        } else {
            F = Fighter(fight, MG)
            F.team = caster.team
        }

        F.setInvocator(caster)
        fight.getMap().getCase(cell)!!.addFighter(F)
        F.cell = fight.getMap().getCase(cell)!!
        F.fullPdv()
        fight.getOrderPlaying().add((fight.getOrderPlaying().indexOf(caster) + 1), F)
        fight.addFighterInTeam(F, caster.team)
        val gm = F.getGmPacket('+', true).substring(3)
        val gtl = fight.getGTL()
        try {
            if (caster.mob != null) {
                Thread.sleep(1000)
                if (fight.getdifficulty() > 1 && fight.getType() == Constant.FIGHT_TYPE_PVM && caster.team == 1) {
                    F.buffMobByDiff(fight.getdifficulty() - 1)
                }
            }
        } catch (e: Exception) {
            log.error("Error en applyEffect_181", e)
        }

        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 181, caster.id.toString() + "", gm, this.effectID)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 999, caster.id.toString() + "", gtl, this.effectID)
        caster.nbrInvoc++
        FrigostRuntime.INSTANCE.onSummonCreated(fight, F, caster)
        feature.gladiatrool.GladiaFightRules.attachEnemy(fight, F)

        this.checkTraps(fight, F, 1200.toShort())

    }

    // Invocación Estático
    private fun applyEffect_185(fight: Fight) {
        var monster = -1
        var level = -1

        try {
            monster = args1
            level = args2
        } catch (e: Exception) {
            log.error("Error en applyEffect_185", e)
        }

        var mobGrade: Monster.MobGrade?

        try {
            mobGrade = feature.gladiatrool.GladiaRuntime.summonGrade(fight, this.spellID, feature.gladiatrool.GladiaRuntime.summon(fight, this.spellID, monster), level)!!.getCopy()
        } catch (e: Exception) {
            log.error("Error en applyEffect_185", e)
            return
        }

        if (monster == -1 || level == -1 || mobGrade == null)
            return

        val caster = this.caster!!
        if (caster.player != null)
            mobGrade.modifStatByInvocator(caster)

        val id = fight.nextLowerFighterGuid
        mobGrade.setInFightID(id)

        val fighter = Fighter(fight, mobGrade)
        fighter.team = caster.team
        fighter.setInvocator(this.caster)

        fight.getMap().getCase(this.cell!!.getId())!!.addFighter(fighter)
        fighter.cell = fight.getMap().getCase(this.cell!!.getId())!!
        fight.addFighterInTeam(fighter, caster.team)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 181, caster.id.toString() + "", fighter.getGmPacket('+', true).substring(3), this.effectID)
        FrigostRuntime.INSTANCE.onSummonCreated(fight, fighter, caster)
        feature.gladiatrool.GladiaFightRules.attachEnemy(fight, fighter)
    }

    // unhide de personajes y pieges / Perception
    private fun applyEffect_202(fight: Fight, target: Fighter) {
        if (target.isHide()) {
            if (target !== caster)
                target.unHide(spellID)
        }
        for (p in fight.getAllTrapsinAera(cell!!.getId(), this.areaEffect!!)) {
            val caster = this.caster!!
            p.setIsUnHide(caster)
            p.appear(caster)
        }
    }

    // Se vuelo de stats bruta AGUA
    private fun applyEffect_266(fight: Fight, target: Fighter, dmge: Int) {
        val `val` = Formulas.getAlteredJet(dmge, args2, target, caster!!)
        var vol = 0
        target.addBuff(EffectConstant.STATS_REM_CHAN, `val`, turn, args1, args2, args3, true, spellID, caster, true)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_REM_CHAN, caster!!.id.toString() + "", target.id.toString() + "," + `val` + "," + turn, this.effectID)

        vol += `val`
        if (vol == 0)
            return
        //se añade el buff
        val caster = this.caster!!
        caster.addBuff(EffectConstant.STATS_ADD_CHAN, vol, turn, args1, args2, args3, true, spellID, caster, true)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_ADD_CHAN, caster.id.toString() + "", caster.id.toString() + "," + vol + "," + turn, this.effectID)
    }

    // Se vuelo de stats bruta VIDA
    private fun applyEffect_267(fight: Fight, target: Fighter, dmge: Int) {
        val `val` = Formulas.getAlteredJet(dmge, args2, target, caster!!)
        var vol = 0
        target.addBuff(EffectConstant.STATS_REM_VITA, `val`, turn, args1, args2, args3, true, spellID, caster, true)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_REM_VITA, caster!!.id.toString() + "", target.id.toString() + "," + `val` + "," + turn, this.effectID)

        vol += `val`
        if (vol == 0)
            return
        //se añade el buff
        val caster = this.caster!!
        caster.addBuff(EffectConstant.STATS_ADD_VITA, vol, turn, args1, args2, args3, true, spellID, caster, true)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_ADD_VITA, caster.id.toString() + "", caster.id.toString() + "," + vol + "," + turn, this.effectID)
    }

    // Se vuelo de stats bruta AGI
    private fun applyEffect_268(fight: Fight, target: Fighter, dmge: Int) {
        val `val` = Formulas.getAlteredJet(dmge, args2, target, caster!!)
        var vol = 0
        target.addBuff(EffectConstant.STATS_REM_AGIL, `val`, turn, args1, args2, args3, true, spellID, caster, true)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_REM_AGIL, caster!!.id.toString() + "", target.id.toString() + "," + `val` + "," + turn, this.effectID)

        vol += `val`
        if (vol == 0)
            return
        //se añade el buff
        val caster = this.caster!!
        caster.addBuff(EffectConstant.STATS_ADD_AGIL, vol, turn, args1, args2, args3, true, spellID, caster, true)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_ADD_AGIL, caster.id.toString() + "", caster.id.toString() + "," + vol + "," + turn, this.effectID)
    }

    // Se vuelo de stats bruta INT
    private fun applyEffect_269(fight: Fight, target: Fighter, dmge: Int) {
        val `val` = Formulas.getAlteredJet(dmge, args2, target, caster!!)
        var vol = 0
        target.addBuff(EffectConstant.STATS_REM_INTE, `val`, turn, args1, args2, args3, true, spellID, caster, true)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_REM_INTE, caster!!.id.toString() + "", target.id.toString() + "," + `val` + "," + turn, this.effectID)

        vol += `val`
        if (vol == 0)
            return
        //se añade el buff
        val caster = this.caster!!
        caster.addBuff(EffectConstant.STATS_ADD_INTE, vol, turn, args1, args2, args3, true, spellID, caster, true)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_ADD_INTE, caster.id.toString() + "", caster.id.toString() + "," + vol + "," + turn, this.effectID)
    }

    // Se vuelo de stats bruta SAG
    private fun applyEffect_270(fight: Fight, target: Fighter, dmge: Int) {
        val `val` = Formulas.getAlteredJet(dmge, args2, target, caster!!)
        var vol = 0
        target.addBuff(EffectConstant.STATS_REM_SAGE, `val`, turn, args1, args2, args3, true, spellID, caster, true)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_REM_SAGE, caster!!.id.toString() + "", target.id.toString() + "," + `val` + "," + turn, this.effectID)

        vol += `val`
        if (vol == 0)
            return
        //se añade el buff
        val caster = this.caster!!
        caster.addBuff(EffectConstant.STATS_ADD_SAGE, vol, turn, args1, args2, args3, true, spellID, caster, true)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_ADD_SAGE, caster.id.toString() + "", caster.id.toString() + "," + vol + "," + turn, this.effectID)
    }

    // Se vuelo de stats bruta FOR
    private fun applyEffect_271(fight: Fight, target: Fighter, dmge: Int) {
        val `val` = Formulas.getAlteredJet(dmge, args2, target, caster!!)
        var vol = 0
        target.addBuff(EffectConstant.STATS_REM_FORC, `val`, turn, args1, args2, args3, true, spellID, caster, true)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_REM_FORC, caster!!.id.toString() + "", target.id.toString() + "," + `val` + "," + turn, this.effectID)

        vol += `val`
        if (vol == 0)
            return
        //se añade el buff
        val caster = this.caster!!
        caster.addBuff(EffectConstant.STATS_ADD_FORC, vol, turn, args1, args2, args3, true, spellID, caster, true)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.STATS_ADD_FORC, caster.id.toString() + "", caster.id.toString() + "," + vol + "," + turn, this.effectID)
    }

    //Crear un  trampa
    private fun applyEffect_400(fight: Fight) {
        val cell = this.cell ?: return
        if (!cell.isWalkable(true))
            return//Si casilla no transitable
        if (cell.getFirstFighter() != null && !cell.getFirstFighter()!!.isHide())
            return//Si la casilla es toma por un jugador

        //Si la casilla es toma por el centro de un piege
        for (p in fight.getAllTraps()) {
            if (p.cell.getId() == cell.getId())
                return
        }

        val spellID = args1
        val level = args2
        val po = this.areaEffect
        val size = World.world.getCryptManager().getIntByHashedValue(po!![1]).toByte()
        val TS = World.world.getSort(spellID)!!.getStatsByLevel(level)

        val g = Trap(fight, caster!!, cell, size, TS!!, spellID, level.toByte(), args3)
        fight.getAllTraps().add(g)
        val caster = this.caster!!
        val team = caster.team + 1
        var str = "GDZ+" + cell.getId() + ";" + size + ";" + args3
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, team, 999, caster.id.toString() + "", str, this.effectID)
        str = "GDC" + cell.getId() + ";Haaaaaaaaz3005;"
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, team, 999, caster.id.toString() + "", str, this.effectID)
    }

    // Añadido de una glifo
    private fun applyEffect_402(fight: Fight) {
        val cell = this.cell ?: return
        if (!cell.isWalkable(true))
            return//Si casilla no transitable

        val spellID = this.args1
        val level = this.args2
        val color = this.args3
        val duration = this.turn.toByte()
        val TS = World.world.getSort(spellID)!!.getStatsByLevel(level)

        val g = Glyph(fight, caster!!, cell, this.areaEffect!!, TS!!, duration, this.spellID, color)
        fight.getAllGlyphs().add(g)
        g.appear()
    }

    // Primero él mata luego el invoca si él y en a una en la zona y la reemplaza por un invoca
    private fun applyEffect_405(target: Fighter, fight: Fight) {
        fight.onFighterDie(target, caster!!)
        applyEffect_181(fight)
    }

    // Daño %vita para el lanzador pero no typé (así que no toma en cuenta las resistencias)
    private fun applyEffect_671(target: Fighter, fight: Fight, dmge: Int) {
        applyEffect_PerVitaMaxDmg(target, fight, dmge)
    }

    //Castigo (así que dégat en función del % de PV quedando)
    private fun applyEffect_672(target: Fighter, fight: Fight) {

        //Fórmula de barge ? :/ Claro que eso punie aquellos que veulent el usar x_x
        val `val` = (args1.toDouble() / 100.0)
        val caster = this.caster!!
        val pdvMax = caster.pdvMaxOutFight
        val pVie = caster.pdv.toDouble() / caster.pdvMax.toDouble()
        val rad = 2.0 * Math.PI * (pVie - 0.5)
        val cos = Math.cos(rad)
        val taux = (Math.pow((cos + 1), 2.0)) / 4.0
        val dgtMax = `val` * pdvMax
        val dgt = (taux * dgtMax).toInt()

        var finalDommage = applySpecificCasesBeforeDamage(dgt, target, caster, fight, Constant.ELEMENT_NEUTRE)//Se hay de buffs spciaux



        val resi = target.totalStats.getEffect(EffectConstant.STATS_ADD_RP_NEU)
        if (finalDommage > 0) {
            // TODO : pk no se toma los rési arregla, habría que
            if (resi > 0) {
                finalDommage = finalDommage - (finalDommage * Math.abs(resi / 100))
            } else {
                finalDommage = finalDommage + (finalDommage * Math.abs(resi / 100))
            }
        } else {
            if (resi > 0) {
                finalDommage = finalDommage + (finalDommage * Math.abs(resi / 100))
            } else {
                finalDommage = finalDommage - (finalDommage * Math.abs(resi / 100))
            }
        }

        val finaldmg = caster.totalStats.getEffect(EffectConstant.STATS_ADD_FINALDMG)
        if (finaldmg < 0) {
            finalDommage = Math.round(finalDommage - (finalDommage * (Math.abs(finaldmg).toDouble() / 100.0))).toInt()
        } else {
            finalDommage = Math.round(finalDommage + (finalDommage * (Math.abs(finaldmg).toDouble() / 100.0))).toInt()
        }


        if (finalDommage > target.pdv)
            finalDommage = target.pdv//El objetivo va a morir
        finalDommage = target.removePdvAndReport(caster, finalDommage)

        if (finalDommage >= 0) {
            sendClientDamage(fight, target.id, finalDommage)
        } else {
            this.effectID = 108
            sendClientHeal(fight, target.id, finalDommage)
        }
        applyEffectAfterHit(fight, target, caster, finalDommage)

    }

    // Se añade el buff
    private fun applyEffect_765(target: Fighter) {
        target.addBuff(effectID, -1, turn, args1, args2, args3, true, spellID, caster, true)
    }

    // Se añade un buff de efecto, que no boost
    private fun applyEffect_AddBuffFix(target: Fighter) {
        target.addBuff(effectID, -1, turn, args1, args2, args3, true, spellID, caster, true)
    }


    // Se aplica el efecto Sacrificio
    private fun applyEffect_765B(fight: Fight, target: Fighter) {
        val sacrified = target.getBuff(EffectConstant.EFFECTID_SACRIFICE)!!.caster!!
        val cell1 = sacrified.cell
        val cell2 = target.cell

        sacrified.cell!!.getFighters().clear()
        target.cell!!.getFighters().clear()
        sacrified.cell = cell2
        sacrified.cell!!.addFighter(sacrified)
        target.cell = cell1
        target.cell!!.addFighter(target)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4, target.id.toString() + "", target.id.toString() + "," + cell1!!.getId(), this.effectID)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4, sacrified.id.toString() + "", sacrified.id.toString() + "," + cell2!!.getId(), this.effectID)
    }

    // Se ramene a la vida
    private fun applyEffect_780(fight: Fight) {
        var target: Fighter? = null
        var lastinvo: Fighter? = null
        var lastplayer: Fighter? = null
        // Si la lista de muerte es vacío no se hace nada
        if (fight.getDeadList().size == 0)
            return


        for (fighter in fight.getDeadList().values) {
            if (!fighter.hasLeft() && fighter.team == caster!!.team) {
                if (fighter.player != null) {
                    if (fighter.player!!.isInvocControlable) {
                        lastinvo = fighter
                    } else {
                        lastplayer = fighter
                    }
                } else {
                    val invocator = fighter.invocator

                    if (!(invocator!!.isInvocation() || invocator.isControllable()))
                        lastinvo = fighter
                }
            }
        }

        // Se toma el último aliado si eso existe si no último invo
        if (lastplayer != null) {
            target = lastplayer
        } else {
            target = lastinvo
        }

        // Si el último muerte es null no se hace nada
        if (target == null) return

        fight.addFighterInTeam(target, target.team)
        target.setIsDead(false)
        target.fightBuff.clear()

        if (target.isInvocation() && !target.isControllable())
            fight.getOrderPlaying().add((fight.getOrderPlaying().indexOf(caster) + 1), target)

        target.setCell(cell)
        target.cell!!.addFighter(target)

        target.fullPdv()
        val percent = (100 - args1) * target.pdvMax / 100
        target.removePdv(caster, percent)

        val gm = target.getGmPacket('+', true).substring(3)
        val gtl = fight.getGTL()
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 181, target.id.toString() + "", gm, this.effectID)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 999, target.id.toString() + "", gtl, this.effectID)
        if (!target.isInvocation())
            SocketManager.GAME_SEND_STATS_PACKET(target.player!!)

        fight.removeDead(target)
        FrigostRuntime.INSTANCE.onResurrectionResolved(fight, target, caster!!)
    }

    // EMPUJA NO DO PIOJO
    private fun applyEffect_783(fight: Fight) {


        val caster = this.caster ?: return
        val ccase = caster.cell
        //Se calcula el orientación entra los 2 casillas
        val dir = PathFinding.getDirBetweenTwoCase(ccase!!.getId(), cell!!.getId(), fight.getMap(), true)
        //Se calcula el id de la casilla a lado del lanzador en la dirección obtenue
        val tcellID = PathFinding.GetCaseIDFromDirrection(ccase.getId(), dir, fight.getMap(), true)
        //se toma la casilla corespondante
        val tcase = fight.getMap().getCase(tcellID)

        if (tcase == null)
            return
        //Si no y a nadie sobria la casilla, se para
        if (tcase.getFighters().isEmpty())
            return
        //Se toma el Luchador ciblé
        val target = tcase.getFirstFighter()!!
        val fromCellId = target.cell!!.getId()
        //Se verifica que él puede ir sobria la casilla ciblé en línea derecha
        var c1 = tcellID
        var limite = 0
        if (target.mob != null)
            for (i in Constant.STATIC_INVOCATIONS)
                if (i == target.mob!!.template.id)
                    return

        while (true) {
            if (PathFinding.GetCaseIDFromDirrection(c1, dir, fight.getMap(), true) == cell!!.getId())
                break
            if (PathFinding.GetCaseIDFromDirrection(c1, dir, fight.getMap(), true) == -1)
                return
            c1 = PathFinding.GetCaseIDFromDirrection(c1, dir, fight.getMap(), true)
            limite++
            if (limite > 50)
                return
        }
        val newCell = PathFinding.checkIfCanPushEntity(fight, ccase.getId(), cell!!.getId(), dir)

        if (newCell != null)
            cell = newCell

        target.cell!!.getFighters().clear()
        target.setCell(cell)
        target.cell!!.addFighter(target)

        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 5, caster.id.toString() + "", target.id.toString() + "," + cell!!.getId(), this.effectID)
        FrigostRuntime.INSTANCE.onForcedMoveResolved(
                fight, caster, target, fromCellId, cell!!.getId(), this.effectID, spellID)
        Trap.doTraps(fight, target)
    }

    // Rollback
    private fun applyEffect_784(fight: Fight) {
        val origPos = fight.getRholBack() // las posiciones de inicio de combate

        val list = fight.getFighters(3) // se copia la lista de luchadores
        for (i in 1 until list.size)
        // se bucle si todo el mundo es a la posición
            if (!list.isEmpty())
            // de un otro
                for (F in list) {
                    if (F == null || F.isDead() || !origPos.containsKey(F.id)) {
                        continue
                    }
                    if (F.cell!!.getId() == origPos[F.id]!!.getId()) {
                        continue
                    }
                    if (origPos[F.id]!!.getFirstFighter() == null) {
                        F.cell!!.fighters.clear()
                        F.setCell(origPos[F.id])
                        F.cell!!.addFighter(F)
                        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 4, F.id.toString() + "", F.id.toString() + "," + F.cell!!.getId(), this.effectID)
                    }
                }
    }

    // TODO Nope eso es árbol de curación
    private fun applyEffect_786(fight: Fight) {


    }

    // Chatiment con el nuevo Système OnHit
    private fun applyEffect_788(target: Fighter) {
        // Se creado el buff para el cartelería en juego
        target.addBuff(effectID, args1, turn, args1, args2, args3, false, spellID, target, true)

        // Se creado un buff oculto que se lanza cuando tapé
        val chatiment = Effect(args1, 0, args3, args2, 0, 0, caster!!, spellID, true) // Se crear un todo nuevo buff para este chatiment

        // Se añade a la lista de buffOnHit de la target
        target.addBuffOnHit(effectID, args1, args2, args3, 0, turn, World.world.getEffectTrigger(5), chatiment, caster, spellID, 0)
    }

    private fun applyEffect_FrigostTriggeredSpell(target: Fighter?, fight: Fight?) {
        if (target == null || fight == null || this.args1 <= 0)
            return
        FrigostTriggeredSpellRuntime.register(
                fight, target, this.caster, this.spellID, this.gradeSpell, this.effectID,
                this.args1, this.args2, this.turn, this.chanceToLaunch)
    }

    // Aplica un estado
    private fun applyEffect_950(fight: Fight, target: Fighter) {
        val etatId = this.args3
        if (turn == 0) {
            target.setState(etatId, turn)
            //target.addBuff(this.getEffectID(), etatId, turn, args1, -1, -1, false, spellID, caster, true);
            sendStatePacket(fight, target, etatId, true)
        } else {
            target.setState(etatId, turn)
            sendStatePacket(fight, target, etatId, true)
            target.addBuff(this.effectID, etatId, turn, args1, -1, -1, false, spellID, caster, true)
        }
    }

    // Quita un estado
    private fun applyEffect_951(fight: Fight, target: Fighter) {
        if (!target.haveState(this.args3))
            return

        //se quita el tat
        val etatId = this.args3

        target.setState(etatId, 0)
        target.debuffState(etatId)
        sendStatePacket(fight, target, etatId, false)
    }

    private fun sendStatePacket(fight: Fight, target: Fighter, stateId: Int, active: Boolean) {
        if (ModernSpellRegistry.isModernSpell(this.spellID)) {
            ModernStateProtocol.send(fight, if (this.caster == null) target else this.caster,
                    target, this.spellID, stateId, active)
            return
        }
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 950, target.id.toString() + "",
                target.id.toString() + "," + stateId + "," + (if (active) 1 else 0), this.effectID)
    }


    fun applyBeginingBuff(fight: Fight, fighter: Fighter) {
        this.turn = 0
        this.isPoison = true
        // TODO : no sobria la a controller así que no
        val dmge = Formulas.getRandomJet(args1, args2, caster)
        this.applyEffectOnTarget(fight, fighter, dmge)

        //this.applyEffectToFight(fight, this.caster, fighter.getCell());
    }

    fun applySpecificCasesBeforeDamage(finalDommage0: Int, target: Fighter, caster0: Fighter, fight: Fight, elementId: Int): Int {
        var finalDommage = finalDommage0
        var caster = caster0
        finalDommage = feature.gladiatrool.GladiaFightRules.incomingDamage(fight, target, finalDommage)
        for (id in Constant.ON_HIT_BUFFS) {
            for (buff in target.getBuffsByEffectID(id)) {
                when (id) {
                    EffectConstant.EFFECTID_REVERSECHANCE -> try {
                        val coefDom = buff.args1
                        val coefHeal = buff.args2
                        val chance = buff.args3
                        val jet = Formulas.getRandomValue(0, 99)
                        if (jet < chance)//Curación
                        {
                            finalDommage = -(finalDommage * coefHeal)
                            if (-finalDommage > (target.pdvMax - target.pdv))
                                finalDommage = -(target.pdvMax - target.pdv)

                            finalDommage = target.removePdvAndReport(caster, finalDommage)
                            sendClientHeal(fight, target.id, finalDommage)
                        } else
                        //Daño
                            finalDommage = finalDommage * coefDom
                    } catch (e: Exception) {
                        log.error("Error en applySpecificCasesBeforeDamage", e)
                    }
                    EffectConstant.EFFECTID_RETURNDAMAGE -> {
                        if (feature.frigost.quests.QuestCombats.initialReflection(target, buff)) break
                        if (target.id == caster.id) break

                        if (caster.hasBuff(EffectConstant.EFFECTID_SACRIFICE))//sacrificio
                        {
                            if (caster.getBuff(EffectConstant.EFFECTID_SACRIFICE) != null && !caster.getBuff(EffectConstant.EFFECTID_SACRIFICE)!!.caster!!.isDead()) {
                                buff.applyEffect_765B(fight, caster)
                                caster = caster.getBuff(EffectConstant.EFFECTID_SACRIFICE)!!.caster!!
                            }
                        }

                        val coef = 1 + (target.totalStats.getEffect(EffectConstant.STATS_ADD_SAGE) / 100)
                        var renvoie = 0
                        try {
                            if (buff.args2 != -1) {
                                renvoie = (coef * Formulas.getRandomValue(buff.args1, buff.args2)).toInt()
                            } else {
                                renvoie = (coef * buff.args1).toInt()
                            }
                        } catch (e: Exception) {
                            return finalDommage
                        }
                        if (renvoie > finalDommage) renvoie = finalDommage
                        finalDommage -= renvoie
                        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 107, "-1", target.id.toString() + "," + renvoie, elementId)
                        if (renvoie > caster.pdv) renvoie = caster.pdv
                        if (finalDommage < 0) finalDommage = 0
                        caster.removePdv(caster, renvoie)
                        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 100, caster.id.toString() + "", caster.id.toString() + ",-" + renvoie, elementId)
                    }
                }
            }
        }
        if (finalDommage > 0) {
            // El comparte Grimace intervient después resistencias/renvois pero antes de los escudos, a fin que cada compañero consomme su limpia escudo.
            finalDommage = ZobalRuntimeCatalog.shareIncomingDamage(target, caster, finalDommage)
            val absorbed = target.consumeDemonisShield(finalDommage)
            if (absorbed > 0) {
                finalDommage -= absorbed
                SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.EFFECTID_REDUCEDAMAGE,
                        caster.id.toString() + "", target.id.toString() + "," + absorbed, EffectConstant.EFFECTID_REDUCEDAMAGE)
            }
        }
        return finalDommage
    }

    fun applyEffect_EndingTurnBuff(fight: Fight, fighter: Fighter) {
        if (feature.frigost.quests.QuestCombats.fireApPoison(fight, fighter, this)) return

        // Para el moment que el veneno PA je creo
        val paUse = this.args1
        val `val` = this.args2
        val ukw = this.args3 // aún no encontrado el utilidad pero eso cambia aparentemente

        if (`val` == -1)
            return

        val nbr = Math.floor(fight.getCurFighterUsedPa().toDouble()
                / paUse.toDouble()).toInt()
        var dgt = `val` * nbr

        var stat = 0
        when (this.spellID) {
            // Si veneno paralysant stat intel
            200, 2143 -> {
                stat = this.caster!!.totalStats.getEffect(EffectConstant.STATS_ADD_INTE)
                if (stat < 0)
                    stat = 0
            }
            // Default dégat neutro
            else -> {
                stat = this.caster!!.totalStats.getEffect(EffectConstant.STATS_ADD_FORC)
                if (stat < 0)
                    stat = 0
            }
        }

        // se aplica el boost
        val caster = this.caster!!
        var pdom = caster.totalStats.getEffect(EffectConstant.STATS_ADD_PERDOM)
        if (pdom < 0)
            pdom = 0

        dgt = Math.round(((1 + (stat / 100.0) + (pdom / 100.0))) * dgt).toInt()

        if (fighter.hasBuff(184)) {
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 105, fighter.id.toString() + "", fighter.id.toString() + "," + fighter.getBuff(184)!!.fixvalue)
            dgt -= fighter.getBuff(184)!!.fixvalue// Rduction physique
        }
        if (fighter.hasBuff(105)) {
            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 105, fighter.id.toString() + "", fighter.id.toString() + "," + fighter.getBuff(105)!!.fixvalue)
            dgt -= fighter.getBuff(105)!!.fixvalue// Inmune
        }

        if (dgt <= 0)
            return
        if (dgt > fighter.pdv)
            dgt = fighter.pdv// va morir

        fighter.removePdv(fighter, dgt)
        dgt = -dgt
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 100, caster.id.toString() + "", fighter.id.toString() + "," + dgt)

        // Si la objetivo es muerta después de el efecto
        if (fighter.pdv <= 0 && !fighter.isDead()) {
            fighter.pdv = 0
            fight.onFighterDie(fighter, fighter)
        }


    }

    private fun getRealTargetSwitchBuff(fight: Fight, target: Fighter): Fighter {
        val finalTarget = target
        var target = target
        // Si la objetivo a sacrificio se intercambia la posición con aquel que sacrifie y se el posición en target voulu
        if (target.hasBuff(EffectConstant.EFFECTID_SACRIFICE))//sacrificio
        {
            if (target.getBuff(EffectConstant.EFFECTID_SACRIFICE) != null && !target.getBuff(EffectConstant.EFFECTID_SACRIFICE)!!.caster!!.isDead()) {
                applyEffect_765B(fight, target)
                target = target.getBuff(EffectConstant.EFFECTID_SACRIFICE)!!.caster!!
            }
        }

        // Si la objetivo a Renvoi de hechizos se el posición en target voulu
        if (type == EffectConstant.EFFECT_TYPE_SPELL) {
            //si la objetivo a el buff devuelve de hechizo y que el hechizo puede ser devolver
            if (target.hasBuff(EffectConstant.EFFECTID_RETURNSPELL) && this.spellID != 0) {
                val rSBuff = target.getBuff(EffectConstant.EFFECTID_RETURNSPELL)
                if (rSBuff!!.args2 >= this.gradeSpell) {
                    // Se rajoute la notion de suerte de renvoi
                    if (rSBuff.args3 != 0 && rSBuff.args3 != 100) {
                        val jet = Formulas.getRandomValue(0, 99)
                        if (jet >= rSBuff.args3)
                            return target
                    }
                    //el lanzador se convierte así que la objetivo
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, EffectConstant.EFFECTID_RETURNSPELL, target.id.toString() + "", target.id.toString() + ",1", this.effectID)
                    target = caster!!
                }
            }
        }
        return target
    }

    private fun getRealEffectSwitchBuff(fight: Fight, target: Fighter) {

        // Si él a dérobade se cambio el efecto para dégat de poussée ?
        if (target.hasBuff(EffectConstant.EFFECTID_DEROBADE)) {
            val buff = target.getBuff(EffectConstant.EFFECTID_DEROBADE)
            val distance = PathFinding.getDistanceBetween(fight.getMap(), target.cell!!.getId(), caster!!.cell!!.getId())
            val nbCell = buff!!.args2

            if (distance > 1) {
                return
            }
            if (nbCell == 0)
                return

            this.effectID = 5
            this.chanceToLaunch = buff.args1
            this.args1 = buff.args2
        }


    }


    // Upstream 1.8.102 (Effect.java:2941).
    /** Copy only this effect descriptor; never set fields on a shared spell effect. */
    fun previewCells(fight: Fight, source: Fighter?, selected: GameCase?): ArrayList<GameCase> {
        val copy = getCopy()
        copy.caster = source
        copy.cell = selected
        return copy.getCasesImpactedInArea(fight)
    }

    // Upstream 1.8.102 (Effect.java:2947).
    fun isCriticalEffect(): Boolean = this.isCCEffect

    // Upstream 1.8.102 (Effect.java:2948).
    fun previewDuration(): Int = this.turn

    // Upstream 1.8.102 (Effect.java:2950).
    /** Read-only counterpart of the native 81/108 heal paths. */
    fun previewHeal(source: Fighter, target: Fighter?, amount: Int): Int {
        val value = if (this.effectID == 108 && this.demonisHealCharacteristic >= 0)
            Formulas.calculFinalHealWithCharacteristic(source, amount, false, this.spellID, source.getTotalStats().getEffect(this.demonisHealCharacteristic))
        else if (this.effectID == 108 && this.demonisBestElementHeal)
            Formulas.calculFinalHealWithCharacteristic(source, amount, false, this.spellID,
                Math.max(Math.max(source.getTotalStats().getEffect(118), source.getTotalStats().getEffect(126)),
                    Math.max(source.getTotalStats().getEffect(123), source.getTotalStats().getEffect(119))))
        else
            Formulas.calculFinalHeal(source, amount, false, this.spellID)
        return if (this.effectID == 108) feature.modernclass.combat.EliotropeFinalEffect.adjust(source, target, this.spellID, value) else value
    }

    private fun getCasesImpactedInArea(fight: Fight): ArrayList<GameCase> {
        val cells = PathFinding.getCellListFromAreaString(fight.getMap(), cell!!.getId(), feature.modernclass.combat.EliotropeSpellProjection.origin(caster, spellID).getId(), this.areaEffect!!)
        val finalCells = ArrayList<GameCase>()
        val TE = this.effectTarget
        for (C in cells) {
            if (C == null)
                continue
            val F = C.getFirstFighter()
            if (F == null)
                continue
            // No touches los allis : 1
            if (((TE and 1) == 1) && (F.team == caster!!.team))
                continue
            // No touche el lanzador : 2
            if ((((TE shr 1) and 1) == 1) && (F.id == caster!!.id))
                continue
            // No touche los ennemies : 4
            if ((((TE shr 2) and 1) == 1) && (F.team != caster!!.team))
                continue
            // No touche los combatants (solo invocaciones) : 8
            if ((((TE shr 3) and 1) == 1) && (!F.isInvocation()))
                continue
            // No touche las invocaciones : 16
            if ((((TE shr 4) and 1) == 1) && (F.isInvocation()))
                continue
            // No afecta que el lanzador : 32
            if ((((TE shr 5) and 1) == 1) && (F.id != caster!!.id))
                continue
            // No afecta que los aliados (no el lanzador) : 64
            if ((((TE shr 6) and 1) == 1) && (F.team != caster!!.team || F.id == caster!!.id))
                continue
            // No afecta NADIE : 1024
            if ((((TE shr 10) and 1) == 1))
                continue
            // Siaún no eu de continúa, se añade la casilla, todo el mundo : 0
            finalCells.add(C)
        }

        // Si el hechizo no afecta que el lanzador y que el lanzador no es en la zona (eso puede ser una idea para colère de Iop, Fleche punitive, Etc)
        if (((TE shr 5) and 1) == 1) {
            if (!finalCells.contains(caster!!.cell))
                finalCells.add(caster!!.cell!!)
        }

        return finalCells
    }

    private fun calculLifeSteal(caster: Fighter, damage: Int): Int {
        var heal = calculateLifeStealHealFromActualDamage(damage)
        if ((caster.pdv + heal) > caster.pdvMax)
            heal = caster.pdvMax - caster.pdv

        return heal
    }

    fun calculFinalDommage(fight: Fight, caster: Fighter?, target: Fighter?, statID: Int, jet: Int, isHeal: Boolean, isCaC: Boolean, spellid: Int): Int {
        var value = feature.frigost.quests.QuestCompanionCritical.calculate(fight, caster, target, statID, jet, isHeal, isCaC, spellid, this.isCCEffect)
        value = Formulas.applyZobalMeleeDamageModifier(fight, caster, target, value, isHeal, this.isPoison || this.isOnHitEffect)
        if (!isHeal) value = feature.modernclass.combat.HuppermagePortalRuntime.adjustFinalDamage(caster!!, target!!, value)
        return feature.modernclass.combat.EliotropeFinalEffect.adjust(caster, target, spellid, value)
    }

    private fun sendClientBuff(fight: Fight, action: Int, `val`: Int, cibleID: Int, negative: Boolean) {
        var value: Int
        if (negative) {
            value = -(Math.abs(`val`))
        } else {
            value = (Math.abs(`val`))
        }
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, action, caster!!.id.toString() + "", cibleID.toString() + "," + value + "," + turn, this.effectID)
        //SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, effetID, casterID + "", cibleID + "," + cellID);
    }

    private fun sendClientAction(fight: Fight, cibleID: Int, casterID: Int, cellID: Int, effetID: Int) {
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, effetID, casterID.toString() + "", cibleID.toString() + "," + cellID)
    }

    /**
     * Convierte Pulsar hacia el modelo Retro en pondérant los daños por los PM quedando al moment del lanzar.
     */
    private fun applyDemonisPulsarDamage(fight: Fight, target: Fighter, baseDamage: Int) {
        val startPm = Math.max(0, fight.getCurFighterPm() + fight.getCurFighterUsedPm())
        val remainingPm = Math.max(0, fight.getCurFighterPm())
        if (startPm <= 0 || remainingPm <= 0 || baseDamage <= 0) {
            return
        }
        val scaledDamage = Math.max(1, Math.round(baseDamage * (remainingPm / startPm.toDouble())).toInt())
        applyDemonisDirectElementalDamage(fight, this.caster, target, this.spellID, 99, scaledDamage, scaledDamage)
    }

    /**
     * Aplica al lanzador el ganancia de potencia de Furia para dos turnos.
     */
    private fun applyDemonisFuriaPower(fight: Fight) {
        val value = Math.max(0, this.args1)
        if (value <= 0 || this.caster == null) {
            return
        }
        val duration = Math.max(1, this.turn)
        val caster = this.caster!!
        caster.addBuff(138, value, duration, value, -1, -1, true, this.spellID, this.caster, true)
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 138, caster.id.toString() + "",
                caster.id.toString() + "," + value + "," + duration, 138)
    }

    private fun sendClientDamage(fight: Fight, targetId: Int, value: Int) {
        val damage = -(Math.abs(value))
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 100, caster!!.id.toString() + "", targetId.toString() + "," + damage,
                demonisClientElementForEffect(effectID))
    }

    private fun sendClientHeal(fight: Fight?, targetId: Int, value: Int) {
        var heal = Math.abs(value)
        if (fight != null) {
            for (target in fight.getFighters(3)) {
                if (target != null && target.id == targetId
                        && target.haveState(ModernClassEffectRegistry.STATE_ZOBAL_UNHEALABLE)) {
                    heal = 0
                    break
                }
            }
        }
        SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight!!, 7, 108, caster!!.id.toString() + "", targetId.toString() + "," + heal, -1)
    }

    fun IsCCEffet(): Boolean {
        return this.isCCEffect
    }

    fun getChance(): Int {
        return this.chanceToLaunch
    }

    fun getEffectID(): Int {
        return effectID
    }

    fun getSpell(): Int {
        return this.spellID
    }

    fun decrementDuration(): Int {
        if (duration != 0)
            duration -= 1
        return duration
    }

    private fun trierCibles(cibles: ArrayList<Fighter>, fight: Fight): ArrayList<Fighter> {
        val array = ArrayList<Fighter>()
        var max = -1
        var distance: Int

        for (f in cibles) {
            distance = PathFinding.getDistanceBetween(fight.getMap(), this.cell!!.getId(), f.cell!!.getId())
            if (distance > max)
                max = distance
        }

        for (i in max downTo 0) {
            val it = cibles.iterator()
            while (it.hasNext()) {
                val f = it.next()
                distance = PathFinding.getDistanceBetween(fight.getMap(), this.cell!!.getId(), f.cell!!.getId())
                if (distance == i) {
                    array.add(f)
                    it.remove()
                }
            }
        }
        return array
    }

    /**
     * Esta función debe ser usa <b>uniquement cuando</b> hay que esperar la fin de una animation nivel cliente.<br></br>
     * Ejemplo una <b>teleportation , attirance , invocación o bien el hace de ser jete por un panda.</b><br></br>
     * Cuando algún un es empuja él no es necessaire de llamar esta función porque el cliente toma en carga la possibilite de empujar a varios repprises.
     *
     * @parámetro pelea el instancia de la class Pelea
     * @parámetro luchador El jugador que hay que aplicar el red de pieges o bien justo los pieges
     * @parámetro time Tiempo que pongo el animation de tp/jeter/atraer nivel cliente
     *
     * @author Sarazar928Ghost
     */
    private fun checkTraps(fight: Fight, fighter: Fighter, time: Short) {
        // Él es sobria un piege que empuja ?
        val isPushing = Trap.checkPushingTraps(fight, fighter)

        // Si él no es en un red
        if (!isPushing) {
            Trap.doTraps(fight, fighter)
            return
        }

        // Él es en un red
        fight.setTraped(true)

        TimerWaiter.addNext(Runnable {
            Trap.doTraps(fight, fighter)
            fight.removeTraped()
        }, time.toLong(), TimeUnit.MILLISECONDS)
    }

    companion object {
        @JvmStatic
        fun CopyAllEffect(effects: List<Effect>): List<Effect> {
            val copy = ArrayList<Effect>()
            for (effect in effects) {
                val newEffect = effect.getCopy()
                copy.add(newEffect)
            }
            return copy
        }

        // Una función que va venir llamar todos los Efectos de un hechizo 1 por 1
        @JvmStatic
        fun applyAllEffectFromList(fight: Fight, Effets: List<Effect>, isCC: Boolean, spellCaster: Fighter, cellSelected: GameCase) {
            //Se cálculo la suerte al caso o es un hechizo con de la suerte
            val jetChance = Formulas.getRandomValue(0, 99)

            var curMin = 0
            var num = 0

            var hasLaunchChanceEffect = false

            val AllImpactedFighter = ArrayList<EffectApplication>()

            val copyOfEffects = CopyAllEffect(Effets)
            // La se hace un mapa de todas los objetivos que van ser touché por los diferentes efectos a fin de evitar el caso de un déplacement que no va aplicado los dégats a la buena objetivo.
            for (SE in copyOfEffects) {
                SE.cell = cellSelected
                SE.caster = spellCaster

                // Se objetivo que los CCs o no CCs
                var ImpactedFighterForThisEffect: ArrayList<Fighter>?
                if (SE.type != EffectConstant.EFFECT_TYPE_CAC && (isCC && !SE.IsCCEffet()) || (!isCC && SE.IsCCEffet()))
                    continue

                // Si el combate es déja terminado osef
                if (fight.getState() >= Constant.FIGHT_STATE_FINISHED)
                    return

                // Si el efecto a una suerte de produire
                if (SE.getChance() != 0 && SE.getChance() != 100)// Si no 100%
                {
                    if (feature.frigost.quests.QuestCombats.randomEffectExcluded(fight, spellCaster, jetChance, curMin, SE.getChance()) || hasLaunchChanceEffect) {
                        curMin += SE.getChance()
                        num++
                        continue
                    }
                    hasLaunchChanceEffect = true
                    curMin += SE.getChance()
                }

                if (SE.type != EffectConstant.EFFECT_TYPE_CAC) {
                    val finalCells = SE.getCasesImpactedInArea(fight)
                    ImpactedFighterForThisEffect = GameCase.getTargets(finalCells)

                    // Caso particular DO PIOJO se trie los objetivo en el orden para ser sobria que los efectos se pasada correctement
                    when (SE.spellID) {
                        73, 418, 151, 165 -> ImpactedFighterForThisEffect = SE.trierCibles(ImpactedFighterForThisEffect, fight)
                    }

                } else {
                    ImpactedFighterForThisEffect = PathFinding.getCiblesByZoneByWeapon(fight, SE.weaponType, SE.cell!!, SE.caster!!.cell!!.getId())
                }

                if (ArrayUtils.contains(EffectConstant.NONEEDTARGET_EFFECT, SE.effectID)) {
                    val EA = EffectApplication(SE)
                    AllImpactedFighter.add(EA)
                } else {
                    if (!ImpactedFighterForThisEffect.isEmpty()) {
                        val EA = EffectApplication(SE)
                        for (cible in ImpactedFighterForThisEffect) {
                            EA.addTarget(cible)
                        }
                        AllImpactedFighter.add(EA)
                    }
                }

            }

            // Se parcour el tabla précédemment creado para asegurarse de no e perder de información
            for (SA in AllImpactedFighter) {
                try {
                    val test = SA.effect
                    val dmge = Formulas.getRandomJet(test.args1, test.args2, test.caster)
                    if (!SA.targets.isEmpty()) {

                        // Aquí se verificación los challenges
                        val cibleChall = ArrayList<Fighter>()
                        cibleChall.addAll(SA.targets)
                        if (fight.getType() != Constant.FIGHT_TYPE_CHALLENGE && fight.getAllChallenges().size > 0) {
                            fight.getAllChallenges().values.stream().filter { challenge -> challenge != null }.forEach { challenge -> challenge.onFightersAttacked(cibleChall, test.caster!!, test, test.spellID, false) }
                        }

                        // Si el hechizo a un efecto que se aplica sobria todas los personnes directement (don de vida)
                        if (ArrayUtils.contains(EffectConstant.NEEDALLTARGET_EFFECT, test.effectID)) {
                            test.applyEffectOnAllTargetDirectly(fight, cibleChall)
                        } else {
                            for (target in SA.targets) {
                                test.applyEffectOnTarget(fight, target, dmge)

                                // Si la objetivo es muerta después de el efecto
                                /*if (target.getPdv() <= 0 && !target.isDead()) {
                                    target.setPdv(0);
                                    fight.onFighterDie(target, test.caster);
                                }*/
                            }
                        }
                    } else {
                        // Si el hechizo a un efecto que se aplica sobria todas los personnes pero en recaultant diferentes chose a cada vez
                        test.applyEffectWithoutTarget(fight, dmge)
                    }

                    // Si la objetivo es muerta después de el efecto
                    if (test.caster!!.pdv <= 0 && !test.caster!!.isDead()) {
                        test.caster!!.pdv = 0
                        fight.onFighterDie(test.caster!!, test.caster!!)
                    }
                } catch (e: Exception) {
                    log.error("Error en applyAllEffectFromList", e)
                }
            }
        }

        @JvmStatic
        fun calculateLifeStealHealFromActualDamage(damage: Int): Int {
            return Math.max(0, damage) / 2
        }

        /**
         * Aplica un daño élémentaire Demonis en réutilisant el cálculo natif de hechizos Retro.
         */
        @JvmStatic
        fun applyDemonisDirectElementalDamage(fight: Fight?, caster: Fighter?, target: Fighter?, spellId: Int, effectId: Int, min: Int, max: Int) {
            if (fight == null || caster == null || target == null || target.isDead() || max <= 0) {
                return
            }
            val safeMin = Math.max(0, Math.min(min, max))
            val safeMax = Math.max(safeMin, max)
            val effect = Effect(effectId, spellId, 1, safeMin, safeMax, -1, "P", 0, 0, false, "", 0, -1, -1)
            effect.caster = caster
            effect.cell = target.cell
            val damage = Formulas.getRandomJet(safeMin, safeMax, caster)
            effect.applyEffectOnTarget(fight, target, damage)
            if (target.pdv <= 0 && !target.isDead()) {
                target.pdv = 0
                fight.onFighterDie(target, caster)
            }
        }

        /**
         * Aplica una primitiva Retro ciblée desde el runtime de clases modernos.
         */
        @JvmStatic
        fun applyDemonisDirectEffect(fight: Fight?, caster: Fighter?, target: Fighter?, selectedCell: GameCase?,
                                     spellId: Int, grade: Int, effectId: Int, min: Int, max: Int, args3: Int,
                                     duration: Int, critical: Boolean) {
            if (fight == null || caster == null || target == null || target.isDead()) {
                return
            }
            val safeMin = Math.max(0, min)
            val safeMax = Math.max(safeMin, max)
            val safeDuration = if (duration < 0) -1 else Math.max(0, duration)
            val effect = Effect(effectId, spellId, Math.max(1, grade), safeMin, safeMax, args3, "Pa",
                    0, safeDuration, critical, "", 0, -1, -1)
            effect.caster = caster
            effect.cell = if (selectedCell == null) target.cell else selectedCell
            effect.demonisModernDiagonal = feature.modernclass.ModernSpellRegistry.isModernSpell(spellId)
                    || feature.modernclass.combat.SteamerTurretSpellGrade.isTechnicalId(spellId)
            val value = Formulas.getRandomJet(safeMin, safeMax, caster)
            if (effectId == 50 || effectId == 51) {
                effect.applyEffectWithoutTarget(fight, value)
                return
            }
            effect.applyEffectOnTarget(fight, target, value)
            if (target.pdv <= 0 && !target.isDead()) {
                target.pdv = 0
                fight.onFighterDie(target, caster)
            }
        }

        /** Ressac turret branch: native displacement/traps, explicitly no collision daño.  */
        @JvmStatic
        fun applyDemonisNoDamagePush(fight: Fight?, caster: Fighter?, target: Fighter?, origin: GameCase?, spellId: Int, grade: Int, distance: Int) {
            if (fight == null || caster == null || target == null || target.isDead()) return
            val effect = Effect(5, spellId, grade, distance, distance, -1, "P", 0, 0, false, "", 0, -1, -1)
            effect.caster = caster
            effect.cell = origin
            effect.demonisNoCollisionDamage = true
            effect.demonisModernDiagonal = true
            effect.applyEffectOnTarget(fight, target, distance)
        }

        /** Reveal also empty trap cells; an area must not be reduced to occupied targets.  */
        @JvmStatic
        fun applyDemonisReveal(fight: Fight?, caster: Fighter?, center: GameCase?, radius: Int, spellId: Int) {
            if (fight == null || caster == null || center == null) return
            for (target in fight.getFighters(3)) if (target !== caster && !target.isDead()
                    && target.team != caster.team && target.isHide()
                    && PathFinding.getDistanceBetween(fight.getMap(), center.id, target.cell!!.getId()) <= radius)
                target.unHide(spellId)
            for (trap in fight.getAllTrapsinAera(center.id, "C" + ('a' + radius))) {
                trap.setIsUnHide(caster)
                trap.appear(caster)
            }
        }

        @JvmStatic
        fun applyDemonisElementHeal(fight: Fight?, caster: Fighter?, target: Fighter?, spellId: Int, grade: Int, min: Int, max: Int, critical: Boolean, stat: Int) {
            if (fight == null || caster == null || target == null || target.isDead()) return
            val effect = Effect(108, spellId, grade, min, max, -1, "P", 0, 0, critical, "", 0, -1, -1)
            effect.caster = caster
            effect.cell = target.cell
            effect.demonisHealCharacteristic = stat
            effect.applyEffectOnTarget(fight, target, Formulas.getRandomJet(min, max, caster))
        }

        @JvmStatic
        fun applyDemonisBestElementHeal(fight: Fight?, caster: Fighter?, target: Fighter?, spellId: Int, grade: Int, min: Int, max: Int, critical: Boolean) {
            if (fight == null || caster == null || target == null || target.isDead()) return
            val effect = Effect(108, spellId, grade, min, max, -1, "P", 0, 0, critical, "", 0, -1, -1)
            effect.caster = caster
            effect.cell = target.cell
            effect.demonisBestElementHeal = true
            effect.applyEffectOnTarget(fight, target, Formulas.getRandomJet(min, max, caster))
        }

        /**
         * Los donnees modernos portent a menudo una duree de cartelería de 1 sobria los líneas de degats/curaciones.
         * El motor Retro interprete sin embargo toda duree positive como un efecto differe. Esta politique
         * conserva los durees de caracteristiques y fuerza uniquement los primitives de PV a ser immediates.
         */
        @JvmStatic
        fun demonisModernRuntimeDuration(effectId: Int, requestedDuration: Int): Int {
            if (isDemonisImmediateHealthEffect(effectId)) return 0
            return if (requestedDuration < 0) -1 else Math.max(0, requestedDuration)
        }

        @JvmStatic
        fun isDemonisImmediateHealthEffect(effectId: Int): Boolean {
            return effectId == 81 || effectId == 82 || effectId == 108 || effectId == 109 || effectId == 143
                    || (effectId in 85..100)
                    || (effectId in 275..279)
                    || effectId == 671 || effectId == 672
        }

        /**
         * El troisieme argumento de acciones GA 100/108 es un identificador de element cliente (-1..4),
         * no el identificador Retro de el efecto (96..100). Una valor fuera de playa acaba en "undefined"
         * en el diario de combate cuando la coloration de daños es activee.
         */
        @JvmStatic
        fun demonisClientElementForEffect(effectId: Int): Int {
            when (effectId) {
                85, 91, 96, 275 -> return 3 // Agua en el protocolo del cliente 1.43.7.
                86, 92, 97, 276 -> return 1 // Tierra.
                87, 93, 98, 277 -> return 4 // Área.
                88, 94, 99, 278 -> return 2 // Fuego en el protocolo del cliente 1.43.7.
                89, 95, 100, 279, 672 -> return 0 // Neutro.
                else -> return -1
            }
        }
    }
}

class EffectApplication(@JvmField val effect: Effect) {
    @JvmField
    val targets: MutableList<Fighter> = ArrayList()

    fun addTarget(target: Fighter) {
        this.targets.add(target)
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

