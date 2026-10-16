package other

import client.Player
import common.Formulas
import common.SocketManager
import game.world.World
import client.addObjet
import client.addObjetSimiler
import client.hasItemTemplate
import client.removeByTemplateID

object Loterie {

    @JvmStatic
    fun startLoterie(perso: Player, args: Int) {
        when (args) {
            1 -> {
                if (perso.hasItemTemplate(15001, 1)) {
                    val objIdWin = getCadeau1()
                    perso.removeByTemplateID(15001, 1)
                    SocketManager.GAME_SEND_Im_PACKET(perso, "022;" + 1 + "~" + 15001)
                    SocketManager.GAME_SEND_Im_PACKET(perso, "021;" + 1 + "~" + objIdWin)
                    val newObjAdded = World.world.getObjTemplate(objIdWin)!!.createNewItem(1, false, 0)!!
                    if (!perso.addObjetSimiler(newObjAdded, true, -1)) {
                        World.world.addGameObject(newObjAdded, true)
                        perso.addObjet(newObjAdded)
                    }
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(perso, "14|43")
                }
            }
            2 -> {
                if (perso.hasItemTemplate(19072, 1)) {
                    val objIdWin = getCadeau2()
                    perso.removeByTemplateID(19072, 1)
                    SocketManager.GAME_SEND_Im_PACKET(perso, "022;" + 1 + "~" + 19072)
                    SocketManager.GAME_SEND_Im_PACKET(perso, "021;" + 1 + "~" + objIdWin)
                    val newObjAdded = World.world.getObjTemplate(objIdWin)!!.createNewItem(1, false, 0)!!
                    if (!perso.addObjetSimiler(newObjAdded, true, -1)) {
                        World.world.addGameObject(newObjAdded, true)
                        perso.addObjet(newObjAdded)
                    }
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(perso, "14|43")
                }
            }
        }
    }

    @JvmStatic
    fun startLoteriePioute(perso: Player) {
        val objIdWin = getCadeauPioute()
        SocketManager.GAME_SEND_Im_PACKET(perso, "021;" + 1 + "~" + objIdWin)
        val newObjAdded = World.world.getObjTemplate(objIdWin)!!.createNewItem(1, false, 0)!!
        if (!perso.addObjetSimiler(newObjAdded, true, -1)) {
            World.world.addGameObject(newObjAdded, true)
            perso.addObjet(newObjAdded)
        }
    }

    @JvmStatic
    fun getCadeau1(): Int {
        val Chance = Formulas.getRandomValue(1, 18)
        return when (Chance) {
            1 -> 10338
            2 -> 8899
            3 -> 8903
            4 -> 9339
            5 -> 9348
            6 -> 9500
            7 -> 9583
            8 -> 9889
            9 -> 9893
            10 -> 10150
            11 -> 8817
            12 -> 8912
            13 -> 8983
            14 -> 9353
            15 -> 9354
            16 -> 9356
            17 -> 9358
            18 -> 9184
            else -> Chance
        }
    }

    @JvmStatic
    fun getCadeau2(): Int {
        val Chance = Formulas.getRandomValue(1, 26)
        return when (Chance) {
            1 -> 9643
            2 -> 9642
            3 -> 9641
            4 -> 9640
            5 -> 9639
            6 -> 9638
            7 -> 9637
            8 -> 9636
            9 -> 9635
            10 -> 8955
            11 -> 8954
            12 -> 8953
            13 -> 8952
            14 -> 8951
            15 -> 8950
            16 -> 8949
            17 -> 8948
            18 -> 7804
            19 -> 7803
            20 -> 7802
            21 -> 2333
            22 -> 2332
            23 -> 992
            24 -> 991
            25 -> 990
            26 -> 989
            else -> Chance
        }
    }

    @JvmStatic
    fun getCadeauPioute(): Int {
        val Chance = Formulas.getRandomValue(1, 6)
        return when (Chance) {
            1 -> 7708
            2 -> 7709
            3 -> 7710
            4 -> 7711
            5 -> 7712
            6 -> 7713
            else -> Chance
        }
    }

    @JvmStatic
    fun getCadeauBworker(): Int {
        val Chance = Formulas.getRandomValue(1, 8)
        return when (Chance) {
            1 -> 6799
            2 -> 6804
            3 -> 6805
            4 -> 6807
            5 -> 6811
            6 -> 6812
            7 -> 6813
            8 -> 6904
            else -> Chance
        }
    }
}
