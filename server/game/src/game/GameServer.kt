package game;

import java.util.concurrent.TimeUnit
import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import client.Account;
import client.Player;
import database.Database;
import exchange.ExchangeClient;
import game.scheduler.entity.WorldSave;
import game.world.World;
import kernel.Config;
import org.apache.mina.core.service.IoAcceptor;
import org.apache.mina.core.session.IdleStatus;
import org.apache.mina.filter.codec.ProtocolCodecFilter;
import org.apache.mina.filter.codec.textline.LineDelimiter;
import org.apache.mina.filter.codec.textline.TextLineCodecFactory;
import org.apache.mina.transport.socket.nio.NioSocketAcceptor;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Date;
import java.util.stream.Collectors;
import fight.cast

class GameServer private constructor() {

    private val acceptor: IoAcceptor
    private var status: Int = 0

    /** Conexiones abiertas (métrica `pippop_game_sessions`, sprint 41). */
    fun openSessions(): Int = acceptor.managedSessionCount

    init {
        val a = NioSocketAcceptor()
        // SO_REUSEADDR : permite re-bind inmediatamente después parada sin esperar que el puerto
        // sorte del TIME_WAIT (si no "Address already in use" sobria restart rápido).
        a.setReuseAddress(true)
        acceptor = a
        val line = TextLineCodecFactory(StandardCharsets.UTF_8, LineDelimiter.NUL, LineDelimiter("\n" + 0.toChar()))
        line.setDecoderMaxLineLength(16384)
        // La cabecera PROXY de la pasarela WebSocket se lee antes del codec (sprint 35).
        acceptor.filterChain.addLast("proxy", game.filter.ProxyProtocolFilter())
        acceptor.filterChain.addLast("codec", ProtocolCodecFilter(line))
        acceptor.sessionConfig.setIdleTime(IdleStatus.BOTH_IDLE, 60 * 10 /*10 Minutos*/)
        acceptor.handler = GameHandler()
    }

    fun start(): Boolean {
        if (acceptor.isActive) {
            log.warn("Error, ya iniciado pero se intentó lanzar de nuevo")
            return false
        }

        try {
            val listen = Config.INSTANCE.gameListen
            acceptor.bind(
                if (listen.isEmpty()) InetSocketAddress(Config.INSTANCE.gamePort)
                else InetSocketAddress(listen, Config.INSTANCE.gamePort)
            )
            log.info("Game server started on address : {}:{}", Config.INSTANCE.ip, Config.INSTANCE.gamePort)
            return true
        } catch (e: IOException) {
            log.error("Error al iniciar el servidor de juego", e)
            return false
        }
    }

    // Upstream 1.14.8 (GameServer.java:84).
    fun isListening(): Boolean = acceptor.isActive

    fun stop() {
        // Bug historique : la condition était inversée (`!acceptor.isActive()`) → le
        // cleanup  se hacía que cuando el acceptor no era actif. Resultado : el puerto
        // 5555 quedaba bound, IOException al próximo arranque "Address already in use".
        // Upstream 1.14.8 (GameServer.java:88): el guardado ya terminó antes; un procesador de
        // E/S caído no debe dejar la JVM viva para siempre cuando el puerto ya no escucha.
        if (acceptor.isActive) {
            val closing = acceptor.managedSessions.values.map { it.closeNow() }
            acceptor.isCloseOnDeactivation = false
            acceptor.unbind()
            val deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5)
            for (future in closing) {
                val remaining = TimeUnit.NANOSECONDS.toMillis(deadline - System.nanoTime())
                if (remaining <= 0 || !future.awaitUninterruptibly(remaining)) {
                    log.warn("Una sesión de red no se cerró dentro del plazo del apagado.")
                    break
                }
            }
        }
        acceptor.dispose(false)
        World.sendWebhookInformationsServeur("El servidor está apagado por mantenimiento")
        log.info("El servidor de juego se ha detenido.")
    }

    fun setState(state: Int) {
        this.status = state
        ExchangeClient.INSTANCE!!.send("SS$state")
    }

    fun getState(): Int {
        return this.status
    }

    fun closeServerForPlayers() {
        this.kickAll(false)
        WorldSave.cast(0)
        this.setState(0)
        Database.getStatics().serverData.loggedZero()
    }

    fun openServerForPlayers() {
        this.kickAll(false)
        WorldSave.cast(0)
        this.setState(1)
        Database.getStatics().serverData.loggedZero()
    }

    fun kickAll(kickGm: Boolean) {
        for (player in World.world.getOnlinePlayers()) {
            if (player != null && player.getGameClient() != null) {
                if (player.getGroupe()?.isPlayer() == false && kickGm)
                    continue
                Database.getStatics().playerData.update(player)
                player.send("M04")
                player.getGameClient().kick()
            }
        }

        for (client in waitingClients) {
            if (client.gameClient != null) {
                client.gameClient!!.kick()
            }
        }
    }

    companion object {
        @JvmField
        var MAX_PLAYERS: Short = 700

        @JvmField
        var INSTANCE: GameServer = GameServer()

        private val waitingClients: ArrayList<Account> = ArrayList()
        private val log: Logger = LoggerFactory.getLogger(GameServer::class.java) as Logger

        // static {

        //}

        @JvmStatic
        fun getServerTime(): String {
            return "BT" + (Date().time + 3600000 * 2)
        }

        @JvmStatic
        fun getClients(): List<GameClient> {
            return INSTANCE.acceptor.managedSessions.values.stream()
                    .filter { session -> session.getAttribute("client") != null }
                    .map { session -> session.getAttribute("client") as GameClient }
                    .collect(Collectors.toList())
        }

        @JvmStatic
        fun getPlayersNumberByIp(): Int {
            return getClients().stream().filter { client -> client != null && client.getAccount() != null }
                    .map { client -> client.getAccount().currentIp }
                    .distinct().count().toInt()
        }

        @JvmStatic
        fun getAndDeleteWaitingAccount(id: Int): Account? {
            val it = waitingClients.listIterator()
            while (it.hasNext()) {
                val account = it.next()
                if (account.id == id) {
                    it.remove()
                    return account
                }
            }
            return null
        }

        @JvmStatic
        fun addWaitingAccount(account: Account) {
            if (!waitingClients.contains(account)) waitingClients.add(account)
        }

        @JvmStatic
        fun a(err: String) {
            log.warn("Unexpected behaviour detected : $err")
        }
    }
}
