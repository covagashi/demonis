/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: Formulas.java
Description: Formules Retro préservées ; arme virtuelle Gladiatrool dans le seul calcul CaC d'arène.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package common;

import area.map.GameMap;
import client.Player;
import fight.Fight;
import fight.Fighter;
// Upstream 1.8.102 (Formulas.java:10).
import fight.preview.CombatPreview
import feature.modernclass.ModernClassEffectRegistry;
import fight.spells.Effect;
import fight.spells.EffectConstant;
import game.world.World.Couple;
import guild.GuildMember;
import kernel.Config;
import kernel.Constant;
import `object`.GameObject;
import org.apache.commons.lang3.ArrayUtils;

import java.text.DateFormat;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Random;
import java.util.TreeMap;
import java.util.concurrent.atomic.AtomicReference;
import org.slf4j.LoggerFactory
import client.getGrade
import client.getSortStatBySortIfHas
import client.getTotalStats

private val log = LoggerFactory.getLogger("common.Formulas")

class Formulas {

    companion object {

        @JvmField
        val random = Random()

        @JvmStatic
        fun countCell(i: Int): Int {
            var i = i
            if (i > 64)
                i = 64
            return 2 * (i) * (i + 1)
        }

        @JvmStatic
        fun getRandomValue(i1: Int, i2: Int): Int {
            if (i2 < i1)
                return 0
            return (random.nextInt((i2 - i1) + 1)) + i1
        }

        @JvmStatic
        fun getMinJet(jet: String): Int {
            var num = 0
            try {
                val des = jet.javaSplit("d")[0].toInt()
                val add = jet.javaSplit("d")[1].javaSplit("+")[1].toInt()
                num = des + add
                return num
            } catch (e: NumberFormatException) {
                log.error("Error en getMinJet", e)
                return -1
            }
        }

        private val order: ShortArray = shortArrayOf(

                EffectConstant.STATS_ADD_PA.toShort(),
                EffectConstant.STATS_ADD_PM.toShort(),
                EffectConstant.STATS_ADD_PO.toShort(),
                EffectConstant.STATS_ADD_VITA.toShort(),
                EffectConstant.STATS_ADD_AGIL.toShort(),
                EffectConstant.STATS_ADD_CHAN.toShort(),
                EffectConstant.STATS_ADD_FORC.toShort(),
                EffectConstant.STATS_ADD_INTE.toShort(),
                EffectConstant.STATS_ADD_SAGE.toShort(),
                EffectConstant.STATS_ADD_CC.toShort(),
                EffectConstant.STATS_ADD_DOMA.toShort(),
                EffectConstant.STATS_ADD_PERDOM.toShort(),
                EffectConstant.STATS_MULTIPLY_DOMMAGE.toShort(),
                EffectConstant.STATS_ADD_INIT.toShort(),
        )

        /**
         * Permite ordenar los stats de un objeto template y de un objeto crea. hay que lui dar uniquement los stats normales y no los otros.
         * Los stats que no su specifie en el tablas order serán puesto a la fin por orden croissant según su stat ID
         *
         * @author Sarazar928Ghost Kevin#6537
         * Stats de el objeto
         * @return Stats hechizo by order
         */
        @JvmStatic
        fun sortStatsByOrder(strStats: String): String {

            if (strStats.isEmpty()) return strStats

            val orderStats: MutableMap<Byte, String> = TreeMap()
            val unknowStats: MutableMap<Int, String> = TreeMap()
            val spellModifiers = ArrayList<String>()

            for (stat in strStats.javaSplit(",")) {
                val id = stat.javaSplit("#")[0].toInt(16)

                // Different hechizos may share un efecto ID: never collapse class-objeto líneas.
                if (EffectConstant.IS_SPELL_BOOST_EFFECT(id)) {
                    spellModifiers.add(stat)
                    continue
                }

                var ok = false

                for (i in order.indices) {
                    if (order[i].toInt() != id) continue
                    orderStats[i.toByte()] = stat
                    ok = true
                    break
                }

                if (ok) continue

                unknowStats[id] = stat

            }


            val theReturn = StringBuilder()
            var isFirst = true

            for (number in orderStats.keys) {

                if (!isFirst)
                    theReturn.append(",")
                isFirst = false

                theReturn.append(orderStats[number])

            }

            for (stat in unknowStats.values) {

                if (!isFirst)
                    theReturn.append(",")
                isFirst = false

                theReturn.append(stat)
            }

            for (stat in spellModifiers) {
                if (theReturn.length > 0) theReturn.append(',')
                theReturn.append(stat)
            }
            return theReturn.toString()

        }


        @JvmStatic
        fun getRandomJetWithRarity(min: Int, max: Int, rarity: Int, positifStats: Boolean)//1d5+6
                : Int {
            var min = min
            var max = max
            try {
                var num = 0
                when (rarity) {
                    // es un tirada raro
                    2 -> {
                        // Stat positive a boost
                        if (positifStats) {
                            if (min < max) {
                                min = Math.floor(min + ((max - min) * 0.75)).toInt()
                                num = getRandomValue(min, max)
                            } else {
                                num = min
                            }
                        }// Stat negative a limitado
                        else {
                            if (min < max) {
                                max = Math.round(min + ((max - min) * 0.25)).toInt()
                                num = getRandomValue(min, max)
                            } else {
                                num = min
                            }
                        }
                    }

                    3 -> {
                        // no gestionado aquí porque simple tirada parfait
                    }
                    // Es un tirada legendaire
                    4 -> {
                        // Stat positive a boost
                        if (positifStats) {
                            if (min < max) {
                                min = Math.floor(min + ((max - min) * 0.75)).toInt()
                                max = Math.floor(max * 1.5).toInt()
                                num = getRandomValue(min, max)
                            } else if (min == max) {
                                min = max
                                max = Math.floor(max * 1.5).toInt()
                                num = getRandomValue(min, max)
                            } else {
                                num = min
                            }
                        }// Stat negative a limitado
                        else {
                            if (min < max) {
                                max = Math.floor(min + ((max - min) * 0.25)).toInt()
                                min = Math.round(min - ((min) * 0.50)).toInt()
                                num = getRandomValue(min, max)
                            } else if (min == max) {
                                min = max
                                min = Math.round(min - ((min) * 0.50)).toInt()
                                num = getRandomValue(min, max)
                            } else {
                                num = Math.round(min - ((min) * 0.50)).toInt()
                            }
                        }
                    }
                    // Es un tirada primal
                    5 -> {
                        if (positifStats) {
                            if (min < max) {
                                max = Math.floor(max + ((max) * 0.5)).toInt()
                                num = max
                            } else {
                                num = Math.floor(min + ((min) * 0.5)).toInt()
                            }
                        } else {
                            num = Math.round(min - ((min) * 0.50)).toInt()
                        }
                    }
                }

                return num
            } catch (e: NumberFormatException) {
                //World.world.logger.trace("New item 2: "+e);
                log.error("Error en getRandomJetWithRarity", e)
                return 0
            }
        }

        @JvmStatic
        fun getMaxJet(jet: String): Int {
            var num = 0
            try {
                val des = jet.javaSplit("d")[0].toInt()
                val faces = jet.javaSplit("d")[1].javaSplit("+")[0].toInt()
                val add = jet.javaSplit("d")[1].javaSplit("+")[1].toInt()
                for (a in 0 until des) {
                    num += faces
                }
                num += add
                return num
            } catch (e: NumberFormatException) {
                log.error("Error en getMaxJet", e)
                return -1
            }
        }

        @JvmStatic
        fun getAlteredJet(jet: Int, max: Int, target: Fighter?, caster: Fighter)//1d5+6
                : Int {
            // Si el lanzador a POISSE SE PRIO
            if (target != null && caster.hasBuff(EffectConstant.EFFECTID_MINIMUMDAMAGE))
                return jet

            // Para los valores fijos
            if (max == -1) {
                return jet
            }
            if (max <= jet)
                return jet

            // Si la objetivo a BROKLE se maximise el tirada
            if (target != null && target.hasBuff(EffectConstant.EFFECTID_MAXIMUMDAMAGE)) {
                return max
            }

            return jet
        }

        @JvmStatic
        fun getRandomJet(min: Int, max: Int, caster: Fighter?)//1d5+6
                : Int {
            // Para los valores fijos
            if (max == -1) {
                return min
            }
            if (max <= min)
                return min

            // Gestión
            if (caster != null && caster.hasBuff(EffectConstant.EFFECTID_MINIMUMDAMAGE)) {
                return min
            } else {
                try {
                    // je encuentra eso más simple
                    val random = Random()
                    return random.nextInt(max - min + 1) + min

                } catch (e: NumberFormatException) {
                    log.error("Error en getRandomJet", e)
                    return min
                }
            }
        }

        @JvmStatic
        fun getWeightByStat(effectID: Int): Double {
            var weight = 0.0
            //Mascota
            when (effectID) {
                EffectConstant.STATS_ADD_VITA -> weight = 0.2 // + 600 PP Máx
                EffectConstant.STATS_ADD_PROS -> weight = 1.2 // + 100 PP Máx
                EffectConstant.STATS_ADD_PODS -> weight = 0.02 // + 6000 pods Máx
                EffectConstant.STATS_ADD_INIT -> weight = 0.05 // + 2400 Ini Máx
                EffectConstant.STATS_ADD_INTE,
                EffectConstant.STATS_ADD_FORC,
                EffectConstant.STATS_ADD_CHAN,
                EffectConstant.STATS_ADD_AGIL -> weight = 1.0 // + 120 stats Máx
                EffectConstant.STATS_ADD_PERDOM -> weight = 1.2 // + 100 stats Máx
                EffectConstant.STATS_ADD_SOIN,
                EffectConstant.STATS_ADD_DOMA,
                EffectConstant.STATS_ADD_DOMA2,
                EffectConstant.STATS_RETDOM -> weight = 8.0 // + 15 curación/do Máx/renvoieDO
                EffectConstant.STATS_ADD_RP_AIR,
                EffectConstant.STATS_ADD_RP_EAU,
                EffectConstant.STATS_ADD_RP_FEU,
                EffectConstant.STATS_ADD_RP_NEU,
                EffectConstant.STATS_ADD_RP_TER -> weight = 4.0 // + 30 % res Máx
                EffectConstant.STATS_ADD_SAGE -> weight = 3.0 // + 80 sag Máx
                EffectConstant.STATS_ADD_FINALDMG -> weight = 10.0 // + 12% daño finaux Máx
                EffectConstant.STATS_ADD_CC -> weight = 12.0 // + 10 CC
                EffectConstant.STATS_ADD_PA -> weight = 90.0 // + 1 PA Máx
                EffectConstant.STATS_ADD_PO -> weight = 40.0 // + 1 PM Máx
                EffectConstant.STATS_ADD_PM -> weight = 70.0 // + 1 PM Máx
                Constant.STATS_PETS_PDV,
                Constant.STATS_PETS_POIDS,
                Constant.STATS_PETS_REPAS,
                Constant.STATS_PETS_DATE,
                Constant.STATS_PETS_EPO,
                Constant.STATS_PETS_SOUL -> {
                } // No de peso

                else -> {
                }
            }

            return weight
        }

        @JvmStatic
        fun getRandomJet(jet: String)//1d5+6
                : Int {
            try {
                var num = 0
                val splited = jet.javaSplit("d").size
                if (jet.javaSplit("d").size > 1) {
                    val des = jet.javaSplit("d")[0].toInt()
                    val faces = jet.javaSplit("d")[1].javaSplit("+")[0].toInt()
                    val add = jet.javaSplit("d")[1].javaSplit("+")[1].toInt()
                    if (faces == 0 && add == 0) {
                        num = getRandomValue(0, des)
                    } else {
                        for (a in 0 until des) {
                            num += getRandomValue(1, faces)
                        }
                    }
                    num += add
                    return num
                }
                return jet.toInt()
            } catch (e: NumberFormatException) {
                log.info("Sin valor apropiado para la tirada + $jet :${e.message}")
                return -1
            }
        }

        // Método to verificación if adding two integers would overflow
        @JvmStatic
        fun willIntAdditionOverflow(a: Int, b: Int): Boolean {
            // Verificación if both are positive and resultado is negative
            if (a > 0 && b > 0 && (a > Int.MAX_VALUE - b)) {
                return true
            }
            // Verificación if both are negative and resultado is positive
            if (a < 0 && b < 0 && (a < Int.MIN_VALUE - b)) {
                return true
            }
            return false
        }

        // Método to verificación if adding two integers would overflow
        @JvmStatic
        fun willLongAdditionOverflow(a: Long, b: Long): Boolean {
            // Verificación if both are positive and resultado is negative
            if (a > 0 && b > 0 && (a > Long.MAX_VALUE - b)) {
                return true
            }
            // Verificación if both are negative and resultado is positive
            if (a < 0 && b < 0 && (a < Long.MIN_VALUE - b)) {
                return true
            }
            return false
        }



        @JvmStatic
        fun getMiddleJet(ss: Effect)//Corrigé para 0d0+XXXX
                : Int {
            val jet = ss.jet
            var num = 0

            if (jet == null || jet.isEmpty()) {
                if (ss.args1 == ss.args2)
                    num = ss.args1
                else if (ss.args1 > ss.args2)
                    num = ss.args1
                else if (ss.args1 < ss.args2) {
                    num = Math.round((ss.args1 + ss.args2 / 2).toFloat())
                } else {
                    num = ss.args1
                }
                return num
            } else if (jet == "0d0*") {
                val test = jet.javaSplit("+")
                num = test[1].toInt()
                return num
            } else {
                try {
                    val des = jet.javaSplit("d")[0].toInt()
                    val faces = jet.javaSplit("d")[1].javaSplit("+")[0].toInt()
                    val add = jet.javaSplit("d")[1].javaSplit("+")[1].toInt()

                    if (des > 0) {
                        num += ((1 + faces) / 2) * des//se calcula media
                        num += add
                    } else { // AÑADIDO : Si valor fijo
                        num = add
                    }
                    return num
                } catch (e: NumberFormatException) {
                    log.error("Error en getMiddleJet", e)
                    return num
                }
            }
        }

        @JvmStatic
        fun getTacleChance(fight: Fighter, fighter: Fighter): Int {
            if (fighter.haveState(95)) return 100
            var agiTacleur = fight.getTotalStats().getEffect(EffectConstant.STATS_ADD_AGIL)
            var agiEnemi = fighter.getTotalStats().getEffect(EffectConstant.STATS_ADD_AGIL)
            // La fórmula Retro queda inchangée cuando los modificadores temporaires Zobal valen zéro.
            val fleeModifier = fight.getZobalModifier(ModernClassEffectRegistry.ZOBAL_FLEE) +
                    fight.getTotalStats().getEffect(EffectConstant.STATS_ADD_FLEE)
            val tackleModifier = fighter.getZobalModifier(ModernClassEffectRegistry.ZOBAL_TACKLE) +
                    fighter.getTotalStats().getEffect(EffectConstant.STATS_ADD_TACKLE)
            agiTacleur = Math.max(0, agiTacleur + fleeModifier)
            agiEnemi = Math.max(0, agiEnemi + tackleModifier)
            if (fighter.isInvocation()) {
                if (fighter.getMob() != null && fighter.getMob()!!.template != null) {
                    if (ArrayUtils.contains(Constant.STATIC_INVOCATIONS, fighter.getMob()!!.template.getId())) {
                        return 100
                    }
                }
            }

            return calculateTackleEscapeChance(agiTacleur, agiEnemi, 0, 0)
        }

        /**
         * Calcula el taux de esquiva al tacle con los composantes temporaires Zobal.
         * De modificadores nulos reproduisent exactement el ecuación Retro de origen.
         */
        @JvmStatic
        fun calculateTackleEscapeChance(moverAgility: Int, tacklerAgility: Int, fleeModifier: Int, tackleModifier: Int): Int {
            val agiMover = Math.max(0, moverAgility + fleeModifier)
            val agiTackler = Math.max(0, tacklerAgility + tackleModifier)
            var div = agiMover + agiTackler + 50
            if (div == 0) div = 1
            return 300 * (agiMover + 25) / div - 100
        }


        @JvmStatic
        fun calculFinalHeal(healer: Fighter, rank: Int, isCac: Boolean, spellId: Int): Int {
            val intel = healer.getTotalStats().getEffect(EffectConstant.STATS_ADD_INTE)
            return calculFinalHealWithCharacteristic(healer, rank, isCac, spellId, intel)
        }

        /** Modern best-element heal; native healing continues to use Intelligence. */
        @JvmStatic
        fun calculFinalHealWithCharacteristic(healer: Fighter, rank: Int, isCac: Boolean, spellId: Int, intel: Int): Int {
            var intel = intel
            var heals = healer.getTotalStats().getEffect(EffectConstant.STATS_ADD_SOIN) - healer.getTotalStats().getEffect(EffectConstant.STATS_REM_SOIN)
            if (intel < 0)
                intel = 0
            var adic = 100f // TODO : pequeño bonus 100 normalmente (eso boost un poco las cura)
            if (isCac)
                adic = 100f

            // Se el pone aquí !
            if (!isCac) {
                if (healer.hasBuff(EffectConstant.STATS_SPELL_ADD_HEAL)) {
                    if (spellId == healer.getBuff(EffectConstant.STATS_SPELL_ADD_HEAL)!!.fixvalue) {
                        val value = healer.getBuff(EffectConstant.STATS_SPELL_ADD_HEAL)!!.args2
                        heals += value
                    }
                }
            }

            return (rank * ((100.00 + intel) / adic) + heals).toInt()
        }

        @JvmStatic
        fun calculXpWinCraft(lvl: Int, numCase: Int): Int {
            if (lvl == 100)
                return 0
            when (numCase) {
                1 -> {
                    if (lvl < 40)
                        return 1
                    return 0
                }

                2 -> {
                    if (lvl < 60)
                        return 10
                    return 0
                }

                3 -> {
                    if (lvl > 9 && lvl < 80)
                        return 25
                    return 0
                }

                4 -> {
                    if (lvl > 19)
                        return 50
                    return 0
                }

                5 -> {
                    if (lvl > 39)
                        return 100
                    return 0
                }

                6 -> {
                    if (lvl > 59)
                        return 250
                    return 0
                }

                7 -> {
                    if (lvl > 79)
                        return 500
                    return 0
                }

                8 -> {
                    if (lvl > 99)
                        return 1000
                    return 0
                }
            }
            return 0
        }

        @JvmStatic
        fun calculXpWinFm(lvl: Int, poid: Float): Int {
            if (lvl <= 1) {
                if (poid <= 10)
                    return 10
                else if (poid <= 50)
                    return 25
                else
                    return 50
            }
            if (lvl <= 25) {
                if (poid <= 10)
                    return 10
                else
                    return 50
            } else if (lvl <= 50) {
                if (poid <= 1)
                    return 10
                if (poid <= 10)
                    return 25
                if (poid <= 50)
                    return 50
                else
                    return 100
            } else if (lvl <= 75) {
                if (poid <= 3)
                    return 25
                if (poid <= 10)
                    return 50
                if (poid <= 50)
                    return 100
                else
                    return 250
            } else if (lvl <= 100) {
                if (poid <= 3)
                    return 50
                if (poid <= 10)
                    return 100
                if (poid <= 50)
                    return 250
                else
                    return 500
            } else if (lvl <= 125) {
                if (poid <= 3)
                    return 100
                if (poid <= 10)
                    return 250
                if (poid <= 50)
                    return 500
                else
                    return 1000
            } else if (lvl <= 150) {
                if (poid <= 10)
                    return 250
                else
                    return 1000
            } else if (lvl <= 175) {
                if (poid <= 1)
                    return 250
                if (poid <= 10)
                    return 500
                else
                    return 1000
            } else {
                if (poid <= 1)
                    return 500
                else
                    return 1000
            }
        }

        @JvmStatic
        fun calculXpLooseCraft(lvl: Int, numCase: Int): Int {
            if (lvl == 100)
                return 0
            when (numCase) {
                1 -> {
                    if (lvl < 40)
                        return 1
                    return 0
                }

                2 -> {
                    if (lvl < 60)
                        return 5
                    return 0
                }

                3 -> {
                    if (lvl > 9 && lvl < 80)
                        return 12
                    return 0
                }

                4 -> {
                    if (lvl > 19)
                        return 25
                    return 0
                }

                5 -> {
                    if (lvl > 39)
                        return 50
                    return 0
                }

                6 -> {
                    if (lvl > 59)
                        return 125
                    return 0
                }

                7 -> {
                    if (lvl > 79)
                        return 250
                    return 0
                }

                8 -> {
                    if (lvl > 99)
                        return 500
                    return 0
                }
            }
            return 0
        }

        @JvmStatic
        fun calculHonorWin(winner: ArrayList<Fighter>,
                           looser: ArrayList<Fighter>, F: Fighter): Int {
            var totalGradeWin = 0f
            var totalLevelWin = 0f
            var totalGradeLoose = 0f
            var totalLevelLoose = 0f
            var Prisme = false
            var fighters = 0
            for (f in winner) {
                if (f.getPlayer() == null && f.getPrism() == null)
                    continue
                if (f.getPlayer() != null) {
                    totalLevelWin += f.getLvl()
                    totalGradeWin += f.getPlayer()!!.getGrade()
                } else {
                    Prisme = true
                    totalLevelWin += (f.getPrism()!!.level * 15 + 80)
                    totalGradeWin += f.getPrism()!!.level
                }
            }
            for (f in looser) {
                if (f.getPlayer() == null && f.getPrism() == null)
                    continue
                if (f.getPlayer() != null) {
                    totalLevelLoose += f.getLvl()
                    totalGradeLoose += f.getPlayer()!!.getGrade()
                    fighters++
                } else {
                    Prisme = true
                    totalLevelLoose += (f.getPrism()!!.level * 15 + 80)
                    totalGradeLoose += f.getPrism()!!.level
                }
            }
            if (!Prisme)
                if (totalLevelWin - totalLevelLoose > 15 * fighters)
                    return 0
            var base = (100 * ((totalGradeLoose * totalLevelLoose) / (totalGradeWin * totalLevelWin))).toInt() /
                    winner.size
            if (Prisme && base <= 0)
                return 100
            if (looser.contains(F))
                base = -base
            return base * Config.INSTANCE.RATE_HONOR
        }

        @JvmStatic
        fun removeLastChar(s: String?): String? {
            return if ((s == null || s.length == 0))
                null
            else
                (s.substring(0, s.length - 1))
        }

        @JvmStatic
        fun stringToInt(str: String, hexa: Boolean): Int {
            // Verificación if the string is vacío
            if (str.isEmpty()) {
                return 0
            }

            // Convert the string to int
            try {
                if (hexa) {
                    return str.toInt(16)
                } else {
                    return str.toInt()
                }
            } catch (e: NumberFormatException) {
                // Handle the casilla where the string is not a valid integer
                log.error("Error en stringToInt", e)
                //System.err.println("Invalid input: " + str);
                return 0 // or throw un excepción if appropriate
            }
        }

        @JvmStatic
        fun calculFinalDommagee(fight: Fight, caster: Fighter,
                                target: Fighter, statID: Int, jet: Int, isHeal: Boolean, isCaC: Boolean,
                                spellid: Int): Int {
            // Upstream 1.8.102 (Formulas.java:766).
            return calculateDamage(fight, caster, target, statID, jet, isHeal, isCaC, spellid, true)
        }

        // Upstream 1.8.102 (Formulas.java:770).
        /** Same arithmetic as execution. Caller must reject conditional/reaction contexts first. */
        @JvmStatic
        fun previewDamage(fight: Fight, caster: Fighter, target: Fighter, element: Int, jet: Int, spellid: Int): Int {
            require(CombatPreview.safeTarget(caster, target, spellid)) { "Conditional damage context" }
            return calculateDamage(fight, caster, target, element, jet, false, false, spellid, false)
        }

        // Upstream 1.8.102 (Formulas.java:776).
        private fun calculateDamage(fight: Fight, caster: Fighter, target: Fighter, statID: Int, jet: Int,
                                    isHeal: Boolean, isCaC: Boolean, spellid: Int, commit: Boolean): Int {
            var jet = jet
            // Upstream 1.8.102 (Formulas.java:778).
            if (commit && feature.frigost.quests.QuestAllies.preventDamage(fight, caster, target, statID, jet, isHeal)) return 0

            // if (target.hasBuff(788) && target.getBuff(788).getValue() == 101)

            if (!isCaC) {
                //Si el hechizo es boosté por un buff específico
                for (SE in caster.getBuffsByEffectID(EffectConstant.STATS_SPELL_ADD_BASE_DAMAGE)) {
                    if (SE.args1 == spellid) {
                        var add = -1
                        try {
                            add = SE.args3
                        } catch (e: Exception) {
                            log.error("Error en calculFinalDommagee", e)
                        }
                        if (add <= 0)
                            continue
                        jet += add
                    }
                }
            }

            var i = 0f//Bonus maitrise
            val j = 100f //Bonus de Clase
            var a = 1f//Cálculo
            var num = 0f
            var statC = 0f
            var domC = 0f
            var perdomC = 0f
            var resfT = 0f
            var respT = 0f
            var mulT = 1f
            var multiplier = 0
            if (!isHeal) {
                domC = caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_DOMA).toFloat()
                domC += caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_DOMA2)
                domC += feature.frigost.quests.QuestEquipment.damage(caster, statID, isHeal)
                domC += feature.frigost.quests.QuestCompanionCritical.damage(caster, target)

                perdomC = caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_PERDOM).toFloat()
                multiplier = caster.getTotalStats().getEffect(EffectConstant.STATS_MULTIPLY_DOMMAGE)
                if (caster.hasBuff(EffectConstant.STATS_MULTIPLY_DOMMAGE))
                    mulT = caster.getBuffValue(EffectConstant.STATS_MULTIPLY_DOMMAGE).toFloat()
            } else {
                domC = caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_SOIN).toFloat()
            }

            when (statID) {
                Constant.ELEMENT_NULL -> {//Fijo
                    statC = 0f
                    resfT = 0f
                    respT = 0f
                    respT = 0f
                    mulT = 1f
                }

                Constant.ELEMENT_NEUTRE -> {//neutro
                    statC = caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_FORC).toFloat()
                    resfT = target.getTotalStats().getEffect(EffectConstant.STATS_ADD_R_NEU).toFloat()
                    respT = target.getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_NEU).toFloat()
                    if (caster.getPlayer() != null)//Si es un jugador
                    {
                        respT += target.getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_PVP_NEU)
                        resfT += target.getTotalStats().getEffect(EffectConstant.STATS_ADD_R_PVP_NEU)
                    }
                    //se añade los dom Physique
                    domC += caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_PDOM)
                    //Añadido de la resist Physique
                    resfT = target.getTotalStats().getEffect(EffectConstant.STATS_ADD_PRED).toFloat()
                }

                Constant.ELEMENT_TERRE -> {//fuerza
                    statC = caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_FORC).toFloat()
                    resfT = target.getTotalStats().getEffect(EffectConstant.STATS_ADD_R_TER).toFloat()
                    respT = target.getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_TER).toFloat()
                    if (caster.getPlayer() != null)//Si es un jugador
                    {
                        respT += target.getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_PVP_TER)
                        resfT += target.getTotalStats().getEffect(EffectConstant.STATS_ADD_R_PVP_TER)
                    }
                    //se añadido los dom Physique
                    domC += caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_PDOM)
                    //Añadido de la resist Physique
                    resfT += target.getTotalStats().getEffect(EffectConstant.STATS_ADD_PRED)
                }

                Constant.ELEMENT_EAU -> {//suerte
                    statC = caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_CHAN).toFloat()
                    resfT = target.getTotalStats().getEffect(EffectConstant.STATS_ADD_R_EAU).toFloat()
                    respT = target.getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_EAU).toFloat()
                    if (caster.getPlayer() != null)//Si es un jugador
                    {
                        respT += target.getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_PVP_EAU)
                        resfT += target.getTotalStats().getEffect(EffectConstant.STATS_ADD_R_PVP_EAU)
                    }
                    //Añadido de la resist Mágico
                    resfT += target.getTotalStats().getEffect(EffectConstant.STATS_ADD_MRED)
                }

                Constant.ELEMENT_FEU -> {//intell
                    statC = caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_INTE).toFloat()
                    resfT = target.getTotalStats().getEffect(EffectConstant.STATS_ADD_R_FEU).toFloat()
                    respT = target.getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_FEU).toFloat()
                    if (caster.getPlayer() != null)//Si es un jugador
                    {
                        respT += target.getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_PVP_FEU)
                        resfT += target.getTotalStats().getEffect(EffectConstant.STATS_ADD_R_PVP_FEU)
                    }
                    //Añadido de la resist Mágico
                    resfT += target.getTotalStats().getEffect(EffectConstant.STATS_ADD_MRED)
                }

                Constant.ELEMENT_AIR -> {//agilidad
                    statC = caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_AGIL).toFloat()
                    resfT = target.getTotalStats().getEffect(EffectConstant.STATS_ADD_R_AIR).toFloat()
                    respT = target.getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_AIR).toFloat()
                    if (caster.getPlayer() != null)//Si es un jugador
                    {
                        respT += target.getTotalStats().getEffect(EffectConstant.STATS_ADD_RP_PVP_AIR)
                        resfT += target.getTotalStats().getEffect(EffectConstant.STATS_ADD_R_PVP_AIR)
                    }
                    //Añadido de la resist Mágico
                    resfT += target.getTotalStats().getEffect(EffectConstant.STATS_ADD_MRED)

                }
            }


            //Se abrazadera la resistance a 50% Si es un jugador
            if (target.getMob() == null && respT > 50)
                respT = 50f

            if (statC < 0)
                statC = 0f
            if (caster.getPlayer() != null && isCaC) {
                val ArmeType = feature.gladiatrool.GladiaRuntime.weapon(caster.getPlayer()!!)!!.getTemplate().getType()

                if ((caster.getSpellValueBool(392)) && ArmeType == 2)//ARCO
                {
                    i = caster.getMaitriseDmg(392).toFloat()
                }
                if ((caster.getSpellValueBool(390)) && ArmeType == 4)//BATON
                {
                    i = caster.getMaitriseDmg(390).toFloat()
                }
                if ((caster.getSpellValueBool(391)) && ArmeType == 6)//EPEE
                {
                    i = caster.getMaitriseDmg(391).toFloat()
                }
                if ((caster.getSpellValueBool(393)) && ArmeType == 7)//MARTILLOS
                {
                    i = caster.getMaitriseDmg(393).toFloat()
                }
                if ((caster.getSpellValueBool(394)) && ArmeType == 3)//VARITA
                {
                    i = caster.getMaitriseDmg(394).toFloat()
                }
                if ((caster.getSpellValueBool(395)) && ArmeType == 5)//DAGAS
                {
                    i = caster.getMaitriseDmg(395).toFloat()
                }
                if ((caster.getSpellValueBool(396)) && ArmeType == 8)//PALA
                {
                    i = caster.getMaitriseDmg(396).toFloat()
                }
                if ((caster.getSpellValueBool(397)) && ArmeType == 19)//HACHA
                {
                    i = caster.getMaitriseDmg(397).toFloat()
                }
                a = (((100 + i) / 100) * (j / 100))
            }


            num = a * mulT * (jet * ((100 + statC + perdomC + (multiplier * 100)) / 100)) +
                    domC//dégats brutos

            num = feature.modernclass.combat.ModernAreaDamage.adjust(caster, target, spellid, isHeal, isCaC, num.toDouble()).toFloat()
            if (!isHeal) num = feature.modernclass.combat.RoublardBombManager.adjustSpellDamage(caster, isCaC, num.toDouble()).toFloat()
            if (num < 0) {
                num = 0f
            }

            //Venenos
            // Upstream 1.8.102 (Formulas.java:950).
            if (commit && spellid != -1) {
                when (spellid) {

                    66 -> {
                        statC = caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_AGIL).toFloat()
                        num = (jet * ((100 + statC + perdomC + (multiplier * 100)) / 100)) + domC
                        if (target.hasBuff(105) && spellid != 71) {
                            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 105, caster.getId().toString() + "", target.getId().toString() + "," + target.getBuff(105)!!.fixvalue, 105)
                            val value = num.toInt() - target.getBuff(105)!!.fixvalue
                            return if (value > 0) value else 0
                        }
                        if (target.hasBuff(184) && spellid != 71) {
                            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 105, caster.getId().toString() + "", target.getId().toString() + "," + target.getBuff(184)!!.fixvalue, 105)
                            val value = num.toInt() - target.getBuff(184)!!.fixvalue
                            return if (value > 0) value else 0
                        }
                        //return (int) num;
                    }

                    71, 196, 219 -> {
                        statC = caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_FORC).toFloat()
                        num = (jet * ((100 + statC + perdomC + (multiplier * 100)) / 100)) + domC
                        if (target.hasBuff(105) && spellid != 71) {
                            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 105, caster.getId().toString() + "", target.getId().toString() + "," + target.getBuff(105)!!.fixvalue, 105)
                            val value = num.toInt() - target.getBuff(105)!!.fixvalue
                            return if (value > 0) value else 0
                        }
                        if (target.hasBuff(184) && spellid != 71) {
                            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 105, caster.getId().toString() + "", target.getId().toString() + "," + target.getBuff(184)!!.fixvalue, 105)
                            val value = num.toInt() - target.getBuff(184)!!.fixvalue
                            return if (value > 0) value else 0
                        }
                        //return (int) num;
                    }

                    181, 200 -> {
                        statC = caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_INTE).toFloat()
                        num = (jet * ((100 + statC + perdomC + (multiplier * 100)) / 100)) + domC
                        if (target.hasBuff(105) && spellid != 71) {
                            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 105, caster.getId().toString() + "", target.getId().toString() + "," + target.getBuff(105)!!.fixvalue, 105)
                            val value = num.toInt() - target.getBuff(105)!!.fixvalue
                            return if (value > 0) value else 0
                        }
                        if (target.hasBuff(184) && spellid != 71) {
                            SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 105, caster.getId().toString() + "", target.getId().toString() + "," + target.getBuff(184)!!.fixvalue, 105)
                            val value = num.toInt() - target.getBuff(184)!!.fixvalue
                            return if (value > 0) value else 0
                        }
                        //return (int) num;
                    }
                }
            }

            //Devuelve
            // Upstream 1.8.102 (Formulas.java:1005).
            if (commit && caster.getId() != target.getId()) {
                var renvoie = feature.frigost.quests.QuestCombats.reflection(target, target.getTotalStatsLessBuff().getEffect(EffectConstant.STATS_RETDOM))
                if (renvoie > 0 && !isHeal) {
                    if (renvoie > num)
                        renvoie = num.toInt()
                    num -= renvoie
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 107, "-1", target.getId().toString() +
                            "," + renvoie, 107)
                    if (renvoie > caster.getPdv())
                        renvoie = caster.getPdv()
                    if (num < 1)
                        num = 0f

                    if (caster.getPdv() <= renvoie) {
                        caster.removePdv(caster, renvoie)
                        //fight.onFighterDie(caster, caster);
                    } else
                        caster.removePdv(caster, renvoie)

                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 100, caster.getId().toString() +
                            "", caster.getId().toString() + ",-" + renvoie, 107)
                }
            }


            //Armaduras feca
            val reduc = ((num / 100.toFloat()) * respT).toInt()//Reduc %resis
            if (!isHeal)
                num -= reduc
            val armor = getArmorResist(target, statID)
            if (!isHeal)
                num -= armor
            // Upstream 1.8.102 (Formulas.java:1037).
            if (commit && !isHeal)
                if (armor > 0)
                    SocketManager.GAME_SEND_GA_PACKET_TO_FIGHT(fight, 7, 105, caster.getId().toString() +
                            "", target.getId().toString() + "," + armor)

            if (!isHeal)
                num -= resfT//resis fijo


            //dégats finaux
            if (num < 1)
                num = 0f

            // Stat dégats finaux
            if (!isHeal && num > 0) {
                var finaldmg = caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_FINALDMG)
                if (finaldmg < 0) {
                    finaldmg = Math.abs(finaldmg)
                    num = Math.round(num - (num * (finaldmg.toDouble() / 100.0))).toFloat()
                } else {
                    num = Math.round(num + (num * (finaldmg.toDouble() / 100.0))).toFloat()
                }
            }

            // Upstream 1.8.102 (Formulas.java:1061).
            if (commit && !isHeal && feature.frigost.quests.QuestCompanionSupport.hasIncomingBuff(target)) num = feature.frigost.quests.QuestCompanionSupport.incomingDamage(fight, target, num.toInt()).toFloat()
            //Pérdida de 10% de PDV MÁX por puntos de degat 10 PDV = 1PDV máx en menos
            // Upstream 1.8.102 (Formulas.java:1063).
            if (commit && target.getPlayer() != null) {
                var addFixEro = 0
                if (target.hasBuff(EffectConstant.EFFECTID_EROSION)) {
                    for (ero in target.getBuffsByEffectID(EffectConstant.EFFECTID_EROSION)) {
                        if (!feature.modernclass.ModernErosionPolicy.modern(ero)) addFixEro += ero.args1
                    }
                }
                target.removePdvMax(feature.frigost.quests.QuestCombats.erosionLoss(target, num.toDouble(), Math.floor((num / (10 + addFixEro)).toDouble()).toInt()))
            }

            // Début Formule pour les MOBs -- OSEF CA
            // Un doble (el fantasma del Kolizeum puntuado) no es jugador ni monstruo: sin esta guarda,
            // getMob()!! lanzaba un NPE y el daño del hechizo se perdía (sprint 44).
            if (caster.getPlayer() == null && !caster.isCollector() && caster.getMob() != null) {
                if (caster.getMob()?.template?.getId() == 116)//Sacrifié Daño = PDV*2
                {
                    //return (int) ((num / 25) * caster.getPdvMax());
                } else {
                    val niveauMob = caster.getLvl()
                    val CalculCoef = ((niveauMob * 0.5) / 100)
                    val Multiplicateur = Math.ceil(CalculCoef).toInt()
                    return num.toInt()
                }
            }

            return num.toInt()

        }

        /**
         * Aplica el bonus de daños mêlée Zobal sobria un daño direct cuya objetivo es adyacente.
         * Con un modificateur nulo, la valor retournée es strictement idéntico al motor Retro.
         */
        @JvmStatic
        fun applyZobalMeleeDamageModifier(fight: Fight?, caster: Fighter?, target: Fighter?, damage: Int,
                                          isHeal: Boolean, indirectDamage: Boolean): Int {
            if (fight == null || caster == null || target == null || isHeal || indirectDamage || damage <= 0
                    || caster.getCell() == null || target.getCell() == null) {
                return damage
            }
            val modifier = caster.getZobalModifier(ModernClassEffectRegistry.ZOBAL_MELEE_DAMAGE)
            if (modifier == 0) {
                return damage
            }
            if (PathFinding.getDistanceBetween(fight.getMap(), caster.getCell()!!.getId(), target.getCell()!!.getId()) > 1) {
                return damage
            }
            return applyPercentModifier(damage, modifier)
        }

        /**
         * Aplica un porcentaje signé a una valor de daños ya calculada.
         */
        @JvmStatic
        fun applyPercentModifier(damage: Int, modifier: Int): Int {
            if (damage <= 0 || modifier == 0) return damage
            return Math.max(0, Math.round(damage * (1.0 + modifier / 100.0)).toInt())
        }

        @JvmStatic
        fun calculZaapCost(map1: GameMap, map2: GameMap): Int {
            val cost = Math.abs(10 * (Math.abs(map2.getX() - map1.getX()) +
                    Math.abs(map2.getY() - map1.getY()) - 1))
            return cost
        }

        private fun getArmorResist(target: Fighter, statID: Int): Int {
            var armor = 0

            for (SE in target.getBuffsByEffectID(EffectConstant.EFFECTID_REDUCEDAMAGE_ELEM)) {
                val fighter: Fighter

                when (SE.getSpell()) {
                    1 -> {//Armadura incandescente
                        //Si no element fuego, se ignora la armadura
                        if (statID != Constant.ELEMENT_FEU)
                            continue
                        //Los stats del féca su tomas en cuenta
                        fighter = SE.caster!!
                    }

                    6 -> {//Armadura Terrestre
                        //Si no element tierra/neutro, se ignora la armadura
                        if (statID != Constant.ELEMENT_TERRE
                                && statID != Constant.ELEMENT_NEUTRE)
                            continue
                        //Los stats del féca su tomas en cuenta
                        fighter = SE.caster!!
                    }

                    14 -> {//Armadura Venteuse
                        //Si no element área, se ignora la armadura
                        if (statID != Constant.ELEMENT_AIR)
                            continue
                        //Los stats del féca su tomas en cuenta
                        fighter = SE.caster!!
                    }

                    18 -> {//Armadura aqueuse
                        //Si no element agua, se ignora la armadura
                        if (statID != Constant.ELEMENT_EAU)
                            continue
                        //Los stats del féca su tomas en cuenta
                        fighter = SE.caster!!
                    }

                    else -> {//En los otros caso se toma los stats de la objetivo y se ignora el element de el ataque
                        fighter = target
                    }
                }
                val intell = fighter.getTotalStats().getEffect(EffectConstant.STATS_ADD_INTE)
                var carac = 0
                when (statID) {
                    Constant.ELEMENT_AIR -> carac = fighter.getTotalStats().getEffect(EffectConstant.STATS_ADD_AGIL)
                    Constant.ELEMENT_FEU -> carac = fighter.getTotalStats().getEffect(EffectConstant.STATS_ADD_INTE)
                    Constant.ELEMENT_EAU -> carac = fighter.getTotalStats().getEffect(EffectConstant.STATS_ADD_CHAN)
                    Constant.ELEMENT_NEUTRE,
                    Constant.ELEMENT_TERRE -> carac = fighter.getTotalStats().getEffect(EffectConstant.STATS_ADD_FORC)
                }
                val value = SE.fixvalue
                val a = value * (100 + intell / 2 + carac / 2) /
                        100
                armor += a
            }

            for (SE in target.getBuffsByEffectID(EffectConstant.EFFECTID_REDUCEDAMAGE)) {
                val intell = target.getTotalStats().getEffect(EffectConstant.STATS_ADD_INTE)
                var carac = 0
                when (statID) {
                    Constant.ELEMENT_AIR -> carac = target.getTotalStats().getEffect(EffectConstant.STATS_ADD_AGIL)
                    Constant.ELEMENT_FEU -> carac = target.getTotalStats().getEffect(EffectConstant.STATS_ADD_INTE)
                    Constant.ELEMENT_EAU -> carac = target.getTotalStats().getEffect(EffectConstant.STATS_ADD_CHAN)
                    Constant.ELEMENT_NEUTRE,
                    Constant.ELEMENT_TERRE -> carac = target.getTotalStats().getEffect(EffectConstant.STATS_ADD_FORC)
                }
                val value = SE.fixvalue
                val a = value * (100 + intell / 2 + carac / 2) /
                        100
                armor += a
            }

            return armor
        }

        @JvmStatic
        fun getPointsLost(z: Char, value: Int, caster: Fighter, target: Fighter): Int {
            var esquiveC = (if (z == 'a') caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_AFLEE) else caster.getTotalStats().getEffect(EffectConstant.STATS_ADD_MFLEE)).toFloat()
            var esquiveT = (if (z == 'a') target.getTotalStats().getEffect(EffectConstant.STATS_ADD_AFLEE) else target.getTotalStats().getEffect(EffectConstant.STATS_ADD_MFLEE)).toFloat()
            var ptsMax = (if (z == 'a') target.getTotalStatsLessBuff().getEffect(EffectConstant.STATS_ADD_PA) else target.getTotalStatsLessBuff().getEffect(EffectConstant.STATS_ADD_PM)).toFloat()

            var retrait = 0

            for (i in 0 until value) {
                if (ptsMax == 0f && target.getMob() != null) {
                    ptsMax = (if (z == 'a') target.getPa() else target.getPm()).toFloat()
                }

                val pts = (if (z == 'a') target.getPa() else target.getPm()).toFloat()
                val ptsAct = pts - retrait

                if (esquiveT <= 0)
                    esquiveT = 1f
                if (esquiveC <= 0)
                    esquiveC = 1f

                val a = esquiveC / esquiveT
                val b = (ptsAct / ptsMax)

                val pourcentage = a * b * 50
                var chance = Math.ceil(pourcentage.toDouble()).toInt()

                if (chance < 0)
                    chance = 0
                if (chance > 100)
                    chance = 100

                val jet = getRandomValue(0, 99)
                if (jet < chance) {
                    retrait++
                }
            }
            return retrait
        }

        @JvmStatic
        fun getGuildXpWin(perso: Fighter, xpWin: AtomicReference<Long>): Long {
            if (perso.getPlayer() == null)
                return 0
            if (perso.getPlayer()!!.getGuildMember() == null)
                return 0

            val gm = perso.getPlayer()!!.getGuildMember()

            val xp = xpWin.get().toDouble()
            val Lvl = perso.getLvl().toDouble()
            val LvlGuild = perso.getPlayer()!!.getGuild()!!.lvl.toDouble()
            val pXpGive = gm!!.getXpGive().toDouble() / 100

            val maxP = xp * pXpGive * 0.10 //El máximo dado é la gremio es 10% del importe prélevé sobria el xp del combate
            val diff = Math.abs(Lvl - LvlGuild) //Cálculo el diferencia entra el nivel del personaje y el nivel de la gremio
            val toGuild: Double
            if (diff >= 70) {
                toGuild = maxP * 0.10 //Si el diferencia entra los dos nivel es de 70 o más, el experiencia dada a la gremio es de 10% la valor máximo de don
            } else if (diff >= 31 && diff <= 69) {
                toGuild = maxP - ((maxP * 0.10) * (Math.floor((diff + 30) / 10)))
            } else if (diff >= 10 && diff <= 30) {
                toGuild = maxP - ((maxP * 0.20) * (Math.floor(diff / 10)))
            } else
            //Si la différence es [0,9]
            {
                toGuild = maxP
            }
            xpWin.set((xp - xp * pXpGive).toLong())
            return Math.round(toGuild)
        }

        @JvmStatic
        fun getMountXpWin(perso: Fighter, xpWin: AtomicReference<Long>): Long {
            if (perso.getPlayer() == null)
                return 0
            if (perso.getPlayer()!!.getMount() == null)
                return 0

            val diff = Math.abs(perso.getLvl() -
                    perso.getPlayer()!!.getMount()!!.getLevel())

            var coeff = 0.0
            val xp = xpWin.get().toDouble()
            val pToMount = perso.getPlayer()!!.getMountXpGive().toDouble() / 100 + 0.2

            if (diff >= 0 && diff <= 9)
                coeff = 0.1
            else if (diff >= 10 && diff <= 19)
                coeff = 0.08
            else if (diff >= 20 && diff <= 29)
                coeff = 0.06
            else if (diff >= 30 && diff <= 39)
                coeff = 0.04
            else if (diff >= 40 && diff <= 49)
                coeff = 0.03
            else if (diff >= 50 && diff <= 59)
                coeff = 0.02
            else if (diff >= 60 && diff <= 69)
                coeff = 0.015
            else
                coeff = 0.01

            if (pToMount > 0.2)
                xpWin.set((xp - (xp * (pToMount - 0.2))).toLong())

            return Math.round(xp * pToMount * coeff)
        }

        @JvmStatic
        fun getKamasWin(i: Fighter, winners: ArrayList<Fighter>,
                        maxk: Int, mink: Int): Int {
            var maxk = maxk
            maxk++
            val rkamas = (Math.random() * (maxk - mink)).toInt() + mink
            return rkamas * Config.INSTANCE.RATE_KAMAS
        }

        @JvmStatic
        fun getKamasWinPerco(maxk: Int, mink: Int): Int {
            var maxk = maxk
            maxk++
            val rkamas = (Math.random() * (maxk - mink)).toInt() + mink
            return rkamas * Config.INSTANCE.RATE_KAMAS
        }

        @JvmStatic
        // Upstream 1.8.102 (Formulas.java:1334-1344): busca el efecto 705 en vez de leer posiciones fijas.
        fun decompPierreAme(toDecomp: GameObject?): Couple<Int, Int> {
            if (toDecomp == null) return Couple(0, 0)
            for (effect in toDecomp.parseStatsString().javaSplit(",")) {
                val stats = effect.split("#")
                try {
                    if (stats.size >= 4 && stats[0].toInt(16) == 705)
                        return Couple(stats[1].toInt(16), stats[3].toInt(16))
                } catch (malformed: NumberFormatException) { /* No invented capture chance. */ }
            }
            return Couple(0, 0)
        }

        // TODO : gestión nula habría que usado el boost 750 en el hechizo plutot que el nivel del hechizo.
        @JvmStatic
        fun totalCaptChance(pierreChance: Int, p: Player): Int {
            var sortChance = 0

            when (p.getSortStatBySortIfHas(413)!!.level) {
                1 -> sortChance = 1
                2 -> sortChance = 3
                3 -> sortChance = 6
                4 -> sortChance = 10
                5 -> sortChance = 15
                6 -> sortChance = 25
            }

            return sortChance + pierreChance
        }

        @JvmStatic
        fun spellCost(nb: Int): Int {
            var total = 0
            for (i in 1 until nb) {
                total += i
            }

            return total
        }

        @JvmStatic
        fun getLoosEnergy(lvl: Int, isAgression: Boolean,
                          isPerco: Boolean): Int {

            var returned = 5 * lvl
            if (isAgression)
                returned *= (7 / 4)
            if (isPerco)
                returned *= (3 / 2)
            return returned
        }

        @JvmStatic
        fun totalAppriChance(Amande: Boolean, Rousse: Boolean,
                             Doree: Boolean, p: Player): Int {
            var sortChance = 0
            var ddChance = 0
            when (p.getSortStatBySortIfHas(414)!!.level) {
                1 -> sortChance = 15
                2 -> sortChance = 20
                3 -> sortChance = 25
                4 -> sortChance = 30
                5 -> sortChance = 35
                6 -> sortChance = 45
            }
            if (Amande || Rousse)
                ddChance = 15
            if (Doree)
                ddChance = 5
            return sortChance + ddChance
        }

        @JvmStatic
        fun getCouleur(Amande: Boolean, Rousse: Boolean, Doree: Boolean): Int {
            val Couleur = 0
            if (Amande && !Rousse && !Doree)
                return 20
            if (Rousse && !Amande && !Doree)
                return 10
            if (Doree && !Amande && !Rousse)
                return 18

            if (Amande && Rousse && !Doree) {
                val Chance = getRandomValue(1, 2)
                if (Chance == 1)
                    return 20
                if (Chance == 2)
                    return 10
            }
            if (Amande && !Rousse && Doree) {
                val Chance = getRandomValue(1, 2)
                if (Chance == 1)
                    return 20
                if (Chance == 2)
                    return 18
            }
            if (!Amande && Rousse && Doree) {
                val Chance = getRandomValue(1, 2)
                if (Chance == 1)
                    return 18
                if (Chance == 2)
                    return 10
            }
            if (Amande && Rousse && Doree) {
                val Chance = getRandomValue(1, 3)
                if (Chance == 1)
                    return 20
                if (Chance == 2)
                    return 10
                if (Chance == 3)
                    return 18
            }
            return Couleur
        }

        @JvmStatic
        fun calculEnergieLooseForToogleMount(pts: Int): Int {
            if (pts <= 170)
                return 4
            if (pts >= 171 && pts < 180)
                return 5
            if (pts >= 180 && pts < 200)
                return 6
            if (pts >= 200 && pts < 210)
                return 7
            if (pts >= 210 && pts < 220)
                return 8
            if (pts >= 220 && pts < 230)
                return 10
            if (pts >= 230 && pts <= 240)
                return 12
            return 10
        }

        @JvmStatic
        fun getLvlDopeuls(lvl: Int)//Nivel del dopeul é combatir
                : Int {
            if (lvl < 20)
                return 20
            if (lvl > 19 && lvl < 40)
                return 40
            if (lvl > 39 && lvl < 60)
                return 60
            if (lvl > 59 && lvl < 80)
                return 80
            if (lvl > 79 && lvl < 100)
                return 100
            if (lvl > 99 && lvl < 120)
                return 120
            if (lvl > 119 && lvl < 140)
                return 140
            if (lvl > 139 && lvl < 160)
                return 160
            if (lvl > 159 && lvl < 180)
                return 180
            if (lvl > 180)
                return 200
            return 200
        }

        @JvmStatic
        fun calculChanceByElement(lvlJob: Int, lvlObject: Int,
                                  lvlRune: Int): Int {
            var K = 1
            if (lvlRune == 1)
                K = 100
            else if (lvlRune == 25)
                K = 175
            else if (lvlRune == 50)
                K = 350
            return lvlJob * 100 / (K + lvlObject)
        }

        @JvmStatic
        fun chanceFM(WeightTotalBase: Int,
                     WeightTotalBaseMin: Int, currentWeithTotal: Int,
                     currentWeightStats: Int, weight: Int, diff: Int, coef: Float,
                     maxStat: Int, minStat: Int, actualStat: Int, x: Float,
                     bonusRune: Boolean, statsAdd: Int): ArrayList<Int> {
            val chances = ArrayList<Int>()
            var c = 1f
            val m1 = (maxStat - (actualStat + statsAdd)).toFloat()
            val m2 = (maxStat - minStat).toFloat()
            if ((1 - (m1 / m2)) > 1.0)
                c = (1 - ((1 - (m1 / m2)) / 2)) / 2
            else if ((1 - (m1 / m2)) > 0.8)
                c = 1 - ((1 - (m1 / m2)) / 2)
            if (c < 0)
                c = 0f
            // la variable c queda é 1 si el tirada no depasse 80% si no él disminuye trés fuertemente. Si el tirada supera 100% entonces él disminuye aún más.

            val moyenne = Math.floor((WeightTotalBase -
                    ((WeightTotalBase - WeightTotalBaseMin) / 2)).toDouble()).toInt()

            var mStat = (moyenne.toFloat() / currentWeithTotal.toFloat()) // Si el objeto es un bueno tirada en el juntos, disminuye las suertes si no el inverso.

            if (mStat > 1.2)
                mStat = 1.2f

            val a = ((((((WeightTotalBase + diff) * coef) * mStat) * c) * x))
            var b = (Math.sqrt((currentWeithTotal + currentWeightStats).toDouble()) + weight).toFloat()
            if (b < 1.0)
                b = 1.0f

            var p1 = Math.floor((a / b).toDouble()).toInt() // Succes critique
            var p2 = 0 // Succes neutro
            var p3 = 0 // Fallo critique
            if (bonusRune)
                p1 += 20
            if (p1 < 1) {
                p1 = 1
                p2 = 0
                p3 = 99
            } else if (p1 > 100) {
                p1 = 66
                p2 = 34
            } else if (p1 > 66)
                p1 = 66

            if (p2 == 0 && p3 == 0) {
                p2 = Math.floor(a /
                        (Math.sqrt((currentWeithTotal + currentWeightStats).toDouble()))).toInt()
                if (p2 > (100 - p1))
                    p2 = (100 - p1)
                if (p2 > 50)
                    p2 = 50
            }
            chances.add(0, p1)
            chances.add(1, p2)
            chances.add(2, p3)
            return chances
        }

        @JvmStatic
        fun convertToDate(time: Long): String {
            var hexDate = "#"
            val formatter: DateFormat = SimpleDateFormat("yyyy-MM-dd HH:mm:ss")
            val date = formatter.format(time)

            val split = date.split(Regex("\\s"))

            val split0 = split[0].javaSplit("-")
            hexDate += Integer.toHexString(split0[0].toInt()) + "#"
            val mois = split0[1].toInt() - 1
            val jour = split0[2].toInt()
            hexDate += Integer.toHexString(((if (mois < 10) "0$mois" else "$mois") +
                    "" + (if (jour < 10) "0$jour" else "$jour")).toInt()) +
                    "#"

            val split1 = split[1].javaSplit(":")
            val heure = split1[0] + split1[1]
            hexDate += Integer.toHexString(heure.toInt())
            return hexDate
        }

        @JvmStatic
        fun getXpStalk(lvl: Int): Int {
            when (lvl) {
                in 50..59 -> return 65000
                in 60..69 -> return 90000
                in 70..79 -> return 120000
                in 80..89 -> return 160000
                in 90..99 -> return 210000
                in 100..109 -> return 270000
                in 110..119 -> return 350000
                in 120..129 -> return 440000
                in 130..139 -> return 540000
                in 140..149 -> return 650000
                in 150..154 -> return 760000
                in 155..159 -> return 880000
                in 160..164 -> return 1000000
                in 165..169 -> return 1130000
                in 170..174 -> return 1300000
                in 175..179 -> return 1500000
                in 180..184 -> return 1700000
                in 185..189 -> return 2000000
                in 190..194 -> return 2500000
                in 195..200 -> return 3000000
            }
            return 65000
        }

        @JvmStatic
        fun translateMsg(msg: String): String {
            var msg = msg
            var alpha = "a b c d e f g h i j k l n o p q r s t u v w x y z é è à ç & û â ê ô î ä ë ü ï ö"
            for (i in alpha.javaSplit(" "))
                msg = msg.replace(i, "m")
            alpha = "A B C D E F G H I J K L M N O P Q R S T U V W X Y Z Ë Ü Ä Ï Ö Â Ê Û Î Ô"
            for (i in alpha.javaSplit(" "))
                msg = msg.replace(i, "H")
            return msg
        }

        // NUEVA FUNCIÓN no demasiado mal
        @JvmStatic
        fun chanceFM2(PoidMaxItem: Int, PoidMiniItem: Int, PoidTotItemActuel: Int, PoidActuelStatAFm: Int,
                      PoidTotStatsExoItemActuel: Int, poidRune: Float, maxStat: Int, minStat: Int, actualStat: Int, statsAdd: Int,
                      poidUnitaire: Double, statsJetfutur: Int, x: Float, coef: Float, player: Player, puit: Int, loi: String): ArrayList<Int> {


            val chances = ArrayList<Int>()

            var p1 = 0
            var p2 = 0
            var p3 = 0

            if (loi === "exo") {
                p1 = (Config.INSTANCE.PERCENT_EXO * Config.INSTANCE.RATE_FM)
                p2 = 0
                p3 = (100 - p1)

                chances.add(0, p1)
                chances.add(1, p2)
                chances.add(2, p3)

                return chances
            }

            val diff = Math.abs((PoidMaxItem + 100) - PoidTotItemActuel)

            //player.sendMessage("Poid en JP : " + WeightTotalBase );
            //player.sendMessage("Poid en JM : " + WeightTotalBaseMin );
            //player.sendMessage("Peso del objeto actual : " + PoidTotItemActuel );
            //player.sendMessage("Stats Max ITEM : " + maxStat );
            //player.sendMessage("Stats Min ITEM : " + minStat );
            //player.sendMessage("Stats Actuel : " + actualStat );
            //player.sendMessage("Seguramente me confundo : " + PoidTotItemActuel + " != " +PoidActuelStatAFm +" + "+ PoidTotStatsExoItemActuel  );
            //player.sendMessage("Poid de la stats a monté : " + (PoidActuelStatAFm + PoidTotStatsExoItemActuel)  );
            //player.sendMessage("Poid de la rune : " + poidRune );
            //player.sendMessage("Différentiel  : " + diff );
            //player.sendMessage("Coefficient : " + coef );
            //player.sendMessage("No lo sé bien pero en la multiplicación : " + x );
            //player.sendMessage("Stats ajouté : " + statsAdd );
            //player.sendMessage("Pozo del objeto : " + puit );
            //player.sendMessage("Rate FM : " + Config.getInstance().rateFm );



            var c = 1.0f
            val m1 = (maxStat - (actualStat + statsAdd)).toFloat()
            val m2 = (maxStat - minStat).toFloat()
            if (1.0f - m1 / m2 > 1.0) {
                c = (1.0f - (1.0f - m1 / m2) / 2.0f) / 2.0f
            } else if (1.0f - m1 / m2 > 0.8) {
                c = 1.0f - (1.0f - m1 / m2) / 2.0f
            }
            if (c < 0.0f) {
                c = 0.0f
            }


            try {

                val moyenne = Math.floor((maxStat - (((maxStat - minStat)) / 2)).toDouble()).toInt()
                //player.sendMessage("moyenne : " + moyenne );

                var mStat = 1.0f
                // Si la stats no es presente sobria el obj (Excluido EXO)
                if (maxStat == 0) {
                    mStat = 1f
                } else {
                    //player.sendMessage("moyenne : " + moyenne );
                    //player.sendMessage("actualStat : " + actualStat );
                    //player.sendMessage("actualStat : " + actualStat );
                    // Si la différence entra la stat sencé ser présente y la sats es null se límite la hausse
                    if (actualStat > 0) {
                        mStat = (moyenne.toFloat() / actualStat.toFloat())
                        //player.sendMessage("mStat : " + mStat );
                        if (mStat > 5f) {
                            mStat = 5f
                        }
                    } else {
                        mStat = 5f
                    }
                    //player.sendMessage("mStat : " + mStat );
                }

                if (mStat == 0f) {
                    mStat = 1f
                }
                //player.sendMessage("a = "+ (PoidMaxItem + diff)+ "*" + coef + "*" + mStat + "*" + x + "*" +  Config.getInstance().rateFm  );
                val a = (PoidMaxItem + diff) * coef * mStat * x * Config.INSTANCE.RATE_FM
                var b = (Math.sqrt((PoidTotItemActuel + PoidActuelStatAFm).toDouble()) + poidRune).toFloat()

                //player.sendMessage("El total es  " + a );
                //player.sendMessage("El divisor es  " + b );

                if (b < 1.0) {
                    b = 1.0f
                }

                p1 = Math.floor((a / b).toDouble()).toInt()
                p2 = 0
                p3 = 0

                if (p1 < 5) {
                    p1 = 5
                    p2 = 0
                    p3 = 95
                } else if (p1 > 80) {
                    p1 = 80
                    p2 = 19
                }
                if (p2 == 0 && p3 == 0) {
                    p2 = Math.floor(a / Math.sqrt((PoidTotItemActuel + PoidActuelStatAFm).toDouble())).toInt()
                    if (p2 > 100 - p1) {
                        p2 = 100 - p1
                    }
                    if (p2 > 50) {
                        p2 = 50
                    }
                }

                //player.sendMessage("La suerte SN es  " + p2 );
                chances.add(0, p1)
                chances.add(1, p2)
                chances.add(2, p3)
            } catch (e: Exception) {
                player.sendMessage("ERROR:$e")
                p1 = 5
                p2 = 0
                p3 = 95
                chances.add(0, p1)
                chances.add(1, p2)
                chances.add(2, p3)
            }
            return chances
        }

        @JvmStatic
        fun getRandomsInt(table: IntArray, nb: Int): IntArray {
            val randomInts = IntArray(nb)
            val random = Random()

            // Shuffle the array using Fisher-Yates algorithm
            for (i in table.size - 1 downTo 1) {
                val j = random.nextInt(i + 1)
                val temp = table[j]
                table[j] = table[i]
                table[i] = temp
            }

            // Copy the first 7 elements of the shuffled array to the randomInts array
            System.arraycopy(table, 0, randomInts, 0, nb)
            return randomInts
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

