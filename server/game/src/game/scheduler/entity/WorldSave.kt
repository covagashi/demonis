package game.scheduler.entity;

import client.Player;
import common.SocketManager;
import database.Database;
import entity.Prism;
import game.GameServer;
import game.scheduler.Updatable;
import game.world.World;
import kernel.Config;
import `object`.GameObject;

import java.util.ArrayList;
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("game.scheduler.entity.WorldSave")

class WorldSave private constructor(wait: Int) : Updatable(wait) {

    override fun update() {
        if (this.verify())
            if (!Config.INSTANCE.isSaving) {
                val newThread = Thread { cast(1) }
                newThread.name = WorldSave::class.java.name
                newThread.isDaemon = true
                thread = newThread
                newThread.start()
            }
    }

    override fun get(): GameObject? {
        return null
    }

    companion object {
        @JvmField
        val updatable: Updatable = WorldSave(1800000)

        private var thread: Thread? = null

        @JvmStatic
        @Synchronized
        fun cast(trys: Int) {
            if (trys != 0) GameServer.INSTANCE.setState(2)


            try {
                World.world.logger.debug("Iniciando el guardado del mundo..")
                SocketManager.GAME_SEND_Im_PACKET_TO_ALL("1164;")
                Config.INSTANCE.isSaving = true

                /** Guardar of data **/
                World.world.logger.info("-> of accounts.")

                World.world.getAccounts().stream().filter { account -> account != null }.forEach { account -> Database.getStatics().accountData.update(account!!) }
                World.world.logger.info("-> of players.")
                World.world.logger.info("-> of members of guilds.")
                World.world.getPlayers().stream().filter { player -> player != null }.filter { player -> player!!.isOnline }.forEach { player ->
                    Database.getStatics().playerData.update(player!!)
                    if (player.getGuildMember() != null)
                        Database.getDynamics().guildMemberData.update(player)
                }
                World.world.logger.info("-> of prisms.")
                for (prism in World.world.getPrisms().values)
                    if (World.world.getMap(prism.map)!!.getSubArea()!!.prismId != prism.id)
                        Database.getDynamics().prismData.delete(prism.id)
                    else
                        Database.getDynamics().prismData.update(prism)
                World.world.logger.info("-> of guilds.")
                World.world.getGuilds().values.forEach { guild -> Database.getStatics().guildData.update(guild) }
                World.world.logger.info("-> of collectors.")
                World.world.getCollectors().values.stream().filter { collector -> collector.inFight.toInt() <= 0 }.forEach { collector -> Database.getDynamics().collectorData.update(collector) }
                World.world.logger.info("-> of houses.")
                World.world.getHouses().values.stream().filter { house -> house.ownerId > 0 }.forEach { house -> Database.getDynamics().houseData.update(house) }
                World.world.logger.info("-> of trunks.")
                World.world.getTrunks().values.forEach { trunk -> Database.getDynamics().trunkData.update(trunk) }
                World.world.logger.info("-> of parks.")
                World.world.getMountparks().values.stream().filter { mp -> mp.owner > 0 || mp.owner == -1 }.forEach { mp -> Database.getDynamics().mountParkData.update(mp) }
                World.world.logger.info("-> of mounts.")
                World.world.getMounts().values.forEach { mount -> Database.getStatics().mountData.update(mount) }
                World.world.logger.info("-> of areas.")
                World.world.getAreas().values.forEach { area -> Database.getDynamics().areaData.update(area) }
                World.world.getSubAreas().values.forEach { subArea -> Database.getDynamics().subAreaData.update(subArea) }
                World.world.logger.info("-> of objects.")
                try {
                    for (`object` in ArrayList(World.world.getGameObjects())) {
                        if (`object` == null) continue
                        if (`object`.modification == 0.toByte())
                            Database.getStatics().objectData.insert(`object`)
                        else if (`object`.modification == 1.toByte())
                            Database.getStatics().objectData.update(`object`)
                        `object`.modification = (-1).toByte()
                    }
                } catch (e: Exception) {
                    throw IllegalStateException("Object save failed", e)
                }

                /*World.world.logger.info("-> of group-monsters.");
                if(Config.INSTANCE.getHEROIC) {
                    for (GameMap map : World.world.getMaps())
                        map.getMobGroups().values().stream()
                                .filter(group -> !group.getObjects().isEmpty())
                                .forEach(group -> Database.getDynamics().heroicMobsGroups!!.update(map.getId(), group));
                    Database.getDynamics().heroicMobsGroups!!.updateFix();
                }*/
                /** fin guardar of data **/

                World.world.logger.debug("¡El guardado se ha realizado correctamente!")
                SocketManager.GAME_SEND_Im_PACKET_TO_ALL("1165;")
            } catch (exception: Exception) {
                log.error("Error en cast", exception)
                World.world.logger.error("Error al intentar guardar el mundo : " + exception.message)
                if (trys > 0 && trys < 10) {
                    World.world.logger.error("Fail of the save, num of try : " + (trys + 1) + ".")
                    cast(trys + 1)
                    return
                }
                throw IllegalStateException("Guardado del mundo fallido; apagado no confirmado", exception)
            } finally {
                Config.INSTANCE.isSaving = false
            }

            if (trys != 0) GameServer.INSTANCE.setState(1)

            if (thread != null) {
                /*World.world.getMaps().stream().filter(map -> map != null && map.getMobGroups() != null)
                        .forEach(map -> map.getMobGroups().values()
                                .stream().filter(group -> group != null).forEach(Monster.MobGroup::addStarBonus));*/
                val copy = thread
                thread = null
                copy?.interrupt()
            }
        }
    }
}
