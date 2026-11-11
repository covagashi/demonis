package area.map.labyrinth

import area.map.GameCase
import area.map.GameMap
import client.Player
import common.Formulas
import common.SocketManager
import game.world.World
import util.TimerWaiter

import java.util.concurrent.TimeUnit

object PigDragon {

    private var inside: GameCase? = null
    private var outside: GameCase? = null

    @JvmStatic
    fun initialize() {
        PigDragon.outside = null
        PigDragon.inside = null
        initializeMap(9371, 413, 274, 262, 36)
        initializeMap(9372, 442, 320, 216, 22)
        initializeMap(9373, 414, 262, 144, 48)
        initializeMap(9374, 417, 262, 231, 51)
        initializeMap(9375, 413, 274, 262, 36) // Huitiéme
        initializeMap(9376, 413, 274, 262, 36)
        initializeMap(9377, 413, 274, 262, 36) // Diez-huitiéme
        initializeMap(9378, 413, 274, 262, 36)
        initializeMap(9379, 413, 274, 262, 36)
        initializeMap(9380, 442, 320, 216, 22)
        initializeMap(9381, 442, 320, 216, 22) // Douziéme
        initializeMap(9382, 442, 320, 216, 22)
        initializeMap(9383, 442, 320, 216, 22)
        initializeMap(9384, 442, 320, 216, 22)
        initializeMap(9385, 414, 262, 144, 48)
        initializeMap(9386, 414, 262, 144, 48)
        initializeMap(9387, 414, 262, 144, 48) // Quatorziéme
        initializeMap(9388, 414, 262, 144, 48)
        initializeMap(9389, 414, 262, 144, 48)
        initializeMap(9390, 417, 262, 231, 51)
        initializeMap(9391, 417, 262, 231, 51)
        initializeMap(9392, 417, 262, 231, 51)
        initializeMap(9393, 417, 262, 231, 51)
        initializeMap(9394, 417, 262, 231, 51)
        initializeMap(9395, 417, 262, 231, 51)
        if (PigDragon.outside == null) PigDragon.initializeExt()
        TimerWaiter.addNext(Runnable { PigDragon.checkOutside() }, 5, TimeUnit.MINUTES)
    }

    private fun checkOutside() {
        var actual = World.world.getMap(9375.toShort())
        if (actual!!.getCase(returnCell(actual, 413).toInt())!!.isLoS()) {
            TimerWaiter.addNext(Runnable { PigDragon.checkOutside() }, 5, TimeUnit.MINUTES)
            return
        }
        actual = World.world.getMap(9377.toShort())
        if (actual!!.getCase(returnCell(actual, 36).toInt())!!.isLoS()) {
            TimerWaiter.addNext(Runnable { PigDragon.checkOutside() }, 5, TimeUnit.MINUTES)
            return
        }
        actual = World.world.getMap(9381.toShort())
        if (actual!!.getCase(returnCell(actual, 216).toInt())!!.isLoS()) {
            TimerWaiter.addNext(Runnable { PigDragon.checkOutside() }, 5, TimeUnit.MINUTES)
            return
        }
        actual = World.world.getMap(9387.toShort())
        if (actual!!.getCase(returnCell(actual, 262).toInt())!!.isLoS()) {
            TimerWaiter.addNext(Runnable { PigDragon.checkOutside() }, 5, TimeUnit.MINUTES)
            return
        }
        PigDragon.initialize()
    }

