package dynamic

import entity.Collector
import fight.Fighter
import fight.spells.EffectConstant
import game.world.World
import kernel.Config

import java.util.ArrayList

object FormuleOfficiel {

    @JvmStatic
    fun getXp(obj: Any?, winners: ArrayList<Fighter>,
              groupXp: Long, nbonus: Byte, star: Int, challenge: Int, lvlMax: Int,
              lvlMin: Int, lvlLoosers: Int, lvlWinners: Int): Long {
        var nbonus = nbonus
        if (lvlMin <= 0 || obj == null)
            return 0
        if (obj is Fighter) {
            val fighter = obj
            val player = fighter.player

            if (winners.contains(fighter)) {
                if (lvlWinners <= 0)
                    return 0

                var sagesse = fighter.lvl * 0.5 + fighter.player!!.totalStats.getEffect(EffectConstant.STATS_ADD_SAGE)
                var nvGrpMonster = lvlMax.toDouble() / lvlMin.toDouble()
                var bonus = 1.0
                var rapport = lvlLoosers.toDouble() / lvlWinners.toDouble()

                if (winners.size == 1)
                    rapport = 0.6
                else if (rapport == 0.0)
                    return 0
                else if (rapport <= 1.1 && rapport >= 0.9)
                    rapport = 1.0
                else {
                    if (rapport > 1)
                        rapport = 1 / rapport
                    if (rapport < 0.01)
                        rapport = 0.01
                }

                var sizeGroupe = 0
                for (f in winners) {
                    if (f.player != null && !f.isInvocation()
                            && !f.isMob() && !f.isCollector() && !f.isDouble())
                        sizeGroupe++
                }
                if (sizeGroupe < 1)
                    return 0
                if (sizeGroupe > 8)
                    sizeGroupe = 8

                if (nbonus > 8)
                    nbonus = 8
                when (nbonus.toInt()) {
                    0 -> bonus = 1.0
                    1 -> bonus = 1.0
                    2 -> bonus = 2.1
                    3 -> bonus = 3.2
                    4 -> bonus = 4.3
                    5 -> bonus = 5.4
                    6 -> bonus = 6.5
                    7 -> bonus = 7.8
                    8 -> bonus = 9.0
                }
                if (nvGrpMonster == 0.0)
                    return 0
                else if (nvGrpMonster < 3.0)
                    nvGrpMonster = 1.0
                else
                    nvGrpMonster = 1 / nvGrpMonster

                if (nvGrpMonster < 0)
                    nvGrpMonster = 0.0
                else if (nvGrpMonster > 1)
                    nvGrpMonster = 1.0

                val total = (((1 + (sagesse / 100)) * (1 + (challenge / 100)) * (1 + (star / 100))
                        * (bonus + rapport) * (nvGrpMonster) * (groupXp / sizeGroupe))
                        * Config.INSTANCE.RATE_XP * World.world.getConquestBonusNew(fighter.player)).toLong()
                return total
            }
        } else if (obj is Collector) {
            val collector = obj

            if (World.world.getGuild(collector.guildId) == null)
                return 0

            if (lvlWinners <= 0)
                return 0

            val sagesse = (World.world.getGuild(collector.guildId).lvl
                    * 0.5
                    + World.world.getGuild(collector.guildId).getStats(EffectConstant.STATS_ADD_SAGE))
            var nvGrpMonster = lvlMax.toDouble() / lvlMin.toDouble()
            var bonus = 1.0
            var rapport = lvlLoosers.toDouble() / lvlWinners.toDouble()

            if (winners.size == 1)
                rapport = 0.6
            else if (rapport == 0.0)
                return 0
            else if (rapport <= 1.1 && rapport >= 0.9)
                rapport = 1.0
            else {
                if (rapport > 1)
                    rapport = 1 / rapport
                if (rapport < 0.01)
                    rapport = 0.01
            }

            var sizeGroupe = 0
            for (f in winners) {
                if (f.player != null && !f.isInvocation()
                        && !f.isMob() && !f.isCollector() && !f.isDouble())
                    sizeGroupe++
            }
            if (sizeGroupe < 1)
                return 0
            if (sizeGroupe > 8)
                sizeGroupe = 8

            if (nbonus > 8)
                nbonus = 8
            when (nbonus.toInt()) {
                0 -> bonus = 0.5
                1 -> bonus = 0.5
                2 -> bonus = 2.1
                3 -> bonus = 3.2
                4 -> bonus = 4.3
                5 -> bonus = 5.4
                6 -> bonus = 6.5
                7 -> bonus = 7.8
                8 -> bonus = 9.0
            }
            if (nvGrpMonster == 0.0)
                return 0
            else if (nvGrpMonster < 3.0)
                nvGrpMonster = 1.0
            else
                nvGrpMonster = 1 / nvGrpMonster

            if (nvGrpMonster < 0)
                nvGrpMonster = 0.0
            else if (nvGrpMonster > 1)
                nvGrpMonster = 1.0

            return (((1 + ((sagesse + star + challenge) / 100))
                    * (bonus + rapport) * (nvGrpMonster) * (groupXp / sizeGroupe)) * Config.INSTANCE.RATE_XP).toLong()
        }
        return 0
    }

