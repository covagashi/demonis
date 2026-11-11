package kernel;

import area.map.GameMap;
import area.map.entity.InteractiveObject;
import ch.qos.logback.classic.Logger;
import database.Database;
import entity.mount.Mount;
import event.EventManager;
import feature.FeatureRuntime;
import exchange.ExchangeClient;
import game.GameServer;
import game.scheduler.entity.WorldPub;
import game.scheduler.entity.WorldSave;
import game.world.World;
import org.slf4j.LoggerFactory;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.LinkedList;
import java.util.Locale;
import fight.cast

private val log = LoggerFactory.getLogger("kernel.Main")

class Main {

    private val runnables: MutableList<Runnable> = LinkedList()

    var mapAsBlocked = false
    var fightAsBlocked = false
    var tradeAsBlocked = false

    private val shutdownThread = Thread { this.closeServer() }

    @Throws(Exception::class)
    private fun start() {
        logger.info("You use " + System.getProperty("java.vendor") + " con la versión " + System.getProperty("java.version"))
        logger.debug("Inicio del servidor : " + SimpleDateFormat("dd/MM/yyyy - HH:mm:ss", Locale.FRANCE).format(Date()))
        logger.debug("Current timestamp ms : " + System.currentTimeMillis())
        logger.debug("Current timestamp ns : " + System.nanoTime())

        if (!Database.launchDatabase()) {
            logger.error("Error cuando el servidor intentó conectar con el servidor Mysql. Verifica tus credenciales.")
            return
        }

        Config.INSTANCE.isRunning = true
        if (!ExchangeClient.INSTANCE!!.start()) {
            stop("No se puede iniciar comunicación con el login", 3)
            return
        }

        // Upstream 1.14.8 (Main.java:64): un apagado durante la carga no sigue arrancando.
        if (!Config.INSTANCE.isRunning) return
        World.world.createWorld()
        if (!Config.INSTANCE.isRunning) return
        FeatureRuntime.initialize()
        ManagementControl.INSTANCE.initialize()
        if (!GameServer.INSTANCE.start()) {
            stop("No se puede iniciar el servidor de juego", 2)
            return
        }

        GameServer.INSTANCE.setState(1)
        game.GameMetrics.start()
        feature.telemetry.PlaySessions.recoverOpen()
        feature.donations.Donations.start()
        // Sprints 44 y 45: combate puntuado con fantasmas (LeagueHooks.starter y .snapshots) y liga mensual.
        feature.league.ghost.GhostFights.install()
        if (feature.league.League.start()) {
            feature.league.LeagueHooks.listener = feature.league.League
            feature.league.LeagueHooks.wings = feature.league.League
            feature.league.ghost.GhostFights.opponentInfo = feature.league.League::opponentInfo
        }
        logger.info("Server is ready ! Waiting for connection..\n")

        while (Config.INSTANCE.isRunning) {
            try {
                ManagementControl.INSTANCE.performPendingStop()
                WorldSave.updatable.update()
                GameMap.updatable.update()
                InteractiveObject.updatable.update()
                Mount.updatable.update()
                //WorldPlayerOption.updatable.update();
                WorldPub.updatable.update()
                EventManager.getInstance().update()
                FeatureRuntime.update()

                if (runnables.isNotEmpty()) {
                    for (runnable in LinkedList(runnables)) {
                        try {
                            if (runnable != null) {
                                runnable.run()
                                runnables.remove(runnable)
                            }
                        } catch (e: Exception) {
                            log.error("Error en start", e)
                        }
                    }
                }

                Thread.sleep(100)
            } catch (e: Exception) {
                log.error("Error en start", e)
            }
        }
    }

    private fun closeServer() {
        // Upstream 1.14.8 (Main.java:109): se publica el apagado antes de cerrar los sockets,
        // para que el exchange no reconecte, y solo se guarda si el game llegó a escuchar.
        val wasRunning = Config.INSTANCE.isRunning
        val saveWorld = wasRunning && GameServer.INSTANCE.isListening()
        Config.INSTANCE.isRunning = false
        if (wasRunning) GameServer.INSTANCE.setState(0)
        ExchangeClient.INSTANCE?.stop()
        ManagementControl.INSTANCE.shutdown()
        FeatureRuntime.shutdown()

        if (saveWorld) {
            GameServer.INSTANCE.kickAll(true)
            WorldSave.cast(0)
            if (!Config.INSTANCE.HEROIC) {
                Database.getDynamics().heroicMobsGroups.deleteAll()
                /*for (map in World.world.maps) {
                    map.mobGroups.values.filterNot { it.isFix }.forEach { Database.getDynamics().heroicMobsGroups.insert(map.id, it, null) }
                }*/
            }
            Database.getStatics().serverData.loggedZero()
        }
        GameServer.INSTANCE.stop()
        logger.info("El servidor ahora está cerrado.")
        ManagementControl.INSTANCE.recordStopped()
    }

    private fun closeServerForPlayers() {
        if (Config.INSTANCE.isRunning) {
            GameServer.INSTANCE.setState(0)
            Config.INSTANCE.isRunning = true
            GameServer.INSTANCE.kickAll(true)
            WorldSave.cast(0)
            Database.getStatics().serverData.loggedZero()
        }

        logger.info("El servidor ahora está cerrado para los jugadores.")
    }

    private fun openServerForPlayers() {
        if (Config.INSTANCE.isRunning) {
            GameServer.INSTANCE.setState(1)
            Config.INSTANCE.isRunning = true
            GameServer.INSTANCE.kickAll(true)
            WorldSave.cast(0)
        }

        logger.info("El servidor ahora está abierto para los jugadores.")
    }

    fun stop(reason: String) {
        stop(reason, 0)
    }

    fun stop(reason: String, exitCode: Int) {
        logger.error("Start closing server : {}", reason)
        Runtime.getRuntime().removeShutdownHook(shutdownThread)
        closeServer()
        System.exit(exitCode)
    }

    fun getRunnables(): MutableList<Runnable> {
        return runnables
    }

    companion object {
        @JvmField
        val INSTANCE = Main()

        private val logger = LoggerFactory.getLogger(Main::class.java) as Logger

        @JvmField
        var exchangeClient: ExchangeClient? = null

        @JvmStatic
        fun main(args: Array<String>) {
            Thread.setDefaultUncaughtExceptionHandler { t, e -> logger.error("Excepción no capturada en el hilo " + t.name, e) }
            // Upstream 1.14.8 (Main.java:39).
            if (!GameInstanceLock.acquire()) {
                logger.error("Otro game sigue arrancado o apagándose en esta instalación.")
                return
            }
            Runtime.getRuntime().addShutdownHook(INSTANCE.shutdownThread)
            INSTANCE.start()
        }

        @JvmStatic
        fun refreshTitle() {
            //if (Main.isRunning)
            //    Main.setTitle(Config.getInstance().NAME + " - Port : " + Main.gamePort + " | " + Main.key + " | " + Main.gameServer.getClients().size() + " Jugador(es)");
        }
    }
}