    @JvmStatic
    fun close(map: GameMap?, cell: GameCase?) {
        if (map == null || cell == null) return

        when (cell.id) {
            320 -> // Izquierda
                close(map, 306.toShort())
            262 -> {// Izquierda
                when (map.id.toInt()) {
                    9371, 9374, 9390, 9375, 9391, 9376, 9392, 9377, 9378, 9393, 9379, 9394 -> // alto (PigDragon.java:83-94: 9393, no 9373; el 9373 es "bas" en :97)
                        close(map, 248.toShort())
                    9373, 9385, 9386, 9388, 9389 -> // bajo
                        close(map, 277.toShort())
                    9387 -> {// bajo
                        if (isOutside(277))
                            outside = null
                        close(map, 277.toShort())
                    }
                    9395 -> {// alto
                        if (isInside(262))
                            inside = null
                        close(map, 248.toShort())
                    }
                }
            }
            274 -> // Derecha
                close(map, 259.toShort())
            231 -> {// Derecha
                if (map.id == 9395.toShort())
                    if (isInside(231))
                        inside = null
                close(map, 216.toShort())
            }
            216 -> {// Derecha
                if (map.id == 9381.toShort())
                    if (isOutside(201))
                        outside = null
                close(map, 201.toShort())
            }
            144 -> // Derecha
                close(map, 158.toShort())
            51 -> {// Alto
                if (map.id == 9395.toShort())
                    if (isInside(51))
                        inside = null
                close(map, 65.toShort())
            }
            48 -> // Alto
                close(map, 63.toShort())
            36 -> {// Alto
                if (map.id == 9377.toShort())
                    if (isOutside(36))
                        outside = null
                close(map, 50.toShort())
            }
            22 -> // Alto
                close(map, 37.toShort())
            442 -> {// Bajo
                close(map, 413.toShort())
                close(map, 428.toShort())
            }
            417 -> {// Bajo
                if (map.id == 9395.toShort())
                    if (isInside(417))
                        inside = null
                close(map, 402.toShort())
            }
            414 -> // Bajo
                close(map, 399.toShort())
            413 -> {// Bajo
                if (map.id == 9375.toShort())
                    if (isOutside(399))
                        outside = null
                close(map, 399.toShort())
            }
        }
    }

    @JvmStatic
    fun open(map: GameMap?, cell: GameCase?) {
        if (map == null || cell == null) return
        if (map.id == 9395.toShort())
            if (inside != null)
                close(map, cell)

        when (cell.id) {
            320 -> // Izquierda
                open(map, 306.toShort())
            262 -> {// Izquierda
                when (map.id.toInt()) {
                    9371, 9374, 9390, 9375, 9391, 9376, 9395, 9392, 9377, 9378, 9393, 9379, 9394 -> {// alto
                        if (map.id == 9395.toShort())
                            inside = map.getCase(248)
                        open(map, 248.toShort())
                    }
                    9373, 9385, 9386, 9388, 9389 -> // bajo
                        open(map, 277.toShort())
                    9387 -> {
                        if (outside == null) {
                            outside = map.getCase(277)
                            open(map, 277.toShort())
                        } else {
                            close(map, 277.toShort())
                        }
                    }
                }
            }
            274 -> // Derecha
                open(map, 259.toShort())
            231 -> {// Derecha
                if (map.id == 9395.toShort())
                    inside = map.getCase(216)
                open(map, 216.toShort())
            }
            216 -> {// Derecha
                if (map.id == 9381.toShort()) {
                    if (outside == null) {
                        outside = map.getCase(201)
                        open(map, 201.toShort())
                    } else {
                        close(map, 201.toShort())
                    }
                } else
                    open(map, 201.toShort())
            }
            144 -> // Derecha
                open(map, 158.toShort())
            51 -> {// Alto
                if (map.id == 9395.toShort())
                    inside = map.getCase(65)
                open(map, 65.toShort())
            }
            48 -> // Alto
                open(map, 63.toShort())
            36 -> {// Alto
                if (map.id == 9377.toShort()) {
                    if (outside == null) {
                        outside = map.getCase(50)
                        open(map, 50.toShort())
                    } else {
                        close(map, 50.toShort())
                    }
                } else
                    open(map, 50.toShort())
            }
            22 -> // Alto
                open(map, 37.toShort())
            442 -> {// Bajo
                open(map, 413.toShort())
                open(map, 428.toShort())
            }
            417 -> {// Bajo
                if (map.id == 9395.toShort())
                    inside = map.getCase(402)
                open(map, 402.toShort())
            }
            414 -> // Bajo
                open(map, 399.toShort())
            413 -> {// Bajo
                if (map.id == 9375.toShort()) {
                    if (outside == null) {
                        outside = map.getCase(399)
                        open(map, 399.toShort())
                    } else {
                        close(map, 399.toShort())
                    }
                } else
                    open(map, 399.toShort())
            }
        }
    }

