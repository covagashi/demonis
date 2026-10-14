/*
Versión: 1.8.54
Author: Demonis contributor
Script/File: Gladiatrool.java
Descripción: Respawn acotado y atomique de mapas publiques de el arena.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / mapas partagées / ningún estado de ejecuta en el générateur.
*/
package area.map.labyrinth

import feature.gladiatrool.GladiaRuntime
import game.world.World
import util.TimerWaiter
import java.util.concurrent.TimeUnit
import java.util.logging.Level
import java.util.logging.Logger

object Gladiatrool {
    private val LOG = Logger.getLogger("DemonisGladiatrool")

    @JvmStatic
    fun initialize() {
        var i: Short = 15000
        while (i < 15080) {
            spawnGroupGladiatrool(i)
            i = (i + 8).toShort()
        }
    }

    @JvmStatic
    fun respawn(map: Short) {
        TimerWaiter.addNext(Runnable { spawnGroupGladiatrool(map) }, 5, TimeUnit.SECONDS)
    }

    @JvmStatic
    fun spawnGroupGladiatrool(mapId: Short) {
        if (mapId < 15000 || mapId >= 15080 || (mapId - 15000) % 8 != 0) return
        val map = World.world.getMap(mapId)
        if (map == null) {
            LOG.warning("Gladiatrool : mapa ausente $mapId")
            return
        }
        synchronized(map) {
            if (map.mobGroups.isNotEmpty()) return
            try {
                val data = GladiaRuntime.group((mapId - 15000) / 8 + 1, World.world.getMonstres())
                if (data == null) {
                    LOG.warning("Gladiatrool : pool insuficiente en $mapId, ningún grupo publicado")
                    return
                }
                val group = map.spawnGroupGladiatrool(data)
                if (group == null || group.mobs.size != 4) LOG.warning("Gladiatrool : grupo rechazado en $mapId")
            } catch (e: RuntimeException) {
                LOG.log(Level.WARNING, "Gladiatrool : generación interrumpida sin recursión en $mapId", e)
            }
        }
    }
}
