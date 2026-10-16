/*
Versión: 1.7.0
Author: Demonis contributor
Script/File: SpellGrade.java
Descripción: Ruta los hechizos modernos hacia su runtime actif, con fallback aislado para Compas del Steamer.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package fight.spells

import area.map.GameCase
import common.Formulas
import fight.Fight
import fight.Fighter
import feature.modernclass.ModernClassEffectRegistry
import feature.modernclass.combat.RoublardRuntimeCatalog
import feature.modernclass.combat.ZobalRuntimeCatalog
import feature.modernclass.combat.SteamerRuntimeCatalog
import feature.modernclass.combat.PortalModernRuntimeCatalog
import feature.modernclass.combat.EliotropeRuntimeCatalog
import feature.modernclass.combat.HuppermageRuntimeCatalog
import feature.modernclass.combat.OuginakRuntimeCatalog
import feature.modernclass.combat.ForgelanceRuntimeCatalog
import game.GameServer
import game.world.World
import kernel.Constant

import java.util.ArrayList
import java.util.Arrays
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("fight.spells.SpellGrade")

open class SpellGrade(spellid: Int, gradeid: Int, paCost: Int, poMin: Int, poMax: Int, ratioCC: Int, ratioEC: Int, isLine: Boolean, needLOS: Boolean, needEmptyC: Boolean, isPoModif: Boolean, maxByTurn: Int, maxByTarget: Int, cd: Int, lvlLearn: Int, endTurn: Boolean, forbiddenStates: ArrayList<Int>?, stateNeed: Int) {

    @get:JvmName("getSpellIDProp")
    var spellID: Int = 0
        private set

    fun getSpellID(): Int {
        return this.spellID
    }
    var level: Int = 0
        private set
    var paCost: Int = 0
        private set
    var minPO: Int = 0
        private set
    var maxPO: Int = 0
        private set
    var tauxCC: Int = 0
        private set
    var tauxEC: Int = 0
        private set
    var isLineLaunch: Boolean = false
        private set
    var hasLDV: Boolean = false
        private set
    var isEmptyCell: Boolean = false
        private set
    var isModifPO: Boolean = false
        private set
    var maxLaunchbyTurn: Int = 0
        private set
    private var maxLaunchbyByTarget: Int = 0
    var coolDown: Int = 0
        private set
    var reqLevel: Int = 0
        private set
    var isEcEndTurn: Boolean = false
        private set
    private val effectsSpell = ArrayList<Effect>()
    var statesForbidden: ArrayList<Int>? = null
        private set
    var stateRequire: Int = 0
        private set
    private var type: Int = 0

    init {
        this.spellID = spellid
        this.level = gradeid
        this.paCost = paCost
        this.minPO = poMin
        this.maxPO = poMax
        this.tauxCC = ratioCC
        this.tauxEC = ratioEC
        this.isLineLaunch = isLine
        this.hasLDV = needLOS
        this.isEmptyCell = needEmptyC
        this.isModifPO = isPoModif
        this.maxLaunchbyTurn = maxByTurn
        this.maxLaunchbyByTarget = maxByTarget
        this.coolDown = cd
        this.reqLevel = lvlLearn
        this.isEcEndTurn = endTurn
        this.statesForbidden = forbiddenStates
        this.stateRequire = stateNeed

        val modern = feature.modernclass.ModernPortalCastData.rank(spellid, gradeid)
        if (modern != null) {
            this.reqLevel = modern.unlock
            this.paCost = modern.pa; this.minPO = modern.min; this.maxPO = modern.max
            this.tauxCC = modern.cc; this.tauxEC = 0; this.isEcEndTurn = false
            this.isLineLaunch = modern.line; this.hasLDV = modern.los
            this.isEmptyCell = modern.free; this.isModifPO = modern.boost
            this.maxLaunchbyTurn = modern.uses; this.maxLaunchbyByTarget = modern.perTarget
            this.coolDown = modern.cooldown
            // Physical supports have no authority over modern class estados.
            // Their semantic criteria are verificado by the modern runtime.
            this.statesForbidden = ArrayList(); this.stateRequire = -1
        }
    }

    fun getPACost(): Int = paCost

    fun addEffectSpell(se: Effect) {
        this.effectsSpell.add(se)
    }

    val spell: Spell
        get() = World.world.getSort(spellID)!!

    val spriteID: Int
        get() = spell.spriteID

    val spriteInfos: String?
        get() = spell.spriteInfos

    fun getMaxLaunchByTarget(): Int {
        return maxLaunchbyByTarget
    }

    val effects: ArrayList<Effect>
        get() = effectsSpell

    val typeSwitchSpellEffects: Int
        get() = this.type

    fun setTypeSwitchSpellEffects() {
        var majorType = 0
        val tableau = IntArray(7)
        if (this.spell.type == -1) {

            for (effect in this.effects) {
                // El dispatcher Roublard es una sentinelle técnica y no debe ser clasificado como un efecto Retro.
                if (effect.effectID == ModernClassEffectRegistry.ROUBLARD_RUNTIME_DISPATCH) {
                    tableau[6] += 0
                    continue
                }
                // Efecto de buff
                if (Arrays.stream(Constant.SPELLEFFECT_BUFF).anyMatch { value -> value == effect.effectID }) {
                    if (effect.effectID == 950 || effect.effectID == 951) {
                        tableau[1] += 6000
                    }
                    tableau[1] += 10 + Formulas.getMiddleJet(effect)
                    continue
                } else if (Arrays.stream(Constant.SPELLEFFECT_DEBUFF).anyMatch { value -> value == effect.effectID }) {
                    if (effect.effectID == 140) {
                        tableau[0] += 1000
                    }
                    tableau[0] += 10 + Formulas.getMiddleJet(effect)
                    continue
                } else if (Arrays.stream(Constant.SPELLEFFECT_DAMMAGE).anyMatch { value -> value == effect.effectID }) {
                    if (effect.effectID == 141) {
                        tableau[0] += 10000
                    }
                    tableau[0] += 10 + Formulas.getMiddleJet(effect)
                    continue
                } else if (Arrays.stream(Constant.SPELLEFFECT_HEAL).anyMatch { value -> value == effect.effectID }) {
                    tableau[3] += 10 + Formulas.getMiddleJet(effect)
                    continue
                } else if (Arrays.stream(Constant.SPELLEFFECT_INVO).anyMatch { value -> value == effect.effectID }) {
                    tableau[2] += 15000 + Formulas.getMiddleJet(effect)
                    continue
                } else if (Arrays.stream(Constant.SPELLEFFECT_MOUVEMENT).anyMatch { value -> value == effect.effectID }) {
                    tableau[5] += 10000 + Formulas.getMiddleJet(effect)
                    continue
                } else if (Arrays.stream(Constant.SPELLEFFECT_TRAP).anyMatch { value -> value == effect.effectID }) {
                    tableau[4] += 5000 + Formulas.getMiddleJet(effect)
                    continue
                } else if (Arrays.stream(Constant.SPELLEFFECT_USELESS).anyMatch { value -> value == effect.effectID }) {
                    tableau[6] += 0
                    continue
                } else {
                    log.debug("{}", effect.effectID.toString() + " no tenido en cuenta en el cálculo por no estar tipado")
                    continue
                }
            }

            var idMaxValue = -1
            var maxValue = Integer.MIN_VALUE

            for (id in 0 until 7) {
                if (tableau[id] > maxValue) {
                    maxValue = tableau[id]
                    idMaxValue = id
                }
            }
            majorType = idMaxValue

            this.type = majorType
        } else {
            this.type = this.spell.type
        }
    }


    open fun applySpellEffectToFight(fight: Fight, perso: Fighter?,
                                cell: GameCase, isCC: Boolean, isTrap: Boolean) {
        if (usesDemonisEliotropeRuntime(this.spellID)) {
            applySpellEffectsResolved(fight, perso, cell, isCC, isTrap)
            return
        }
        feature.modernclass.combat.EliotropeSpellProjection.enter(fight, perso, this, cell, isTrap).use { scope ->
            if (scope.effective != null) applySpellEffectsResolved(fight, perso, scope.effective, isCC, isTrap)
        }
    }

    private fun applySpellEffectsResolved(fight: Fight, perso: Fighter?, cell: GameCase, isCC: Boolean, isTrap: Boolean) {
        if (feature.frigost.quests.QuestCompanionSpells.apply(fight, perso, cell, this.spellID, this.level, isCC)) return

        // Los 22 alias Roublard su interceptés antes del motor genérico a fin que la sentinelle 32006 nunca sea interprétée como una zona Retro.
        if (usesDemonisRoublardRuntime(this.spellID)) {
            if (!RoublardRuntimeCatalog.isSupportedSpell(this.spellID)) {
                return
            }
            try {
                RoublardRuntimeCatalog.apply(fight, perso, cell, this.spellID, this.level, isCC)
            } catch (exception: Exception) {
                val message = "[DEMONIS-R85] Runtime Roublard en fallo para el hechizo " + this.spellID +
                        " rang " + this.level + " : " + exception.toString()
                GameServer.a(message)
                if (perso != null && perso.player != null) {
                    perso.player!!.sendMessage("<b>Roublard :</b> error de runtime en el hechizo " + this.spellID + ". Consulta el log del juego.")
                }
            }
            return
        }

        // Los 22 alias Eliotrope su résolus por su runtime oficio antes de la matriz genérico r133.
        if (usesDemonisEliotropeRuntime(this.spellID)) {
            if (!EliotropeRuntimeCatalog.isSupportedSpell(this.spellID)) return
            try {
                EliotropeRuntimeCatalog.apply(fight, perso, cell, this.spellID, this.level, isCC)
            } catch (exception: Exception) {
                val message = "[DEMONIS-R141] Runtime Eliotrope en fallo para el hechizo " + this.spellID +
                        " rang " + this.level + " : " + exception.toString()
                GameServer.a(message)
                if (perso != null && perso.player != null) {
                    perso.player!!.sendMessage("<b>Eliotrope :</b> error de runtime en el hechizo " + this.spellID + ". Consulta el log del juego.")
                }
            }
            return
        }

        // Los 22 alias Huppermage usan sus estados y entités de runa antes del motor Portal genérico.
        if (usesDemonisHuppermageRuntime(this.spellID)) {
            if (!HuppermageRuntimeCatalog.isSupportedSpell(this.spellID)) return
            try {
                HuppermageRuntimeCatalog.apply(fight, perso, cell, this.spellID, this.level, isCC)
            } catch (exception: Exception) {
                val message = "[DEMONIS-R144] Runtime Huppermage en fallo para el hechizo " + this.spellID +
                        " rang " + this.level + " : " + exception.toString()
                GameServer.a(message)
                if (perso != null && perso.player != null) {
                    perso.player!!.sendMessage("<b>Huppermage :</b> error de runtime en el hechizo " + this.spellID + ". Consulta el log del juego.")
                }
            }
            return
        }

        // Los 22 alias Ouginak résolvent Proie, Rage, Bestialité y Roquet antes de la matriz Portal genérico.
        if (usesDemonisOuginakRuntime(this.spellID)) {
            if (!OuginakRuntimeCatalog.isSupportedSpell(this.spellID)) return
            try {
                OuginakRuntimeCatalog.apply(fight, perso, cell, this.spellID, this.level, isCC)
            } catch (exception: Exception) {
                val message = "[DEMONIS-R147] Runtime Ouginak en fallo para el hechizo " + this.spellID +
                        " rang " + this.level + " : " + exception.toString()
                GameServer.a(message)
                if (perso != null && perso.player != null) {
                    perso.player!!.sendMessage("<b>Ouginak :</b> error de runtime en el hechizo " + this.spellID + ". Consulta el log del juego.")
                }
            }
            return
        }

        // Los 22 alias Forgelance résolvent la Lanza Inmortal y los ramas armé/désarmé antes Portal.
        if (usesDemonisForgelanceRuntime(this.spellID)) {
            if (!ForgelanceRuntimeCatalog.isSupportedSpell(this.spellID)) return
            try {
                ForgelanceRuntimeCatalog.apply(fight, perso, cell, this.spellID, this.level, isCC)
            } catch (exception: Exception) {
                val message = "[DEMONIS-R148] Runtime Forgelance en fallo para el hechizo " + this.spellID +
                        " rang " + this.level + " : " + exception.toString()
                GameServer.a(message)
                if (perso != null && perso.player != null) {
                    perso.player!!.sendMessage("<b>Forgelance :</b> error de runtime en el hechizo " + this.spellID + ". Consulta el log del juego.")
                }
            }
            return
        }

        // Compas es ausente de la tabla de efectos Portal sélectionnée. Este repli explicite réutilise
        // uniquement su adaptation Retro validada, sin réactiver el antiguo catálogo Steamer completo.
        if (usesDemonisSteamerFallbackRuntime(this.spellID)) {
            try {
                SteamerRuntimeCatalog.apply(fight, perso, cell, this.spellID, this.level, isCC)
            } catch (exception: Exception) {
                val message = "[DEMONIS-1.7.0] Runtime Compás en fallo para el rango " + this.level +
                        " : " + exception.toString()
                GameServer.a(message)
                if (perso != null && perso.player != null) {
                    perso.player!!.sendMessage("<b>Steamer :</b> error de runtime en Compás. Consulta el log del juego.")
                }
            }
            return
        }

        // Los 132 alias reconstruits desde Dofus Portal usan un runtime único piloté por la matriz r133.
        if (usesDemonisPortalRuntime(this.spellID)) {
            if (!PortalModernRuntimeCatalog.isSupportedSpell(this.spellID)) {
                return
            }
            try {
                PortalModernRuntimeCatalog.apply(fight, perso, cell, this.spellID, this.level, isCC)
            } catch (exception: Exception) {
                val message = "[DEMONIS-R133] Runtime Portal en fallo para el hechizo " + this.spellID +
                        " rang " + this.level + " : " + exception.toString()
                GameServer.a(message)
                if (perso != null && perso.player != null) {
                    perso.player!!.sendMessage("<b>Clase moderna :</b> error de runtime Portal en el hechizo " + this.spellID + ". Consulta el log del juego.")
                }
            }
            return
        }

        // El motor Retro queda inchangé para todos los otros hechizos.
        val effets = ArrayList<Effect>()
        effets.addAll(effectsSpell)
        Effect.applyAllEffectFromList(fight, effets, isCC, perso!!, cell)

    }


    companion object {
        @JvmStatic
        fun usesDemonisRoublardRuntime(spellId: Int): Boolean {
            return RoublardRuntimeCatalog.isRoublardAlias(spellId)
        }

        @JvmStatic
        fun usesDemonisZobalRuntime(spellId: Int): Boolean {
            return ZobalRuntimeCatalog.isZobalAlias(spellId)
        }

        @JvmStatic
        fun usesDemonisSteamerRuntime(spellId: Int): Boolean {
            return SteamerRuntimeCatalog.isSteamerAlias(spellId)
        }

        @JvmStatic
        fun usesDemonisPortalRuntime(spellId: Int): Boolean {
            return PortalModernRuntimeCatalog.isPortalAlias(spellId)
        }

        @JvmStatic
        fun usesDemonisEliotropeRuntime(spellId: Int): Boolean {
            return EliotropeRuntimeCatalog.isEliotropeAlias(spellId)
        }

        @JvmStatic
        fun usesDemonisHuppermageRuntime(spellId: Int): Boolean {
            return HuppermageRuntimeCatalog.isHuppermageAlias(spellId)
        }

        @JvmStatic
        fun usesDemonisOuginakRuntime(spellId: Int): Boolean {
            return OuginakRuntimeCatalog.isOuginakAlias(spellId)
        }

        @JvmStatic
        fun usesDemonisForgelanceRuntime(spellId: Int): Boolean {
            return ForgelanceRuntimeCatalog.isForgelanceAlias(spellId)
        }

        @JvmStatic
        fun usesDemonisSteamerFallbackRuntime(spellId: Int): Boolean {
            return spellId == SteamerRuntimeCatalog.COMPAS
        }
    }
}