    @JvmStatic
    fun getLeftCell(map: GameMap?): GameCase? {
        if (map == null)
            return null
        when (map.id.toInt()) {
            9372, 9380, 9381, 9382, 9383, 9384 ->
                return map.getCase(320)
            9371, 9374, 9373, 9385, 9386, 9390, 9375, 9391, 9376, 9395, 9387, 9388, 9392, 9377, 9378, 9393, 9379, 9389, 9394 ->
                return map.getCase(262)
        }
        return null
    }

    @JvmStatic
    fun getRightCell(map: GameMap?): GameCase? {
        if (map == null)
            return null
        when (map.id.toInt()) {
            9371, 9375, 9376, 9378, 9377, 9379 ->
                return map.getCase(274)
            9374, 9391, 9390, 9395, 9392, 9393, 9394 ->
                return map.getCase(231)
            9372, 9380, 9381, 9382, 9383, 9384 ->
                return map.getCase(216)
            9373, 9385, 9386, 9387, 9388, 9389 ->
                return map.getCase(144)
        }
        return null
    }

    @JvmStatic
    fun getUpCell(map: GameMap?): GameCase? {
        if (map == null)
            return null
        when (map.id.toInt()) {
            9374, 9391, 9395, 9390, 9392, 9393, 9394 ->
                return map.getCase(51)
            9386, 9373, 9385, 9387, 9388, 9389 ->
                return map.getCase(48)
            9371, 9375, 9376, 9377, 9378, 9379 ->
                return map.getCase(36)
            9372, 9380, 9381, 9382, 9383, 9384 ->
                return map.getCase(22)
        }
        return null
    }

    @JvmStatic
    fun getDownCell(map: GameMap?): GameCase? {
        if (map == null)
            return null
        when (map.id.toInt()) {
            9372, 9384, 9380, 9381, 9382, 9383 ->
                return map.getCase(442)
            9390, 9393, 9374, 9394, 9391, 9395, 9392 ->
                return map.getCase(417)
            9373, 9389, 9385, 9386, 9387, 9388 ->
                return map.getCase(414)
            9371, 9375, 9376, 9377, 9378, 9379 ->
                return map.getCase(413)
        }
        return null
    }

    private fun open(map: GameMap, cellId: Short) {
        sendOpen(map, cellId.toInt())
        map.removeCase(cellId.toInt())
        map.cases.add(GameCase(map, cellId.toInt(), true, true, "1".toByte(), "0".toByte(), true, -1))
    }

    private fun close(map: GameMap, cellId: Short) {
        sendClose(map, cellId.toInt())
        map.removeCase(cellId.toInt())
        map.cases.add(GameCase(map, cellId.toInt(), false, false, "1".toByte(), "0".toByte(), false, -1))
    }

    private fun sendOpen(map: GameMap, cellId: Int) {
        SocketManager.GAME_UPDATE_CELL(map, "$cellId;aaGaaaaaaa801;1")
        SocketManager.GAME_SEND_ACTION_TO_DOOR(map, cellId, true)
    }

    private fun sendOpen(p: Player, cellId: Int) {
        SocketManager.GAME_UPDATE_CELL(p, "$cellId;aaGaaaaaaa801;1")
        SocketManager.GAME_SEND_ACTION_TO_DOOR(p, cellId, true)
    }