    @JvmStatic
    fun getXp2(obj: Any?, winners: ArrayList<Fighter>,
               groupXp: Long, nbonus: Double, star: Int, challenge: Int, lvlMax: Int,
               lvlMin: Int, lvlLoosers: Int, lvlWinners: Int, bonusip: Double, bonusclasse: Double, offiLike: Boolean): Long {
        var nbonus = nbonus

        if (lvlMin <= 0 || obj == null)
            return 0
        if (obj is Fighter) {
            val fighter = obj
            val player = fighter.player

            var bonusVip = 1.0
            if (player!!.account!!.vip == 1) {
                bonusVip = 1.15
            }

            if (winners.contains(fighter)) {
                if (lvlWinners <= 0)
                    return 0

                var sagesse = fighter.lvl * 0.5 + (fighter.player!!.totalStats
                        .getEffect(EffectConstant.STATS_ADD_SAGE) / 2)
                var nvGrpMonster = lvlMax.toDouble() / lvlMin.toDouble()
                var rapport = lvlLoosers.toDouble() / lvlWinners.toDouble()
                val bonus = 1.0

                if (winners.size == 1)
                    rapport = 0.6
                else if (rapport == 0.0)
                    return 0
                else if (rapport <= 1.1 && rapport >= 0.9)
                    rapport = 1.0
                else {
                    if (rapport > 1)
                        rapport = 1 / rapport
                    if (rapport < 0.01)
                        rapport = 0.01
                }

                nbonus = nbonus + rapport

                if (sagesse < 100) {
                    sagesse = 100.0
                }

                var sizeGroupe = 0
                for (f in winners) {
                    if (f.player != null && !f.isInvocation()
                            && !f.isMob() && !f.isCollector() && !f.isDouble())
                        sizeGroupe++
                }
                if (sizeGroupe < 1)
                    return 0
                if (sizeGroupe > 8)
                    sizeGroupe = 8

                if (nvGrpMonster == 0.0)
                    return 0
                else if (nvGrpMonster < 3.0)
                    nvGrpMonster = 1.0
                else
                    nvGrpMonster = 1 / nvGrpMonster

                if (nvGrpMonster < 0)
                    nvGrpMonster = 0.0
                else if (nvGrpMonster > 1)
                    nvGrpMonster = 1.0

                val bonusChallenge = 1.0 + challenge.toDouble() / 100
                val bonusStar = 1.0 + star.toDouble() / 100
                var total = 0L
                if (offiLike) {
                    sagesse = fighter.lvl * 0.5 + (fighter.player!!.totalStats.getEffect(EffectConstant.STATS_ADD_SAGE))
                    total = (((1 + (sagesse / 100)) * bonusChallenge * 1
                            * (1) * (nvGrpMonster) * (groupXp) * 1)
                            * 1 * 1 * 1 * 1).toLong()
                } else {
                    total = (((1 + (sagesse / 100)) * bonusChallenge * bonusStar
                            * (nbonus) * (nvGrpMonster) * (groupXp) * bonusVip)
                            * Config.INSTANCE.RATE_XP * World.world.getConquestBonusNew(fighter.player) * bonusip * bonusclasse).toLong()
                }
                return total
            }
        }
        return 0
    }
}
