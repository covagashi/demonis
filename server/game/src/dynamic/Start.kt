package dynamic

import area.map.GameMap
import client.Player
import common.PathFinding
import common.SocketManager
import entity.npc.Npc
import game.world.World

import java.util.HashMap
import client.teleport
import client.learnSpell
import client.setSpellsPlace
import client.unlearnSpell

class Start(player: Player) {

    private var player: Player? = null
    private var helper: Npc? = null
    @JvmField
    var leave = false
    private var map: GameMap? = null
    private val mapUse = HashMap<Int, GameMap>()
    private var thread: Thread

    init {
        this.player = player
        this.player!!.start = this
        this.thread = Thread(starting())
        this.thread.start()
        Thread(verifyIsOnline()).start()
    }

    private inner class verifyIsOnline : Runnable {
        override fun run() {
            while (player!!.isOnline)
                try {
                    Thread.sleep(250)
                } catch (ignored: Exception) {
                }

            player = null
            helper = null
            map = null
            mapUse.clear()
            thread.interrupt()
            thread.stop()
        }
    }

    private inner class starting : Runnable {
        override fun run() {
            /* ARRANQUE : Construcción de el nvironement **/
            try {
                mapUse[1] = World.world.getMap(6824.toShort())!!.mapCopyIdentic
                mapUse[2] = World.world.getMap(6826.toShort())!!.mapCopyIdentic
                mapUse[3] = World.world.getMap(6828.toShort())!!.mapCopyIdentic

                mapUse[1]!!.getCase(329)!!.addOnCellStopAction(999, "192", "-1", mapUse[2])
                mapUse[1]!!.getCase(325)!!.addOnCellStopAction(999, "224", "-1", World.world.getMap(1863.toShort()))
                mapUse[3]!!.getCase(192)!!.addOnCellStopAction(999, "389", "-1", World.world.getMap(6829.toShort()))

                /* MAPA 1 : Talk & Walk to arranque Pelea **/
                try {
                    Thread.sleep(2000)
                } catch (ignored: InterruptedException) {
                }
                map = mapUse[1]
                helper = map!!.addNpc(15020, 179, 3)
                player!!.setSpellsPlace(false)
                player!!.unlearnSpell(661)
                player!!.teleport(map!!, 224)
                player!!.blockMovement = true
                SocketManager.GAME_SEND_ADD_NPC(player!!, helper!!)
                try {
                    Thread.sleep(5000)
                } catch (ignored: InterruptedException) {
                }
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Guardián de Amakna", "Bienvenido, " + player!!.name + ". Soy el guardián de Amakna.")
                try {
                    Thread.sleep(4000)
                } catch (ignored: InterruptedException) {
                }
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Gardien Amakna", "Voy a proponerte que hagas una elección...")
                try {
                    Thread.sleep(4000)
                } catch (ignored: InterruptedException) {
                }
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Gardien Amakna", "Si deseas que te ayudemos a dar tus primeros pasos en este mundo...")
                try {
                    Thread.sleep(4000)
                } catch (ignored: InterruptedException) {
                }
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Gardien Amakna", "... reúnete con mi amigo en la sala siguiente, debe estar esperándote...")
                try {
                    Thread.sleep(4000)
                } catch (ignored: InterruptedException) {
                }
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Gardien Amakna", "... para ello, pisa este círculo de transferencia.")
                player!!.send("Gf-1|329")
                try {
                    Thread.sleep(4000)
                } catch (ignored: InterruptedException) {
                }
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Gardien Amakna", "Si no, si deseas descubrir el mundo por ti mismo, pisa el otro círculo.")
                player!!.send("Gf-1|325")
                try {
                    Thread.sleep(4000)
                } catch (ignored: InterruptedException) {
                }
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Gardien Amakna", "... reúnete con mi amigo en la sala siguiente, debe estar esperándote...")
                player!!.blockMovement = false
                try {
                    Thread.sleep(3000)
                } catch (ignored: InterruptedException) {
                }

                var trying = 0
                while (player!!.curMap!!.id.toInt() == 6824 && !leave) {
                    try {
                        Thread.sleep(2000)
                    } catch (ignored: InterruptedException) {
                    }
                    if (trying % 10 == 1)
                        SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Gardien Amakna", "Tienes que pisar uno de los dos círculos de transferencia para pasar a la siguiente.")
                    trying++
                }

                if (leave) {
                    SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Gardien Amakna", "Si estás seguro de no querer ninguna ayuda, haz clic de nuevo en el círculo.")
                    try {
                        Thread.sleep(3000)
                    } catch (ignored: InterruptedException) {
                    }
                    SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Gardien Amakna", "Bonne chance !")
                    player = null
                    helper = null
                    map = null
                    mapUse.clear()
                    thread.interrupt()
                    thread.stop()
                    return
                }

                map!!.RemoveNpc(helper!!.id)
                map = mapUse[2]
                helper = map!!.addNpc(50000, 210, 3)
                SocketManager.GAME_SEND_ADD_NPC_TO_MAP(map!!, helper!!)

                trying = 0
                while (player!!.curMap!!.id.toInt() == 6824) {
                    try {
                        Thread.sleep(250)
                    } catch (ignored: InterruptedException) {
                    }
                    if (trying % 80 == 1)
                        SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Gardien Amakna", "Tienes que pisar uno de los dos círculos de transferencia para pasar a la siguiente.")
                    trying++
                }

                SocketManager.GAME_SEND_ADD_NPC_TO_MAP(map!!, helper!!)
                player!!.blockMovement = true

                try {
                    Thread.sleep(3000)
                } catch (ignored: InterruptedException) {
                }
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Ganymede", "¡Acércate a la luz para que vea qué guerrero eres!")
                try {
                    Thread.sleep(2000)
                } catch (ignored: InterruptedException) {
                }

                var pathstr: String?
                try {
                    pathstr = PathFinding.getShortestStringPathBetween(map!!, player!!.curCell!!.id, 238, 0)
                } catch (e: Exception) {
                    return
                }
                if (pathstr == null)
                    return
                SocketManager.GAME_SEND_GA_PACKET(player!!.gameClient, "0", "1", player!!.id.toString(), pathstr)

                player!!.curCell!!.removePlayer(player!!)
                player!!.curCell = map!!.getCase(238)
                map!!.addPlayer(player!!)
                try {
                    Thread.sleep(3000)
                } catch (ignored: InterruptedException) {
                }
                player!!._orientation = 7
                SocketManager.GAME_SEND_eD_PACKET_TO_MAP(map!!, player!!.id.toLong(), 7)

                try {
                    Thread.sleep(1000)
                } catch (ignored: InterruptedException) {
                }
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Ganymede", "Bien, veamos ahora cómo lanzar un hechizo.")
                try {
                    Thread.sleep(4000)
                } catch (ignored: InterruptedException) {
                }
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Ganymede", "Para que te ejercites, te presto mi hechizo de entrenamiento.")
                try {
                    Thread.sleep(1500)
                } catch (ignored: InterruptedException) {
                }
                player!!.learnSpell(661, 1, 'b')
                player!!.blockMovement = false
                try {
                    Thread.sleep(2500)
                } catch (ignored: InterruptedException) {
                }

                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Ganymede", "Tomemos a nuestro amigo el espantapájaros ...")
                try {
                    Thread.sleep(500)
                } catch (ignored: InterruptedException) {
                }
                map!!.spawnGroupOnCommand(224, "1003,1,1;", false)
                SocketManager.GAME_SEND_MAP_MOBS_GMS_PACKETS_TO_MAP(map!!, player!!)


                try {
                    Thread.sleep(2500)
                } catch (ignored: InterruptedException) {
                }
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Ganymede", "... ¡Ataca al espantapájaros!")
                try {
                    Thread.sleep(3000)
                } catch (ignored: InterruptedException) {
                }

                var say = false
                while (map!!.mobGroups.size > 0) {
                    if (!say)
                        SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(map!!, "", -1, "Ganymede", "Para entrar en combate, haz clic en el espantapájaros.")
                    try {
                        Thread.sleep(1000)
                    } catch (ignored: InterruptedException) {
                    }
                    say = true
                }

                say = true
                while (player!!.fight != null && say) {
                    if (player!!.fight!!.isBegin())
                        say = false
                    try {
                        Thread.sleep(2000)
                    } catch (ignored: InterruptedException) {
                    }
                }

                try {
                    Thread.sleep(1000)
                } catch (ignored: InterruptedException) {
                }
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "#", helper!!.id, "Ganymede", "Veamos qué da este pequeño hechizo ...")
                try {
                    Thread.sleep(3000)
                } catch (ignored: InterruptedException) {
                }
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "#", helper!!.id, "Ganymede", "Para ello haz clic en el hechizo que te he dado.")

                while (player!!.fight != null)
                    try {
                        Thread.sleep(1500)
                    } catch (ignored: InterruptedException) {
                    }

                player!!.blockMovement = true

                try {
                    Thread.sleep(5000)
                } catch (ignored: InterruptedException) {
                }
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Ganymede", "Ya estás listo para hacer tu primer combate.")
                try {
                    Thread.sleep(3000)
                } catch (ignored: InterruptedException) {
                }
                player!!.unlearnSpell(661)
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Ganymede", "Voy pues a recuperar mi hechizo de entrenamiento.")
                try {
                    Thread.sleep(3000)
                } catch (ignored: InterruptedException) {
                }
                mapUse[2]!!.getCase(177)!!.addOnCellStopAction(999, "388", "-1", mapUse[3])
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Ganymede", "Sígueme a la siguiente sala, tendrás 3 nuevos hechizos.")
                try {
                    Thread.sleep(2000)
                } catch (ignored: InterruptedException) {
                }
                player!!.blockMovement = false

                try {
                    pathstr = PathFinding.getShortestStringPathBetween(map!!, helper!!.cellId, 177, 0)
                } catch (e: Exception) {
                    return
                }

                if (pathstr == null) return
                SocketManager.GAME_SEND_GA_PACKET(player!!.gameClient, "0", "1", helper!!.id.toString(), pathstr)
                try {
                    Thread.sleep(2000)
                } catch (ignored: InterruptedException) {
                }

                map!!.RemoveNpc(helper!!.id)
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(map!!, helper!!.id.toLong())

                map = mapUse[3]
                map!!.addNpc(50001, 299, 1)
                map!!.spawnGroupOnCommand(311, "432,1,1;", false)

                while (!map!!.players.contains(player!!))
                    try {
                        Thread.sleep(250)
                    } catch (ignored: InterruptedException) {
                    }

                SocketManager.GAME_SEND_MAP_MOBS_GMS_PACKETS_TO_MAP(map!!, player!!)
                player!!.blockMovement = true
                try {
                    Thread.sleep(3000)
                } catch (ignored: InterruptedException) {
                }
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Ganymede", "Bien, ya sabes cómo luchar contra un enemigo.")
                try {
                    Thread.sleep(3000)
                } catch (ignored: InterruptedException) {
                }
                player!!.setSpellsPlace(true)
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Ganymede", "Te acabo de dar tus tres primeros hechizos.")
                try {
                    Thread.sleep(3000)
                } catch (ignored: InterruptedException) {
                }
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Ganymede", "Úsalos para combatir a la Arakne que se encuentra en esta sala.")
                try {
                    Thread.sleep(3000)
                } catch (ignored: InterruptedException) {
                }
                SocketManager.GAME_SEND_cMK_PACKET(player!!, "", helper!!.id, "Ganymede", "Si consigues vencerla, ganarás un nivel. Vuelve a verme en cuanto seas nivel 2.")
                player!!.blockMovement = false
                thread.interrupt()
            } catch (ignored: Exception) {
            }
        }
    }
}