    private fun sendClose(map: GameMap, cellId: Int) {
        SocketManager.GAME_UPDATE_CELL(map, "$cellId;aaaaaaaaaa801;1")
        SocketManager.GAME_SEND_ACTION_TO_DOOR(map, cellId, false)
    }

    private fun sendClose(p: Player, cellId: Int) {
        SocketManager.GAME_UPDATE_CELL(p, "$cellId;aaaaaaaaaa801;1")
        SocketManager.GAME_SEND_ACTION_TO_DOOR(p, cellId, false)
    }

    private fun initializeMap(id: Int, c1: Int, c2: Int, c3: Int, c4: Int) {
        // Cierra todas las puertas y abre una lleva en cada sala.
        closeMap(id, c1, c2, c3, c4)
        val map = World.world.getMap(id.toShort())
        var cell = randomCase(map!!, c1, c2, c3, c4)

        when (id) {
            9395 -> // 13éme
                PigDragon.open(map, cell)
            9375 -> {// 8éme
                if (cell.id == 413) {
                    if (PigDragon.outside == null)
                        PigDragon.outside = map.getCase(returnCell(map, 413).toInt())
                    else
                        while (cell.id == 413) cell = randomCase(map, c1, c2, c3, c4)
                }
                PigDragon.open(map, map.getCase(returnCell(map, cell.id).toInt()))
            }
            9381 -> {// 12éme
                if (cell.id == 216) {
                    if (PigDragon.outside == null)
                        PigDragon.outside = map.getCase(returnCell(map, 216).toInt())
                    else
                        while (cell.id == 216) cell = randomCase(map, c1, c2, c3, c4)

                }
                PigDragon.open(map, map.getCase(returnCell(map, cell.id).toInt()))
            }
            9387 -> {// 14éme
                if (cell.id == 262) {
                    if (PigDragon.outside == null)
                        PigDragon.outside = map.getCase(returnCell(map, 262).toInt())
                    else
                        while (cell.id == 262) cell = randomCase(map, c1, c2, c3, c4)
                }
                PigDragon.open(map, map.getCase(returnCell(map, cell.id).toInt()))
            }
            9377 -> {// 18éme
                if (cell.id == 36) {
                    if (PigDragon.outside == null)
                        PigDragon.outside = map.getCase(returnCell(map, 36).toInt())
                    else
                        while (cell.id == 36) cell = randomCase(map, c1, c2, c3, c4)
                }
                PigDragon.open(map, map.getCase(returnCell(map, cell.id).toInt()))
            }
            else -> PigDragon.open(map, cell)
        }
    }

    private fun randomCase(map: GameMap, c1: Int, c2: Int, c3: Int, c4: Int): GameCase {
        when (Formulas.getRandomValue(0, 3)) {
            0 -> return map.getCase(c1)!!
            1 -> return map.getCase(c2)!!
            2 -> return map.getCase(c3)!!
            3 -> return map.getCase(c4)!!
        }
        return map.getCase(c1)!!
    }

    private fun initializeExt() {
        var map: GameMap
        var cell: GameCase
        when (Formulas.getRandomValue(0, 3)) {
            0 -> {// 9375 - 8éme
                closeMap(9375, 413, 274, 262, 36)
                map = World.world.getMap(9375.toShort())!!
                cell = map.getCase(413)!!
                open(map, cell)
            }
            1 -> {// 9381 - 12éme
                closeMap(9381, 442, 320, 216, 22)
                map = World.world.getMap(9381.toShort())!!
                cell = map.getCase(216)!!
                open(map, cell)
            }
            2 -> {// 9387 - 14éme
                closeMap(9387, 414, 262, 144, 48)
                map = World.world.getMap(9387.toShort())!!
                cell = map.getCase(262)!!
                open(map, cell)
            }
            3 -> {// 9377 - 18éme
                closeMap(9377, 413, 274, 262, 36)
                map = World.world.getMap(9377.toShort())!!
                cell = map.getCase(36)!!
                open(map, cell)
            }
        }
    }

    private fun closeMap(id: Int, c1: Int, c2: Int, c3: Int, c4: Int) {
        val map = World.world.getMap(id.toShort())
        close(map, map!!.getCase(c1))
        close(map, map.getCase(c2))
        close(map, map.getCase(c3))
        close(map, map.getCase(c4))
    }

    @JvmStatic
    fun sendPacketMap(perso: Player) {
        val map = perso.curMap
        var c1: GameCase? = null
        var c2: GameCase? = null
        var c3: GameCase? = null
        var c4: GameCase? = null
        when (map!!.id.toInt()) {
            9371, 9375, 9376, 9377, 9378, 9379 -> {
                c1 = (map.getCase(returnCell(map, 413).toInt()))
                c2 = (map.getCase(returnCell(map, 274).toInt()))
                c3 = (map.getCase(returnCell(map, 262).toInt()))
                c4 = (map.getCase(returnCell(map, 36).toInt()))
            }
            9372, 9380, 9381, 9382, 9383, 9384 -> {
                c1 = (map.getCase(returnCell(map, 442).toInt()))
                c2 = (map.getCase(returnCell(map, 320).toInt()))
                c3 = (map.getCase(returnCell(map, 216).toInt()))
                c4 = (map.getCase(returnCell(map, 22).toInt()))
            }
            9373, 9385, 9386, 9387, 9388, 9389 -> {
                c1 = (map.getCase(returnCell(map, 414).toInt()))
                c2 = (map.getCase(returnCell(map, 262).toInt()))
                c3 = (map.getCase(returnCell(map, 144).toInt()))
                c4 = (map.getCase(returnCell(map, 48).toInt()))
            }
            9374, 9390, 9391, 9392, 9393, 9394, 9395 -> {
                c1 = (map.getCase(returnCell(map, 417).toInt()))
                c2 = (map.getCase(returnCell(map, 262).toInt()))
                c3 = (map.getCase(returnCell(map, 231).toInt()))
                c4 = (map.getCase(returnCell(map, 51).toInt()))
            }
        }

        if (c1 != null) {
            if (c1.isLoS()) sendOpen(perso, c1.id)
            else sendClose(perso, c1.id)
        }
        if (c2 != null) {
            if (c2.isLoS()) sendOpen(perso, c2.id)
            else sendClose(perso, c2.id)
        }
        if (c3 != null) {
            if (c3.isLoS()) sendOpen(perso, c3.id)
            else sendClose(perso, c3.id)
        }
        if (c4 != null) {
            if (c4.isLoS()) sendOpen(perso, c4.id)
            else sendClose(perso, c4.id)
        }
    }

    @JvmStatic
    fun returnCell(map: GameMap, cell: Int): Short {
        when (cell) {
            320 -> // Izquierda
                return 306
            262 -> {// Izquierda
                when (map.id.toInt()) {
                    9371, 9374, 9390, 9375, 9391, 9376, 9395, 9392, 9377, 9378, 9393, 9379, 9394 -> // alto
                        return 248
                    9373, 9385, 9386, 9388, 9389, 9387 ->
                        return 277
                }
            }
            274 -> // Derecha
                return 259
            231 -> // Derecha
                return 216
            216 -> // Derecha
                return 201
            144 -> // Derecha
                return 158
            51 -> // Alto
                return 65
            48 -> // Alto
                return 63
            36 -> // Alto
                return 50
            22 -> // Alto
                return 37
            442 -> // Bajo
                return 428
            417 -> // Bajo
                return 402
            414, 413 -> // Bajo
                return 399
        }
        return -1
    }

    private fun isOutside(cell: Int): Boolean {
        return outside != null && (cell == outside!!.id)
    }

    private fun isInside(cell: Int): Boolean {
        return inside != null && (cell == outside!!.id)
    }
}
