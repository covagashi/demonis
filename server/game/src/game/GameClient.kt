/*
Versión: 1.0.83
Author: Demonis contributor
Script/File: GameClient.java
Descripción: Procesa los paquetes Game, cuyos déplacements y el disparo manual securizado de combates contre los grupos de monstruos.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package game
import area.map.GameCase
import area.map.GameMap
import area.map.entity.*
import client.Account
import client.Player
import client.other.Party
import client.other.Stats
import command.CommandAdmin
import command.CommandPlayer
import command.administration.AdminUser
import common.Formulas
import common.PathFinding
import common.SocketManager
import database.Database
import entity.Collector
import entity.Prism
import entity.exchange.CraftSecure
import entity.exchange.Exchange
import entity.exchange.PlayerExchange
import entity.monster.Monster
import entity.mount.Mount
import entity.npc.Npc
import entity.npc.NpcAnswer
import entity.npc.NpcDialogueProtocol
import entity.npc.NpcQuestion
import entity.npc.NpcTemplate
import entity.pet.Pet
import entity.pet.PetEntry
import event.EventManager
import event.type.Event
import feature.dualclass.DualClassManager
import feature.modernclass.ModernClassRegistry
import feature.navigation.AutopilotManager
import feature.navigation.WorldNavigation
import fight.Fight
import fight.Fighter
import fight.spells.Effect
import fight.spells.EffectConstant
import fight.spells.SpellGrade
import game.action.ExchangeAction
import game.action.GameAction
import game.world.World
import game.world.World.Couple
import guild.Guild
import guild.GuildMember
import hdv.Hdv
import hdv.HdvEntry
import hdv.HdvLine
import job.Job
import job.DemonisJobs
import job.JobAction
import job.JobConstant
import job.JobStat
import job.maging.BreakingObject
import job.maging.Rune
import kernel.Config
import kernel.Constant
import kernel.Logging
import kernel.Main
import `object`.GameObject
import `object`.ObjectTemplate
import `object`.entity.Fragment
import `object`.entity.SoulStone
import org.apache.commons.lang3.ArrayUtils
import org.apache.mina.core.session.IoSession
import org.slf4j.LoggerFactory
import other.Action
import other.Dopeul
import other.QuickSets
import other.Titre
import quest.Quest
import quest.QuestPlayer
import quest.QuestStep
import util.NameGenerator
import util.TimerWaiter
import util.lang.Lang
import java.net.InetSocketAddress
import java.text.DecimalFormat
import java.text.NumberFormat
import java.util.*
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

class GameClient {
    companion object {
    @JvmField val POLICY_FILE = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>" +
            "<cross-domain-policy>" +
                "<site-control permitted-cross-domain-policies=\"all\"/>" +
                "<allow-access-from domain=\"*\" to-ports=\"*\" secure=\"false\"/>" +
                "<allow-http-request-headers-from domain=\"*\" headers=\"*\" secure=\"false\"/>" +
            "</cross-domain-policy>"

    const val MANUAL_MONSTER_TARGET_TTL_MS: Long = 15000L

    const val ENTITY_REQUEST_THROTTLE_MS: Long = 800

    /**
     * Construye los destinos del Ctrl + doble-clic sin imposer de ID de mapa.
     *
     * Una coordonnee ausente nunca debe enviar hacia una otro coordonnee.
     * Los variantes exterieures pasan antes de los interieurs al mismo emplazamiento.
     */
    @JvmStatic
    fun getDirectTeleportCandidates(mapX: Int, mapY: Int): MutableList<GameMap> {
        var candidates: LinkedHashMap<Short, GameMap> = LinkedHashMap()
        var exact = World.world.getMapByPosInArray(mapX, mapY)
        if (exact != null)
            for (map in exact)
                if (map != null)
                    candidates.put(map.getId(), map)
        var ordered: ArrayList<GameMap> = ArrayList(candidates.values)
        ordered.sortWith(Comparator { left, right ->
            var leftPriority = if (left.getOutDoor() == 1) 0 else 1
            var rightPriority = if (right.getOutDoor() == 1) 0 else 1
            if (leftPriority != rightPriority) java.lang.Integer.compare(leftPriority, rightPriority)
            else java.lang.Short.compare(left.getId(), right.getId())
        })
        return ordered
    }

    @JvmStatic
    fun leaveExchange(player: Player) {
        var exchangeAction = player!!.getExchangeAction()
        if (exchangeAction == null)
            return

        when (exchangeAction.type) {
            ExchangeAction.TRADING_WITH_PLAYER -> {
                if(exchangeAction!!.value is Int) {
                    var target = World.world.getPlayer((exchangeAction!!.value as Int))
                    if(target != null && target.getExchangeAction() != null && target.getExchangeAction().type == ExchangeAction.TRADING_WITH_PLAYER) {
                        target.send("EV")
                        target.setExchangeAction(null)
                    }
                } else {
                    ((exchangeAction.value as PlayerExchange)).cancel()
                }
            }
            ExchangeAction.TRADING_WITH_NPC_PETS -> {
                ((exchangeAction.value as PlayerExchange.NpcExchangePets)).cancel()
            }
            ExchangeAction.TRADING_WITH_NPC_EXCHANGE -> {
                ((exchangeAction.value as PlayerExchange.NpcExchange)).cancel()
            }
            ExchangeAction.TRADING_WITH_NPC_SELL_STUFF -> {
                ((exchangeAction.value as PlayerExchange.NpcExchangeSellItem)).cancel()
            }
            ExchangeAction.TRADING_WITH_NPC_BREAK -> {
                ((exchangeAction.value as PlayerExchange.NpcBreakItem)).cancel()
            }
            ExchangeAction.CRAFTING_SECURE_WITH -> {
                if(exchangeAction!!.value is Int) {
                    var target = World.world.getPlayer((exchangeAction!!.value as Int))
                    if(target != null && target.getExchangeAction() != null && target.getExchangeAction().type == ExchangeAction.CRAFTING_SECURE_WITH) {
                        target.send("EV")
                        target.setExchangeAction(null)
                    }
                } else {
                    ((exchangeAction.value as CraftSecure)).cancel()
                }
            }
            ExchangeAction.CRAFTING -> {
                player!!.setDoAction(false)
                ((exchangeAction.value as JobAction)).resetCraft()
                // The native workshop sets away se entrada. Release only its own
                // busy state on EV; transactional persistence fences are untouched.
                player!!.setCurJobAction(null)
                player!!.setAway(false)
                player!!.send("EV")
                player!!.send("EV")
            }
            ExchangeAction.BREAKING_OBJECTS -> {
                ((exchangeAction.value as BreakingObject)).isStop = true
                player!!.send("EV")
            }
            ExchangeAction.TRADING_WITH_BOUTIQUE, ExchangeAction.TRADING_WITH_NPC, ExchangeAction.IN_MOUNT -> {
                player!!.send("EV")
            }
            ExchangeAction.IN_MOUNTPARK -> {
                player!!.send("EV")
                var objects: ArrayList<GameObject> = ArrayList()
                for (`object` in player!!.getItems().values) {
                    var mount = World.world.getMountById(- `object`.getStats().getEffect(995))
                    if(mount == null && `object`.getTemplate().getType() == Constant.ITEM_TYPE_CERTIF_MONTURE)
                        objects.add(`object`)
                }
                for (`object` in objects)
                    player!!.removeItem(`object`.getGuid(), `object`.getQuantity(), true, true)
            }
            ExchangeAction.IN_TRUNK -> {
                ((exchangeAction.value as Trunk)).player = null
                player!!.send("EV")
            }
            ExchangeAction.TRADING_WITH_COLLECTOR -> {
                var collector = World.world.getCollector((exchangeAction!!.value as Int))
                if (collector == null) return
                for (loc in World.world.getGuild(collector.guildId).getPlayers()) {
                    if (loc != null && loc.isOnline()) {
                        SocketManager.GAME_SEND_gITM_PACKET(loc, entity.Collector.parseToGuild(loc.getGuild()!!.id))
                        var str = ""
                        str += "G" + collector.getFullName()
                        str += "|.|" + World.world.getMap(collector.map)!!.getX() + "|" + World.world.getMap(collector.map)!!.getY() + "|"
                        str += player!!.getName() + "|" + (collector.xp)
                        if (!collector.getLogObjects().equals("")) str += collector.getLogObjects()
                        SocketManager.GAME_SEND_gT_PACKET(loc, str)
                    }
                }
                player!!.getGuildMember()!!.giveXpToGuild(collector.xp)
                player!!.getCurMap().RemoveNpc(collector.id)
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(player!!.getCurMap(), (collector.id).toLong())
                collector.reloadTimer()
                collector.delCollector(collector.id)
                player!!.send("EV")
                Database.getDynamics().collectorData!!.delete(collector.id)
            }
            else -> {
                player!!.setLivreArtisant(false)
                player!!.send("EV")
            }
        }


        player!!.setExchangeAction(null)
        Database.getStatics().playerData!!.update(player)
    }
    }

    private var session: IoSession? = null
    private var account: Account? = null
    internal var player: Player? = null
    private var walk = false
    @JvmField var logger: org.slf4j.Logger? = null
    private var adminUser: AdminUser? = null
    private var actions: MutableMap<Int, GameAction> = HashMap()
    private var nextActionSequence = 0
    private var interruptedAutopilotMovementActions: MutableSet<Int> = HashSet()
    private var pendingManualMonsterGroupId = Int.MIN_VALUE
    private var pendingManualMonsterMapId = Int.MIN_VALUE
    private var pendingManualMonsterTargetAt = 0L
    private var currentDialogQuestionId = -1
    private var heroQuestClient = false
    @JvmField var timeLastTradeMsg = 0L
    @JvmField var timeLastRecrutmentMsg = 0L
    @JvmField var timeLastAlignMsg = 0L
    @JvmField var timeLastChatMsg = 0L
    @JvmField var timeLastIncarnamMsg = 0L
    @JvmField var timeLastTaverne = 0L
    @JvmField var lastPacketTime = 0L
    @JvmField var action = 0L
    @JvmField var depla = 0L
    @JvmField var readyDup = 0L
    internal var language = Lang.ENGLISH
    private var preparedKeys: String? = null
    private var lastEntityRequestTime = 0L
    private var lastEntityRequestMapId = Int.MIN_VALUE
    private var hdvBrowseCategory = 0

    constructor(session: IoSession) {
        this.session = session
        this.session!!.write(POLICY_FILE)
        this.session!!.write("HG")
        var IP = ((this.getSession().getRemoteAddress() as InetSocketAddress)).getAddress().getHostAddress()
        logger = LoggerFactory.getLogger(IP)
    }

    fun isHeroQuestClient(): Boolean { return heroQuestClient; }

    fun getSession(): IoSession {
        return game.world.World.uncheckedCast(session)
    }

    fun getPlayer(): Player {
        return game.world.World.uncheckedCast(this.player)
    }

    fun getAccount(): Account {
        return game.world.World.uncheckedCast(this.account)
    }

    fun getLanguage(): Byte {
        return (language).toByte()
    }

    fun trackDialogQuestion(payload: String) {
        this.currentDialogQuestionId = NpcDialogueProtocol.getQuestionId(payload)
    }

    fun clearDialogQuestion() {
        this.currentDialogQuestionId = -1
    }

    fun getPreparedKeys(): String {
        return preparedKeys!!
    }

    fun parsePacket(packet: String) {
        this.lastPacketTime = System.currentTimeMillis()
        if (packet.isEmpty()) {
            return
        }

        if (packet.equals("<policy-file-request/>", ignoreCase = true)) {
            this.session!!.write(POLICY_FILE)
            this.session!!.closeOnFlush()
            return
        }

        if (packet.equals("ping", ignoreCase = true)) {
            SocketManager.GAME_SEND_PONG(this)
            return
        }
        if (packet.equals("qping", ignoreCase = true)) {
            SocketManager.GAME_SEND_QPONG(this)
            return
        }
        if (packet.length > 4 && packet.substring(0, 5).equals("rpong", ignoreCase = true)) {
            return
        }

        if(feature.gladiatrool.GladiaRuntime.awaitingConfirmation(this.player)) {
            if(packet.equals("YGA|view"))feature.gladiatrool.GladiaProtocol.receive(this.player,packet)
            else { this.player!!.send("BN"); }
            return
        }

        if(Config.INSTANCE.AUTO_EVENT) {
            var manager = EventManager.getInstance()
            if(manager.state == EventManager.State.STARTED) {
                var event = manager.getCurrentEvent()
                try {
                    if (event != null && event.onReceivePacket(manager, this.player!!, packet)) {
                        return
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                    player!!.sendMessage("Se ha producido un error durante una acción relacionada con el evento.")
                }
            }
        }

        when (packet[0]) {
            'A' -> {
                parseAccountPacket(packet)
            }
            'B' -> {
                parseBasicsPacket(packet)
            }
            'C' -> {
                parseConquestPacket(packet)
            }
            'c' -> {
                parseChanelPacket(packet)
            }
            'D' -> {
                parseDialogPacket(packet)
            }
            'd' -> {
                parseDocumentPacket(packet)
            }
            'E' -> {
                parseExchangePacket(packet)
            }
            'e' -> {
                parseEnvironementPacket(packet)
            }
            'F' -> {
                parseFrienDDacket(packet)
            }
            'f' -> {
                parseFightPacket(packet)
            }
            'G' -> {
                parseGamePacket(packet)
            }
            'g' -> {
                parseGuildPacket(packet)
            }
            'h' -> {
                parseHousePacket(packet)
            }
            'i' -> {
                parseEnemyPacket(packet)
            }
            'J' -> {
                parseJobOption(packet)
            }
            'K' -> {
                parseHouseKodePacket(packet)
            }
            'O' -> {
                parseObjectPacket(packet)
            }
            'P' -> {
                parseGroupPacket(packet)
            }
            'R' -> {
                parseMountPacket(packet)
            }
            'Q' -> {
                parseQuestData(packet)
            }
            'S' -> {
                parseSpellPacket(packet)
            }
            'T' -> {
                parseFoireTroll(packet)
            }
            'W' -> {
                parseWaypointPacket(packet)
            }
            'Y' -> {
                parseDemonisClientPacket(packet)
            }
            'w' -> {
                parsePanel(packet)
            }
            'X', 'Z' -> {
                try{
                    parseMapPacket(packet)
                }
                catch (e: Exception)  {
                    e.printStackTrace()
                    println("ERROR : " + this.player!!.getName() + " : " + this!!.player!!.getAccount().currentIp + " : " + packet + " " + e.toString())
                }
            }
            'x' -> {
                parseNativeRapidStuff(packet)
            }
            'k' -> {
                parseKolizeumPacket(packet)
            }
            'z' -> {
                parseZonePacket(packet)
            }
            'I', 'H' -> {
                // 1.43.7 : "HS" = pide de switch personaje (askCharacterSwitchTicket).
                // Se guarda el personaje y se expulsa el cliente — él deberá repasser por el login.
                if (packet.length >= 2 && packet[1] == 'S') {
                    handleCharacterSwitch()
                }
            }
            'p' -> {
                if (packet.equals("ping", ignoreCase = true)) SocketManager.GAME_SEND_PONG(this)
            }
            'q' -> {
                if (packet.equals("qping", ignoreCase = true)) SocketManager.GAME_SEND_QPONG(this)
            }
            'r' -> {
            }
            else -> {
                if(this.player != null)
                    if(this.player!!.isChangeName())
                        this.changeName(packet)
            }
        }
    }

    /**
     * Paquetes cliente privés Demonis.
     *
     * YAC : anulación manual de un Autopilot durante una funciona.
     * YAM|groupId : grupo de monstruos explícitamente ciblé por la commande Atacar del cliente.
     * YAP|x|y : Autopilot hacia los coordenadas choisies sobria la minimap / mapa del mundo.
     * YED|dirección : navigation por clic sobria un borde transparent del battlefield.
     * YEQ : pide de salidas de borde réellement accessibles en el mapa corriente.
     * YDQ : pide de estado de la segundo clase.
     * YDS|classId : elección de la segundo clase.
     * YDR : eliminación de la segundo clase con retirada de hechizos y remboursement de puntos investis.
     */
    private fun clearPendingManualMonsterFightTarget() {
        this.pendingManualMonsterGroupId = Int.MIN_VALUE
        this.pendingManualMonsterMapId = Int.MIN_VALUE
        this.pendingManualMonsterTargetAt = 0L
    }

    private fun hasPendingWorldMovementAction(): Boolean {
        if (this.player == null || this.player!!.getFight() != null)
            return false
        for (action in this.actions.values) {
            if (action != null && action.actionId == 1)
                return true
        }
        return false
    }

    private fun tryStartPendingManualMonsterFight(): Boolean {
        if (this.player == null || this.player!!.getFight() != null || this.player!!.getCurMap() == null || this.player!!.getCurCell() == null) {
            this.clearPendingManualMonsterFightTarget()
            return false
        }
        if (this.pendingManualMonsterGroupId == Int.MIN_VALUE)
            return false
        if (System.currentTimeMillis() - this.pendingManualMonsterTargetAt > MANUAL_MONSTER_TARGET_TTL_MS || (this.player!!.getCurMap().getId()).toInt() != this.pendingManualMonsterMapId) {
            this.clearPendingManualMonsterFightTarget()
            return false
        }

        var groupId = this.pendingManualMonsterGroupId
        if (!this.player!!.getCurMap().tryStartManualFightVersusMonsterGroup(this.player, groupId))
            return false
        this.clearPendingManualMonsterFightTarget()
        return true
    }

    @Synchronized
        private fun parseDemonisClientPacket(packet: String) {
        if (packet == null || this.player == null) {
            return
        }

        if (packet.startsWith("YFM|")) { feature.maging.ModernFmRuntime.receive(this.player, packet); return; }
        if (packet.startsWith("YPR|")) { feature.prestige.PrestigeRuntime.receive(this.player, packet); return; }
        if (packet.startsWith("YGA|")) { feature.gladiatrool.GladiaProtocol.receive(this.player, packet); return; }
        if (packet.startsWith("YHV|")) { feature.hdv.HdvHistoryProtocol.receive(this.player, packet); return; }
        if (packet.startsWith("YHM|")) { feature.hdv.HdvMarketProtocol.receive(this.player, packet); return; }
        if (packet.startsWith("YIS|")) { `object`.ItemSetPreview.receive(this.player, packet); return; }
        if ("YHQE1".equals(packet)) { heroQuestClient=true; return; }
        if (packet.startsWith("YHT|")) { if(heroQuestClient)feature.heroes.HeroTeamProtocol.receive(this.player!!,packet);return; }
        if (packet.startsWith("YHQ|")) { if(heroQuestClient)feature.heroes.HeroQuestSync.replay(this.player!!,packet);return; }

        if ("YAC".equals(packet)) {
            if (!AutopilotManager.isActive(this.player)) {
                return
            }

            AutopilotManager.cancel(this.player, false)
            // La GameAction de déplacement queda seguida hasta el GKE/GKK natif a fin
            // de sincronizar la celda réellement atteinte por el cliente.
            for (entry in this.actions.entries) {
                var action = entry.value
                if (action != null && action.actionId == 1) {
                    this.interruptedAutopilotMovementActions.add(entry.key)
                }
            }
            return
        }

        if (packet.startsWith("YAM|")) {
            try {
                var groupId = (packet.substring(4)).toInt()
                var map = this.player!!.getCurMap()
                if (map == null || this.player!!.getFight() != null || !map.getMobGroups().containsKey(groupId)) {
                    this.clearPendingManualMonsterFightTarget()
                    return
                }

                this.pendingManualMonsterGroupId = groupId
                this.pendingManualMonsterMapId = map.getId().toInt()
                this.pendingManualMonsterTargetAt = System.currentTimeMillis()
                // Cuando el cliente no a produce ningún déplacement, el personaje puede ya ser adyacente.
                // Si no la objetivo queda mémorisée hasta a el acquittement natif de la funciona.
                if (!this.hasPendingWorldMovementAction() && !this.tryStartPendingManualMonsterFight())
                    this.clearPendingManualMonsterFightTarget()
            } catch (e: NumberFormatException) {
                this.clearPendingManualMonsterFightTarget()
            }
            return
        }

        if (packet.startsWith("YAP|")) {
            var data = java.util.regex.Pattern.compile("\\|").split(packet)
            if (data.size != 3) {
                return
            }
            try {
                var x = (data[1]).toInt()
                var y = (data[2]).toInt()
                // YAP queda exclusivement el paquete de Autopilot. El TP MJ es
                // emis separement par le client avec Basics.autorisedMoveCommand
                // cuando Ctrl es mantenido durante el doble-clic.
                AutopilotManager.startAtCoordinates(this.player, x, y)
            } catch (ignored: NumberFormatException) {
                this.player!!.sendMessage("<b>Autopilot :</b> coordonnees invalides.")
            }
            return
        }

        if (packet.startsWith("YED|")) {
            var data = java.util.regex.Pattern.compile("\\|").split(packet)
            if (data.size == 2) {
                AutopilotManager.startEdge(this.player, data[1])
            }
            return
        }

        if ("YEQ".equals(packet)) {
            sendDemonisEdgeState()
            return
        }

        if ("YDQ".equals(packet)) {
            sendDemonisDualClassState()
            return
        }

        if (packet.startsWith("YDS|")) {
            var data = java.util.regex.Pattern.compile("\\|").split(packet)
            if (data.size != 2) {
                return
            }
            try {
                var classId = (data[1]).toInt()
                DualClassManager.INSTANCE.chooseSecondaryClass(this.player, classId)
                sendDemonisDualClassState()
            } catch (ignored: NumberFormatException) {
                this.player!!.sendMessage("<b>Clase doble :</b> clase inválida.")
            }
            return
        }

        if ("YDR".equals(packet)) {
            DualClassManager.INSTANCE.removeSecondaryClass(this.player)
            sendDemonisDualClassState()
        }
    }

    /**
     * Vuelve al cliente el estado de la doble clase y las clases actualmente
     * autorizadas para el personaje.
     */
    private fun sendDemonisDualClassState() {
        if (this.player == null) {
            return
        }

        var allowed = StringBuilder()
        if (Config.INSTANCE.DUAL_CLASS_ENABLED) {
            for (classId in ModernClassRegistry.getPlayableClassIds()) {
                if (!DualClassManager.INSTANCE.isValidSecondaryClass(this.player, classId)) {
                    continue
                }
                if (allowed.length > 0) {
                    allowed.append(',')
                }
                allowed.append(classId)
            }
        }

        SocketManager.send(
                this.player!!,
                "YDC|" + this.player!!.getClasse() + "|" + this.player!!.getSecondaryClass() + "|" + allowed
        )
    }

    /**
     * Sincroniza los marcas de salida con el mismo graphe que el Autopilot.
     * Formato : YEM|mapId|dirección:celda,dirección:celda...
     */
    private fun sendDemonisEdgeState() {
        if (this.player == null || this.player!!.getFight() != null || this.player!!.getCurMap() == null || this.player!!.getCurCell() == null) {
            return
        }

        var exits = StringBuilder()
        for (exit in WorldNavigation.getReachableEdgeExits(
                this.player!!.getCurMap(),
                this.player!!.getCurCell()!!.getId()
        )) {
            if (exits.length > 0) {
                exits.append(',')
            }
            exits.append(exit.getDirection()).append(':').append(exit.getSourceCell())
        }

        SocketManager.send(
                this.player!!,
                "YEM|" + this.player!!.getCurMap().getId() + "|" + exits
        )
    }

    private fun parseKolizeumPacket(packet: String) {
    }

    private fun parseZonePacket(packet: String) {
    }

    /**
     * Manejador "HS" (askCharacterSwitchTicket) del cliente 1.43.7.
     * Flow :
     *   1. Genera un ticket único
     *   2. Notifie le login via Exchange ("WS<accountId>;<ticket>")
     *   3. Envía "HS<ticket>" al cliente
     *   4. Expulsa (guarda + cierra la sesión)
     * El cliente se reconecta luego al login, envía "#S\n<ticket>" y el login
     * omite el auth para el enviar directement a la selección de personaje.
     */
    private fun handleCharacterSwitch() {
        if (this.account == null) {
            this.kick()
            return
        }
        var ticket = "SW" + this.account!!.id + "_" + System.currentTimeMillis() + "_" + java.util.UUID.randomUUID().toString().replace("-", "")
        try {
            exchange.ExchangeClient.INSTANCE!!.send("WS" + this.account!!.id + ";" + ticket + "#")
        } catch (e: Exception) {
            e.printStackTrace()
        }
        // IMPORTANTE : limpieza lado servidor antes del escribe, luego closeOnFlush
        // para garantizar que "HS<ticket>" es bien enviado al cliente antes de la fermeture.
        if (this.player != null) {
            this.account!!.disconnect(this.player!!)
        }
        this.session!!.write("HS" + ticket)
        this.session!!.closeOnFlush()
    }

    private fun parsePanel(packet: String) {
        when (packet[1]) {
            'a' -> {
                var prix_de_base3 = Config.INSTANCE.PRIX_CHANGEMENT_COULEUR + Config.INSTANCE.PRIX_CHANGEMENT_PSEUDO
                if(player!!.getAccount().webAccount == null && Config.INSTANCE.AZURIOM){
                    var mess = "No puedes cargar tus puntos de tienda porque no has vinculado tu cuenta a una cuenta web."
                    player!!.sendMessage(mess)
                    return
                }
                var ogrineAcc3 = 0
                if(Config.INSTANCE.AZURIOM) {
                    ogrineAcc3 = player!!.getAccount().webAccount!!.getPoints()
                }
                else{
                    ogrineAcc3 = player!!.getAccount().oldpoints
                }

                var difference3 = ogrineAcc3 - prix_de_base3
                var canBuy3 = true
                if(difference3 < 0)
                {
                    canBuy3 = false
                }
                if (!canBuy3)
                {

                    return
                }
                SocketManager.send(this.player!!, "wEa;"+prix_de_base3)
            }
            'c' -> {
                createTonique(packet)
            }
            'C' -> {
                var prix_de_base1 = Config.INSTANCE.PRIX_CHANGEMENT_COULEUR
                if(player!!.getAccount().webAccount == null && Config.INSTANCE.AZURIOM){
                    var mess = "No puedes cargar tus puntos de tienda porque no has vinculado tu cuenta a una cuenta web."
                    player!!.sendMessage(mess)
                    return
                }
                var ogrineAcc1 = 0
                if(Config.INSTANCE.AZURIOM) {
                    ogrineAcc1 = player!!.getAccount().webAccount!!.getPoints()
                }
                else{
                    ogrineAcc1 = player!!.getAccount().oldpoints
                }

                var difference1 = ogrineAcc1 - prix_de_base1
                var canBuy1 = true
                if(difference1 < 0)
                {
                    canBuy1 = false
                }
                if (!canBuy1)
                {
                    return
                }
                SocketManager.send(this.player!!, "wEc;"+prix_de_base1)
            }
            'G' -> {
                var announce = ""
                if(this.player!!.getGuild() != null)
                {
                    announce = packet.substring(2)
                    this.player!!.getGuild()!!.setAnnounce(announce)
                }
            }
            'g' -> {
                if(this.player!!.getGuild() != null)
                {
                    SocketManager.send(this.player!!, "wg" + this!!.player!!.getGuild()!!.getAnnounce())
                }
            }
            'l' -> {
            {
            }
                if(player != null)
                {
                    if(player!!.getFight() != null){
                        return
                    }
                    var precioBase = Config.INSTANCE.PRIX_CHANGEMENT_CLASSE
                    if(Config.INSTANCE.AZURIOM) {
                        SocketManager.send(player!!, "bOC" + player!!.getAccount().webAccount!!.getPoints() + "^" + precioBase)
                    }
                    else{
                        SocketManager.send(player!!, "bOC" + player!!.getAccount().oldpoints + "^" + precioBase)
                    }
                }
            }
            'L' -> {
            {
            }
                if ((!player!!.isDispo(player!!))){
                    return
                }
                var prix_de_base = Config.INSTANCE.PRIX_CHANGEMENT_CLASSE
                if(player!!.getAccount().webAccount == null && Config.INSTANCE.AZURIOM ){
                    var mess = "No puedes cargar tus puntos de tienda porque no has vinculado tu cuenta a una cuenta web."
                    player!!.sendMessage(mess)
                    return
                }

                var ogrineAcc = 0
                if(Config.INSTANCE.AZURIOM) {
                    ogrineAcc = player!!.getAccount().webAccount!!.getPoints()
                }
                else{
                    ogrineAcc = player!!.getAccount().oldpoints
                }

                var difference = ogrineAcc - prix_de_base
                var canBuy = true
                if(difference < 0)
                {
                    canBuy = false
                }
                else{
                    if(Config.INSTANCE.AZURIOM) {
                        player!!.getAccount().webAccount!!.setPoints(difference)
                    }
                    else{
                        player!!.getAccount().oldpoints = difference
                    }
                    player!!.sendMessage("Te quedan <b>" + (difference) + "</b>PB tras esta compra")
                }
                if (!canBuy)
                {

                    player!!.sendMessage("Te faltan <b>" + (difference) + "</b>PB para realizar esta compra")
                    return
                }

                var clase = (packet.substring(2)).toInt()
                player!!.changeClasse(clase)
                SocketManager.GAME_SEND_bV_CLOSE_PANEL(player!!)
            }
            'n' -> {
                var prix_de_base2 = Config.INSTANCE.PRIX_CHANGEMENT_PSEUDO
                if(player!!.getAccount().webAccount == null && Config.INSTANCE.AZURIOM){
                    var mess = "No puedes cargar tus puntos de tienda porque no has vinculado tu cuenta a una cuenta web."
                    player!!.sendMessage(mess)
                    return
                }

                var ogrineAcc2 = 0
                if(Config.INSTANCE.AZURIOM) {
                    ogrineAcc2 = player!!.getAccount().webAccount!!.getPoints()
                }
                else{
                    ogrineAcc2 = player!!.getAccount().oldpoints
                }
                var difference2 = ogrineAcc2 - prix_de_base2
                var canBuy2 = true
                if(difference2 < 0)
                {
                    canBuy2 = false
                }
                if (!canBuy2)
                {
                    return
                }
                SocketManager.send(this.player!!, "wEn;"+prix_de_base2)
            }
            'm' -> {
                parsePanelMorph(packet, (this.player)!!)
            }
        }
    }

    private fun createTonique(packet: String) {
        var ToniqueChoosedPos = try {
            (packet.substring(2)).toInt()
        } catch (e: Exception) {
            return
        }
        if (ToniqueChoosedPos < 0 || ToniqueChoosedPos >= this.player!!.LastTonicProposed.size)
            return
        var ToniqueTemplateID = this.player!!.LastTonicProposed[ToniqueChoosedPos]
        if (ToniqueTemplateID <= 0)
            return
        var palier = Constant.getPalierByNewMap((this.player!!.getCurMap().getId()).toInt())
        var toniquePos = 64 + palier
        var StatsToadd = Constant.getStatStringbyPalier(palier)
        this.player!!.LastTonicProposed[0] = -1
        this.player!!.LastTonicProposed[1] = -1
        this.player!!.LastTonicProposed[2] = -1
        this.player!!.lastTonicPacket = ""
        this.player!!.setTonique(ToniqueTemplateID,toniquePos,StatsToadd)
    }

    private fun parsePanelMorph(packet: String, player: Player) {
        when (packet[2])
        {
            'm' -> {
                MorphitemChange(packet, player)
            }
            /*casilla 'i':
                CustomItem(packet,_perso)
                break;*/
            else -> {
                //println(packet)
            }
        }
    }

    private fun LinkItem(packet: String, player: Player?) {
        if(player == null)return
        var `object` = World.world.getGameObject((packet.substring(2)).toLong())
        if(`object` == null) {
            return
        }

        if(!`object`.isAttach()){
            `object`.attachToPlayer(player)
            SocketManager.GAME_SEND_MESSAGE(player, "¡Tu objeto ha sido vinculado!",Constant.COULEUR_INFO)
        }
        else{
            `object`.dettachToPlayer(player)
            SocketManager.GAME_SEND_MESSAGE(player, "¡Tu objeto ha sido desvinculado!",Constant.COULEUR_INFO)
        }


    }

    private fun MorphItemDiscard(packet: String, player: Player?) {
        if(player == null)return
        var `object` = World.world.getGameObject((packet.substring(2)).toLong())
        if(`object` == null) {
            return
        }
        if(`object`.getTxtStat().containsKey(Constant.APPARAT_ITEM)) {
            `object`.getTxtStat().remove(Constant.APPARAT_ITEM)
            `object`.getTxtStat().remove(Constant.APPARAT_NAME)
            `object`.getTxtStat().remove(Constant.APPARAT_NAME2)
            `object`.getTxtStat().remove(Constant.STATS_OWNER_1)
            //`object`.attachToPlayer()
        }
        else
        {
            SocketManager.GAME_SEND_MESSAGE(player, "¡Tu objeto no tiene apariencia!",Constant.COULEUR_ECHEC)
            return
        }

        // OBJETO de APARATO A RESTAURAR
        var templateTorestore = `object`.getMimibiote()
        var id = Database.getStatics().objectData!!.getNextId()
        var Stat: MutableMap<Int, String> = HashMap()
        var item = GameObject(id, templateTorestore, `object`.getQuantity(), Constant.ITEM_POS_NO_EQUIPED, Stats(false, null) , ArrayList<Effect>(), HashMap<Int, Int>(), Stat, 0,1, -1)
        if (player!!.addObjet(item, true)) {
            World.world.addGameObject(item, true)
        }

        // MIMIBIONTE A RESTAURAR
        var object1 = World.world.getObjTemplate(4)!!.createNewItem(`object`.getQuantity(), false,0)
        if (player!!.addObjet((object1)!!, true)) {
            World.world.addGameObject((object1)!!, true)
        }
        object1!!.setModification()
        // OBJETOS DEMIMIBIOTE
        if(`object`.getMimibiote() != -1) {`object`.setMimibiote(-1);}
        `object`.setModification()
        Database.getStatics().objectData!!.update(`object`)
        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, `object`)
        SocketManager.GAME_SEND_OCK_ACTUALISED_OBJECT(player, `object`)
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.player!!.getCurMap(), (this!!.player!!.getId()).toLong())
        SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(this.player!!.getCurMap(), this.player!!)
        SocketManager.GAME_SEND_Ow_PACKET(player)
        //SocketManager.GAME_SEND_ASK(player.getAccount().getGameClient(), player)
        SocketManager.GAME_SEND_MESSAGE(player, "¡Tu objeto ha recuperado bien su apariencia!",Constant.COULEUR_INFO)
    }

    private fun MorphitemChange(packet: String, player: Player?) {
        if (player == null)return
        var verif = packet.substring(5)
        if (!verif.contains("|")){
            SocketManager.GAME_SEND_MESSAGE(player, "¡Se ha producido un error!",Constant.COULEUR_ECHEC)
            return
        }
        var infos = java.util.regex.Pattern.compile("\\|").split(verif)
        var objectID = if ((infos.size >= 1)) (infos[0]).toLong() else 0
        var ApparatID = if ((infos.size >= 2)) (infos[1]).toLong() else 0
        if (objectID == ApparatID){
            SocketManager.GAME_SEND_MESSAGE(player, "¡Debes coger dos objetos diferentes!",Constant.COULEUR_ECHEC)
            return
        }
        var objToChange = player!!.getItems().get(objectID)
        if (objToChange == null){
            SocketManager.GAME_SEND_MESSAGE(player, "¡Se ha producido un error!",Constant.COULEUR_ECHEC)
            return
        }
        if (objToChange.getTxtStat().containsKey(Constant.APPARAT_ITEM)){
            SocketManager.GAME_SEND_MESSAGE(player, "¡Aún no puedes cambiar la apariencia de este item!",Constant.COULEUR_ECHEC)
            return
        }
        if (objToChange.getStats().getEffects().containsKey(Constant.OBVIJEVANT_APPARENCE))
        {
            SocketManager.GAME_SEND_MESSAGE(player, "¡No puedes mimibiotar un item que tiene un objeto vivo!",Constant.COULEUR_ECHEC)
        }

        var T = player!!.getItems().get(ApparatID)!!.getTemplate()
        if (T == null || objToChange.getTemplate().getType() != T.getType() || !Constant.MimibioteItem(T.getType()) || !Constant.MimibioteItem(objToChange.getTemplate().getType())){
            SocketManager.GAME_SEND_MESSAGE(player, "¡Los dos objetos no pueden estar vinculados!",Constant.COULEUR_ECHEC)
            return
        }

        var pet: PetEntry? = null
        var obj = World.world.getGameObject(objectID)
        if(obj!!.getTemplate().getType() == Constant.ITEM_TYPE_FAMILIER){
            pet = World.world.getPetsEntry(objectID)
            if(pet != null) {
                World.world.removePetsEntry(objectID)
                Database.getStatics().petData!!.delete(objectID)
            }
            else{
                SocketManager.GAME_SEND_MESSAGE(player, "Tu mascota no es válida porque ya ha sido usada en mimibiote",Constant.COULEUR_ECHEC)
                return
            }
            //World.world.addPetsEntry(PetEntry(id, getId(), pet.getLastEatDate(), 0, 10, 0, false))
            //Database.getStatics().petData!!.add(id, time, getId())
        }


        var mimi2 = player!!.getItems()
        //Recuperación de un mimibionte sobria el personaje
        var mimi: GameObject? = null
        for (entry in mimi2.entries) {
            if  ( entry.value.getTemplate().getId() == 4 )  {
                mimi = entry.value
            }
        }
        if(mimi != null)
        {
            // Se elimina un de mimibiotes
            player!!.removeItem(mimi.getGuid(), 1, true, true)
        }
        else{
            SocketManager.GAME_SEND_MESSAGE(player, "No se ha encontrado ningún Miminote en tu personaje",Constant.COULEUR_ECHEC)
            return
        }

        // Se elimina un de objetos de aparato usado
        player!!.removeItem(ApparatID,1,true,true)
        // Se elimina el objeto usado sobria l
        player!!.removeItem(objectID,1,true,true)
        SocketManager.GAME_SEND_Ow_PACKET(player)
        var stats = objToChange.getStats()
        var effetArme = objToChange.getEffects()
        var effetText = objToChange.CopyTxtStat()
        effetText.put(Constant.APPARAT_ITEM, (T.getId()).toString()+"")
        var rarity = objToChange.getRarity()
        // Se crea un nouvel objeto en añadiendo los infos de aparato
        var newObj = GameObject(-1, objToChange.getTemplate().getId(), 1, Constant.ITEM_POS_NO_EQUIPED, stats, effetArme, HashMap<Int, Int>(), effetText, 0, rarity,T.getId())
        // obj.attachToPlayer(player)
        if (newObj != null) {
            //target.sendMessage("Nouvel Item "+newObj.getTemplate().getName() + " " + newObj.getRarity() + " " + newObj.getQuantity() )
            if (player!!.addObjet(newObj, true)){
                World.world.addGameObject(newObj, true)
                if(newObj.getTemplate().getType() == Constant.ITEM_TYPE_FAMILIER) {
                    World.world.addPetsEntry(PetEntry(newObj.getGuid(), pet!!.template, pet!!.lastEatDate, pet!!.quaEat, pet!!.pdv, pet!!.corpulence, pet!!.isEupeoh))
                    Database.getStatics().petData!!.add(newObj.getGuid(), pet!!.lastEatDate, pet!!.template)
                }
            }

        }

        //SocketManager.GAME_SEND_ASK(this, this.player)
        //SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, `object`)
        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET((this.player)!!, obj)
        SocketManager.GAME_SEND_OCK_ACTUALISED_OBJECT((this.player)!!, obj)
        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET((this.player)!!, newObj)
        SocketManager.GAME_SEND_OCK_ACTUALISED_OBJECT((this.player)!!, newObj)
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.player!!.getCurMap(), (this!!.player!!.getId()).toLong())
        SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(this.player!!.getCurMap(), this.player!!)
        SocketManager.GAME_SEND_Ow_PACKET(player)
        SocketManager.GAME_SEND_MESSAGE(player, "¡Tu objeto ha sido bien transformado!",Constant.COULEUR_INFO)
    }

    private fun parseMapPacket(packet: String) {
        when (packet[1]) {
            'C' -> {
                fightCell()
            }
            'c' -> {
                fightCellcancel()
            }
            'E' -> {
                showMonsterInfo(packet.substring(2))
            }
            'e' -> {
                showMonsterLoc(packet.substring(2))
            }
            'M' -> {
                showMerchant(packet.substring(2))
            }
            'N' -> {
                bestiaireUse()
            }
            's', 'S' -> {
                if(this.player != null) {
                    DemonisService(packet)
                }
            }
            'V' -> {
                searchByMonster(packet.substring(2))
            }
            'v' -> {
                searchByDrops(packet.substring(2))
            }
            'w' -> {
                prismLeave()
            }
            't' -> {
                sendTitre()
            }
            'T' -> {
                setTitre(packet.substring(2))
            }
        }
    }

    private fun showMerchant(packet: String) {
        var packetSplit = java.util.regex.Pattern.compile(";").split(packet)
        var nomVendeur = packetSplit[0]
        var arriere = (packetSplit[1]).toBoolean()
        var vendeur = World.world.getPlayerByName(nomVendeur)
        var actualMap = this.player!!.getCurMap()
        var idVendeur = World.world.getSeller(actualMap.getId())!!.toList()
        var actualIndex = 0
        for (i in 0 until idVendeur.size)
        {
            if(idVendeur.get(i)== vendeur!!.getId())
            {
                actualIndex = i
            }
        }
        if(arriere)
        {
            if(actualIndex == 0)
            {
                actualIndex = idVendeur.size - 1
            }
            else {
                actualIndex -= 1
            }
        }
        else
        {
            if(actualIndex == idVendeur.size - 1)
            {
                actualIndex = 0
            }
            else {
                actualIndex += 1
            }
        }
        var seller = World.world.getPlayer(idVendeur[actualIndex])
        SocketManager.GAME_SEND_ECK_PACKET(this.player!!, 4, java.lang.String.valueOf(seller!!.getId()))
        SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(seller, this.player!!)
    }

    private fun setTitre(Titre: String) {
        var perso = this.getPlayer()
        var titre = java.util.regex.Pattern.compile(";").split(Titre)
        var TitreToSet = (titre[0]).toInt()
        var yo = World.world.getTitreById(TitreToSet)
        if(yo == null)
            return

        if(perso.haveTitrebyID(TitreToSet) ){
            perso.set_title(yo.id)
            Database.getStatics().playerData!!.update(perso)
            if (perso.getFight() == null)
                SocketManager.GAME_SEND_ALTER_GM_PACKET(perso.getCurMap(), perso)
            SocketManager.GAME_SEND_Ow_PACKET(perso)
            SocketManager.GAME_SEND_STATS_PACKET(perso)
            perso.sendMessage("Cambio de título realizado")
        }
        else {
            if (yo.conditions == null || yo.conditions!!.length == 0) {
                newTitreifKamas(perso, yo)
            } else {
                if (yo.conditions.equals("ISVIP") && perso.getAccount().vip == 1) {
                    newTitreifKamas(perso, yo)
                } else if(yo.conditions.equals("HAVEDOFUS1") ) {
                    if( perso.hasItemTemplate(7114,1) && perso.hasItemTemplate(7115,1) && perso.hasItemTemplate(694,1) && perso.hasItemTemplate(739,1) && perso.hasItemTemplate(737,1) && perso.hasItemTemplate(7754,1) ){
                        newTitreifKamas(perso, yo)
                    }
                    else{
                        perso.sendMessage("No tienes todos los dofus primordiales, necesarios para la obtención del título")
                    }
                }
                else if (yo.conditions.equals("HAVEDOFUS2")){
                    if( perso.hasItemTemplate(972,1) && perso.hasItemTemplate(8072,1) && perso.hasItemTemplate(12000,1) && perso.hasItemTemplate(12001,1) && perso.hasItemTemplate(12002,1) && perso.hasItemTemplate(6980,1) ){
                        newTitreifKamas(perso, yo)
                    }
                    else{
                        perso.sendMessage("No tienes todos los dofus secundarios, necesarios para la obtención del título")
                    }
                }
                else if (yo.conditions.equals("JOB6")){
                    var jobs = perso.getMetiers()
                    if(jobs.size >= 6){
                        var i = 0
                        for (entry in jobs.entries) {
                            var stats = entry.value
                            if(stats.get_lvl() >= 100){
                                i++
                            }
                        }

                        if(i>=6){
                            newTitreifKamas(perso, yo)
                            perso.sendMessage("A partir de ahora posees el título "+ yo.name )
                        }
                        else{
                            perso.sendMessage("No todos tus oficios son nivel 100")
                        }
                    }
                    else{
                        perso.sendMessage("No tienes 6 oficios nivel 100")
                    }

                }
                else if (yo.conditions.equals("DON1")){
                    if (!Config.INSTANCE.AZURIOM || perso.getAccount().webAccount == null) {
                        perso.sendMessage("Esta condición depende de Azuriom y no está disponible en modo cuentas locales.")
                        return
                    }
                    var role = perso.getAccount().webAccount!!.getRole()
                    if(role >= 4){
                        newTitreifKamas(perso, yo)
                        perso.sendMessage("A partir de ahora posees el título "+ yo.name )
                    }
                    else{
                        perso.sendMessage("No has hecho donaciones para el servidor o aún no ha sido tratada por el staff")
                    }

                }
                else if (yo.conditions.equals("DON2")){
                    if (!Config.INSTANCE.AZURIOM) {
                        perso.sendMessage("Esta condición depende de Azuriom y no está disponible en modo cuentas locales.")
                        return
                    }
                    Database.getSites().accountWebData!!.load(perso.getAccount().id)
                    if (perso.getAccount().webAccount == null) {
                        perso.sendMessage("Ninguna cuenta Web Azuriom está vinculada a esta cuenta de juego.")
                        return
                    }
                    var role = perso.getAccount().webAccount!!.getRole()
                    if(role == 5){
                        newTitreifKamas(perso, yo)
                        perso.sendMessage("A partir de ahora posees el título "+ yo.name )
                    }
                    else{
                        perso.sendMessage("No has hecho donaciones para el servidor o aún no ha sido tratada por el staff")
                    }
                }
                else{
                    perso.sendMessage("No tienes las condiciones para obtener este título")
                }

            }
        }
    }

    private fun newTitreifKamas(perso: Player, yo: Titre) {
        if( perso.getKamas() > yo.price ){
            perso.setKamas( perso.getKamas() - yo.price )
            perso.sendMessage("Has pagado "+ yo.price +" kamas para comprar tu nuevo título !")
            perso.set_title(yo.id)
            perso.setAllTitle(""+yo.id)
            Database.getStatics().playerData!!.update(perso)
            if (perso.getFight() == null)
                SocketManager.GAME_SEND_ALTER_GM_PACKET(perso.getCurMap(), perso)
            SocketManager.GAME_SEND_Ow_PACKET(perso)
            SocketManager.GAME_SEND_STATS_PACKET(perso)
        }
        else {
            perso.sendMessage("No tienes los kamas para comprar este título")
        }
    }

    private fun sendTitre() {
        var titretosend =""
        var titres = World.world.getTitres()
        var test: MutableMap<Int, String>? = null
        for (entry in titres.entries) {
            var titre = entry.value
            if( this.player!!.haveTitrebyID(titre.id) ){
                titretosend = titretosend+ titre.id+",T;"
            }
            else{
                if(titre.price != -1){
                    titretosend = titretosend+ titre.id+","+titre.price+";"
                }
            }
        }
        titretosend =  titretosend.substring(0, titretosend.length - 1)
        SocketManager.send(this, "bt"+ titretosend)
    }

    fun UnsetItem(exObj: GameObject) {
        movementObject("OM" + exObj.getGuid() + "|-1")
    }

    private fun VerifToSet(itemtoEquip: MutableMap<Int, Long>, itemsEquipe: MutableList<GameObject>, pos: Int) {
        var Objold = player!!.getObjetByPos3(pos,itemsEquipe)
        if (itemtoEquip.get(pos) != null) {
            var ToEquipGUID = itemtoEquip.get(pos)
            if (player!!.getItems().get(itemtoEquip.get(pos)) != null) {
                if (Objold != null) {
                    if (ToEquipGUID != Objold.getGuid() || pos == Constant.ITEM_POS_ARME) {
                        if (pos == Constant.ITEM_POS_ARME) {
                            var bouclier = player!!.getObjetByPos3(Constant.ITEM_POS_BOUCLIER, itemsEquipe)
                            if (bouclier != null) {
                                UnsetItem(bouclier)
                            }
                        }
                        UnsetItem(Objold)
                        movementObject("OM" + itemtoEquip.get(pos) + "|" + pos)
                    }
                }
                else{
                    if (pos == Constant.ITEM_POS_ARME) {
                        var bouclier = player!!.getObjetByPos3(Constant.ITEM_POS_BOUCLIER, itemsEquipe)
                        if (bouclier != null) {
                            UnsetItem(bouclier)
                        }
                    }
                    movementObject("OM" + itemtoEquip.get(pos) + "|" + pos)
                }
            } else {
                var obj = itemtoEquip.get(pos)?.let { World.world.getGameObject(it) }
                if (obj != null) {
                    var Name = obj.getTemplate().getName()
                    this.player!!.sendMessage("[AVISO] Tu equipo " + Constant.GetNameByPos(pos) + " : '" + Name + "' no ha sido encontrado")
                } else {
                    this.player!!.sendMessage("[ERROR] Tu equipo '" + itemtoEquip.get(pos) + "' no ha sido encontrado en el mundo")
                }
            }
        }
        else{
            if (Objold != null) {
                UnsetItem(Objold)
            }
        }
    }

    /** Own authenticated Héros path, native equipment operations && actual per-slot readback. */
    fun applyHeroQuickSet(number: Int, expectedFingerprint: String ): MutableMap<String, Any?> {
        var problem =feature.heroes.HeroTeamActions.unavailable(player)
        if(!heroQuestClient||problem!=null)return feature.heroes.HeroTeamActions.result((player)!!,"refused",if (problem==null) "Sesión Héroe requerida" else problem)
        var candidates: MutableList<QuickSets> = ArrayList();for (s in World.world.getSetsByPlayer(player!!.getId()))if(s.nb==number)candidates.add(s)
        if(candidates.size!=1)return feature.heroes.HeroTeamActions.result(player!!,"refused","Ensemble absent ou ambigu")
        var set =candidates.get(0)
        if(!feature.heroes.HeroTeamActions.fingerprint(set).equals(expectedFingerprint))return feature.heroes.HeroTeamActions.result(player!!,"refused","Conjunto modificado desde el resumen")
        var positions = intArrayOf(Constant.ITEM_POS_AMULETTE,Constant.ITEM_POS_ANNEAU1,Constant.ITEM_POS_ANNEAU2,Constant.ITEM_POS_CEINTURE,Constant.ITEM_POS_BOTTES,Constant.ITEM_POS_COIFFE,Constant.ITEM_POS_CAPE,Constant.ITEM_POS_ARME,Constant.ITEM_POS_FAMILIER,Constant.ITEM_POS_DRAGODINDE,Constant.ITEM_POS_DOFUS1,Constant.ITEM_POS_DOFUS2,Constant.ITEM_POS_DOFUS3,Constant.ITEM_POS_DOFUS4,Constant.ITEM_POS_DOFUS5,Constant.ITEM_POS_DOFUS6,Constant.ITEM_POS_BOUCLIER)
        var expected: MutableMap<Int, Long> = HashMap()
        try{for (entry in java.util.regex.Pattern.compile(";").split(set.objects)) {if(entry.isEmpty())continue;
    var bits =java.util.regex.Pattern.compile(",").split(entry);
    var pos =(bits[1]).toInt();
    var id =(bits[0]).toLong();
    var allowed =false;for (slot in positions)if(slot==pos)allowed=true;if(!allowed||expected.put(pos,id)!=null)throw IllegalArgumentException();}}
        catch (error: RuntimeException){return feature.heroes.HeroTeamActions.result(player!!,"refused","Definición nativa del conjunto inválida");}
        for (id in expected.values)if(!player!!.getItems().containsKey(id))return feature.heroes.HeroTeamActions.result(player!!,"refused","Objeto del conjunto ausente del saco ; ningún equipo modificado")
        if(HashSet(expected.values).size!=expected.size)return feature.heroes.HeroTeamActions.result(player!!,"refused","Mismo objeto referenciado varias veces ; ningún equipo modificado")
        // Do not let a malformed set enter native feeding/obvijevan-use ramas.
        for (entry in expected.entries) {
            var `object` =player!!.getItems()[entry.value]
            if(`object`!!.getTemplate().getType()==113||!Constant.isValidPlaceForItem(`object`.getTemplate(),entry.key))return feature.heroes.HeroTeamActions.result(player!!,"refused","Objeto incompatible con la ubicación registrada ; ningún equipo modificado")
        }
        if (Constant.isInGladiatorDonjon((player!!.getCurMap().getId()).toInt()) || player!!.getCurMap().getId().toInt() == 12277) return feature.heroes.HeroTeamActions.result(player!!,"refused","Equipo prohibido en el Gladiatrool")
                    var already =true
            for (pos in positions) {
                var actual = player!!.getObjetByPos(pos)
                if(!java.util.Objects.equals(expected[pos],if (actual==null) null else (actual.getGuid())))already=false
            }
        if(!already){
            try{setSets(java.lang.String.valueOf(number));}
            finally{refreshHeroQuickSetSpellBonuses();}
        }
        var slots: MutableList<MutableMap<String, Any?>> = ArrayList()
        var complete =true
        for (pos in positions) {
            var actual = player!!.getObjetByPos(pos)
            var wanted = expected[pos]
            var found = if (actual==null) null else actual.getGuid()
            var matches = java.util.Objects.equals(wanted,found)
            complete = complete && matches
            var detail = LinkedHashMap<String, Any?>()
            detail["position"]=pos
            detail["expected"]= if (wanted==null) null else java.lang.String.valueOf(wanted)
            detail["actual"]= if (found==null) null else java.lang.String.valueOf(found)
            detail["confirmed"]=matches
            slots.add(detail)
        }
        var response = feature.heroes.HeroTeamActions.result(player!!, if (complete) (if (already) "already" else "confirmed") else "partial", if (complete) "Equipo verificado ubicación por ubicación" else "Aplicación parcial : objetos o condiciones incompatibles ; ver los emplazamientos")
        response["slots"]=slots
        return response
    }

    /** Native movement may announce class hechizo bonuses before a condición refuses the objeto.
     * Reconcile this new QuickSet ruta from actual equipment, including partial applications. */
    private fun refreshHeroQuickSetSpellBonuses() {
        for (spell in player!!.getObjectsClassSpell().entries)
            for (effect in spell.value.keys) SocketManager.SEND_SB_SPELL_BOOST(player!!, effect.toString() + ";" + spell.key + ";0")
        player!!.getObjectsClassSpell().clear()
        player!!.refreshObjectsClass()
    }

    /** Only explicitly audited, simple self-restoration; never an arbitrary item-use RPC. */
    fun useHeroConsumable(id: Long, quantity: Int ): MutableMap<String, Any?> {
        var problem =feature.heroes.HeroTeamActions.unavailable(player);
    var item =player!!.getItems().get(id)
        if(!heroQuestClient||problem!=null||quantity<1||quantity>100||!feature.heroes.HeroTeamActions.consumable(item))return feature.heroes.HeroTeamActions.result(player!!,"refused",if (problem==null) "Consumible o cantidad no autorizada" else problem)
        if(item!!.getQuantity()<quantity)return feature.heroes.HeroTeamActions.result(player!!,"refused","Cantidad insuficiente")
        var before = item!!.getQuantity()
        var hp = player!!.getCurPdv()
        var energy = player!!.getEnergy()
        if(item!!.getTemplate()!!.getId()==468&&hp>=player!!.getMaxPdv()||item.getTemplate().getId()==580&&energy>=10000)return feature.heroes.HeroTeamActions.result(player!!,"already","Medidor ya lleno ; ningún objeto consumido")
        useObject("OU"+id+"|-1|-1|"+quantity)
        var after =player!!.getItems().get(id);
        var spent = before - (if (after == null) 0 else after.getQuantity())
        var incoherent = spent < 0 || spent > quantity || spent == 0 && (player!!.getCurPdv() != hp || player!!.getEnergy() != energy)
        var response = feature.heroes.HeroTeamActions.result(player!!, if (incoherent) "uncertain" else if (spent == quantity) "confirmed" else if (spent > 0) "partial" else "refused", if (incoherent) "Débito y valores incoherentes ; verificar antes de cualquier nuevo uso" else if (spent > 0) (spent).toString() + " objeto(s) consumido(s), valores releídos" else "Ningún consumo autorizado por las reglas nativas")
        response.put("consumed",spent);response.put("hp",player!!.getCurPdv());response!!.put("energy",player!!.getEnergy());return response
    }

    private fun setSets(packet: String) {
        try {
            if(Constant.isInGladiatorDonjon((player!!.getCurMap()!!.getId()).toInt()) || player!!.getCurMap().getId().toInt() == 12277 ){
                this.player!!.sendMessage("Imposible modificar tu equipo en el Gladiatrool")
                return
            }

            var nb = (packet).toInt()
            var playerId = player!!.getId()
            var set = World.world.getSetByPersoIDandNB(playerId, nb)
            if(set != null){
                var items = java.util.regex.Pattern.compile(";").split(set.objects)
                var itemsEquipe = player!!.getEquippedObjects()
                var itemtoEquip: MutableMap<Int, Long> = HashMap()
                for (item in items) {
                    if(item.isEmpty())continue
                    var param = java.util.regex.Pattern.compile(",").split(item)
                    var guid = (param[0]).toLong()
                    var pos = (param[1]).toInt()
                    itemtoEquip.put(pos, guid)
                }

                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_AMULETTE)
                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_ANNEAU1)
                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_ANNEAU2)
                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_CEINTURE)
                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_BOTTES)
                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_COIFFE)
                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_CAPE)
                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_ARME)
                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_FAMILIER)
                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_DRAGODINDE)
                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_DOFUS1)
                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_DOFUS2)
                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_DOFUS3)
                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_DOFUS4)
                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_DOFUS5)
                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_DOFUS6)
                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_BOUCLIER)
                this.player!!.sendMessage("Tu equipo rápido '" + set.name + "' ha sido equipado")
            }
            else{
                this.player!!.sendMessage("[ERROR] Tu equipo rápido n°" + nb + " no ha sido encontrado")
            }
        }
        catch (e: Exception){
            e.printStackTrace()
            println("ERROR en la carga del set : " + e)
        }
    }

    /** Retro 1.43.7 native QuickSets: oculto replies only follow a successful escribe. */
    @Synchronized
        private fun parseNativeRapidStuff(packet: String) {
        if(player==null||packet.length<3||packet.length>200)return
        try{
            var problem =feature.heroes.HeroTeamActions.unavailable(player)
            if(problem!=null){player!!.sendMessage("Equipamiento rápido : "+problem);return;}
            var action =packet[1];
    var parts =java.util.regex.Pattern.compile("\\|").split(packet.substring(2), -1)
            var number =(parts[0]).toInt()
            if (number < 0 || number >= 10 || "ESLD".indexOf(action) < 0 || parts.size != (if (action == 'E') 3 else 1)) throw IllegalArgumentException()
            synchronized(QuickSets::class.java){
                var old =World.world.getSetByPersoIDandNB(player!!.getId(),number)
                if(action=='L'){if(old==null){player!!.sendMessage("Este conjunto está vacío.");return;}
    try{setSets(java.lang.String.valueOf(number));}finally{refreshHeroQuickSetSpellBonuses();}
    return;}
                if(action=='D'){
                    if(old!=null){if(!Database.getStatics().getSetsData()!!.delete(old)){player!!.sendMessage("Fallo de eliminación : conjunto conservado.");return;}
    (World.world.getQuickSets() as java.util.Map<Int, *>).remove(old.id);}
                    var shortcutsToRemove = java.util.ArrayList<Int>()
                    for (entry in player!!.getInventoryShortcuts().entries)
                        if (entry.value == -(number + 1).toLong()) shortcutsToRemove.add(entry.key)
                    for (pos in shortcutsToRemove) { player!!.getInventoryShortcuts().remove(pos); this.send("OrR" + pos); }
                    if (!shortcutsToRemove.isEmpty()) Database.getStatics().playerData!!.updateInventoryShortcuts(player!!)
                    SocketManager.send(player!!,"xC"+number+"|0|");return
                }
                if(action=='S'&&old==null){player!!.sendMessage("Nombra primero este conjunto.");return;}
                var icon = if (action=='E') (parts[1]).toInt() else old!!.icon;
    var name = if (action=='E') parts[2].trim() else old!!.name
                if(icon<1||icon>30||name!!.length<3||name!!.length>20||name.matches(Regex(".*[\\r\\n\\x00*<>].*")))throw IllegalArgumentException()
                // xE renames an existing ensemble; xS explicitly replaces its equipment.
                var objects = if (old!=null&&action=='E') old.objects else player!!.getEquippedObjects().stream().filter { o -> o.getPosition()>=0&&o.getPosition()<=16 }.sorted(Comparator.comparingInt(GameObject::getPosition)).map { o -> o.getGuid().toString()+","+o.getPosition() }.collect(java.util.stream.Collectors.joining(";"))
                var saved = QuickSets(if (old == null) Database.getStatics().getSetsData()!!.getNextId() else old.id, player!!.getId(), number, name, (objects)!!, icon)
                var written = if (old==null) Database.getStatics().getSetsData()!!.add(saved) else Database.getStatics().getSetsData()!!.updateInfos(saved)
                if(!written){player!!.sendMessage("Fallo de registro : conjunto anterior conservado.");return;}
                World.world.addSets(saved);SocketManager.send(player!!,"xC"+number+"|"+icon+"|"+name)
                player!!.sendMessage("Ensemble « "+name+" » registrado por el servidor.")
            }
        }catch (error: IllegalArgumentException){player!!.sendMessage("Conjunto inválido : emplazamiento, icono o nombre incorrecto.");}
    }

    private fun createSet(packet: String) {
        try {
            var packetSplit = java.util.regex.Pattern.compile("\\|").split(packet)
            var nb = (packetSplit[0]).toInt()
            var name = packetSplit[1]
            var icon = (packetSplit[2]).toInt()
            var objects = packetSplit[3]
            var playerId = player!!.getId()
            if( World.world.getSetByPersoIDandNB(playerId,nb) ==null ) {
                var newset = QuickSets(Database.getStatics().getSetsData()!!.getNextId(), playerId, nb, name, objects, icon)
                if (!Database.getStatics().getSetsData()!!.add(newset)) {
                    this.player!!.sendMessage("[ERROR] Se ha producido un error al crear el equipo rápido")
                    return
                }
                World.world.addSets(newset)
                this.player!!.sendMessage("Has creado un nuevo equipo rápido : " + name)
            }
            else{
                var newset = World.world.getSetByPersoIDandNB(playerId,nb)
                newset!!.objects = objects
                if (!Database.getStatics().getSetsData()!!.updateInfos(newset)) {
                    this.player!!.sendMessage("[ERROR] Se ha producido un error al modificar el equipo rápido")
                    return
                }
                this.player!!.sendMessage("Has modificado el equipo rápido : " + name)
            }
        }
        catch (e: Exception){
            this.player!!.sendMessage("[ERROR] Se ha producido un error al crear el equipo rápido")
            e.printStackTrace()
        }

    }

    private fun deleteSet(packet: String) {
        var nb = (packet).toInt()
        var playerId = player!!.getId()
        var newset = World.world.getSetByPersoIDandNB(playerId,nb)
        var Name = newset!!.name
        if(newset != null) {
            if (!Database.getStatics().getSetsData()!!.delete(newset)) {
                this.player!!.sendMessage("[ERROR] Se ha producido un error al eliminar el equipo rápido")
                return
            }
            this.player!!.sendMessage("Has eliminado el equipo rápido : " + Name)
        }
        else{
            this.player!!.sendMessage("[ERROR] El equipo rápido seleccionado no ha sido encontrado")
        }
        (World.world.getQuickSets() as java.util.Map<Int, *>).remove(newset!!.id)
    }

    private fun DemonisService(packet: String) {
        when (packet[2])
        {
            'N' -> {
                player!!.changePlayerName(packet)
            }
            'C' -> {
                createSet(packet.substring(3))
            }
            'U' -> {
                setSets(packet.substring(3))
            }
            'B' -> {
                deleteSet(packet.substring(3))
            }
        }
    }

    private fun showMonsterLoc(Idmonstre: String) {
        var Id = (Idmonstre).toInt()
        var maps = World.world.getMaps()
        for (map in maps) {
            var Monstres = map.getMobGroups()
            for (entry in Monstres.entries) {
                var mobGroup = entry.value
                for (entry2 in mobGroup.getMobs().entries) {
                    var mobGrade = entry2.value
                    if( mobGrade.template.getId() == Id ){
                        SocketManager.GAME_SEND_FLAG_PACKET((player)!!, map)
                        this.player!!.sendMessage("El monstruo ha sido encontrado en ["+ map.getX() + "," + map.getY() + "]")
                        return
                    }
                }

            }

        }
        this.player!!.sendMessage("El monstruo no ha sido encontrado en el mundo de los doce")
    }

    private fun showMonsterInfo(Idmonstre: String) {
        try {
            var Id = (Idmonstre).toInt()
            var Monstre = World.world.getMonstre(Id)
            var Drops = Monstre!!.getDrops()
            var drops = ""
            var formatter = DecimalFormat("#0.000")
            var FullPP = 0 
            var GroupSize = 1
            var chancebasesolo = 1.0
            for (drop in Drops) {
                if(!(drop.getisOnAllMob())) {

                    var prospecting = this.player!!.getProspection() / 100.0
                    if (prospecting < 1) prospecting = (1).toDouble()
                    var chanceSolo = 0.0
                    if(drop.isNoPPInfluence()) {
                        chanceSolo = drop.getPercentbyGrade(1) * Config.INSTANCE.RATE_DROP * chancebasesolo * 2
                    }
                    else{
                        chanceSolo = drop.getPercentbyGrade(1) * prospecting * Config.INSTANCE.RATE_DROP * chancebasesolo * 2
                    }
                    var itemId = drop.getObjectId()
                    var seuils = ""
                    var level = 1
                    if(drop.getLevel() != -1)
                        level = drop.getLevel()
                    when (drop.getAction()) {
                        -2, -1 -> {
                            seuils = "Sin condiciones"
                        }
                        1 -> {
                            seuils = "Cazador nivel" + level
                        }
                        2 -> {
                            seuils = "Mapa específico"
                        }
                        3 -> {
                            seuils = "Alignement "
                            when (drop.getCondition()) {
                                "0" -> {
                                    seuils += "Neutre"
                                }
                                "1" -> {
                                    seuils += "Bontarien"
                                }
                                "2" -> {
                                    seuils += "Brakmarien"
                                }
                                "3" -> {
                                    seuils += "Seriane"
                                }
                            }

                        }
                        4 -> {
                            seuils = "Tener la misión "+drop.getCondition()
                        }
                        5 -> {
                            seuils = "Drop 1 fois"
                        }
                        6 -> {
                            seuils = "Tener el objeto "+World.world.getObjTemplate((drop.getCondition()).toInt())!!.getName()
                        }
                        7 -> {
                            seuils = "Mapa específico, 1 vez"
                        }
                        8 -> {
                            seuils = "Sin condiciones"
                        }
                        9 -> {
                            seuils = "Map Dj Mino"
                        }
                        10 -> {
                            seuils = "Dificultad "+drop.getCondition()
                            if(drop.getCondition().equals("4"))
                                seuils = "Dificultad Hotomanía"
                        }
                        999 -> {
                            seuils = "Sin condiciones"
                        }
                        else -> {
                            seuils = "Sin condiciones"
                        }
                    }

                    var percent = ""
                    if(chanceSolo > 100){
                        chanceSolo = 100.0
                    }
                    percent = ((chanceSolo).toString()+"")
                    var quantite = ""
                    var objectTemplate = World.world.getObjTemplate(drop.getObjectId())
                    if( ArrayUtils.contains( Constant.FILTER_RESSOURCES, objectTemplate!!.getType() ) && (objectTemplate!!.getType() != Constant.ITEM_TYPE_CLEFS) && (objectTemplate!!.getId() != 12885) ) {
                        quantite = "1 a " + Config.INSTANCE.RATE_DROP +" + dif por monstruo"
                    }
                    else{
                        quantite = "1 por monstruo"
                    }
                    drops +=(itemId).toString()+ "," + seuils + "#" + percent + "#" + quantite + ";"
                }
                else{
                    //println("Etrange" + drop.getObjectId())
                }
            }
            if(drops.length>0){
                drops = drops.substring(0,drops.length-1)
            }
            var gradeString = ""
            var grades = Monstre!!.getGrades()
            for (entry in grades.entries) {
                var actualgrade = entry.value
                var gradeinfo = ""
                var Life = actualgrade.getPdvMax()
                var PA = actualgrade.getPa()
                var PM = actualgrade.getPm()
                var Lvl = actualgrade.getLevel()
                var ResiStats = actualgrade.getStringResi()
                var Spells = actualgrade.getSpells()
                var SpellString = ""
                for (spell in Spells.entries) {
                    var sort =  spell.value
                    SpellString += sort.spellID
                    SpellString += "@"
                    SpellString +=  sort.level
                    SpellString += ","
                }
                if(SpellString.length>0){
                    SpellString = SpellString.substring(0,SpellString.length-1)
                }

                var Xp = actualgrade.getBaseXp()
                gradeinfo =(Life).toString()+ "~" + PA + "~" + PM + "~" + Lvl + "," + ResiStats + "~" +  SpellString + "~" + (Xp*Config.INSTANCE.RATE_XP)
                gradeString += "|" + gradeinfo 
            }
            // La famille je no sé o ella es almacenado , je voy enviado 1 de base
            var packet =(Monstre!!.getId()).toString()+ "|" + (Monstre!!.getMinKamas()*Config.INSTANCE.RATE_KAMAS) +"-"+(Monstre!!.getMaxKamas()*Config.INSTANCE.RATE_KAMAS)  + "|" + drops + gradeString 
            //String paquete = "1|"+""
            SocketManager.send(this, "XE"+ packet)
        } catch (e: Exception) {
            e.printStackTrace()
            this.player!!.sendMessage( e.toString() )
        }
    }

    private fun bestiaireUse() {

        var packet = ""
        var zoneArea = this.player!!.getCurMap().getMobPossibles()
        for (mob in zoneArea) {
            var Id = mob.template.getId()
            var idS =(Id).toString()+""
            if(!packet.contains(idS) ) {
                packet +=(Id).toString()+ ","
            }
        }
        if(packet.length>0){
            packet = packet.substring(0,packet.length-1)
        }

        SocketManager.send(this, "XF"+ packet)
    }

    private fun searchByMonster(MonstreSearch: String) {

        var Monstre = MonstreSearch.trim().lowercase()
        //println(MonstreSearch)
        if(Monstre.length < 3){
            this.player!!.sendMessage("No has introducido suficientes caracteres para hacer una búsqueda")
        }
        else{
            var Monstres =	World.world.getMonstres()
            var packet = ""
            for (mob in Monstres) {
                var little = mob.getName()!!.lowercase()
                Monstre = Monstre.lowercase()
                if( ( little.contains(Monstre) || little.equals(Monstre)) && !(mob.getGrade(1)!!.getSpells().keys.isEmpty()) ){
                    var Id = mob.getId()
                    var idS = (Id).toString()+""
                    if(!packet.contains(idS) ) {
                        packet +=(Id).toString()+ ","
                    }
                }
            }

            if( packet.length <= 0){
                this.player!!.sendMessage("Ningún monstruo encontrado que se llame "+Monstre)
                SocketManager.send(this, "XR")
            }
            else{
                packet = packet.substring(0,packet.length-1)
                SocketManager.send(this, "XR"+ packet)
            }
        }
    }

    private fun searchByDrops(DropSearch: String) {
        var Drops = DropSearch.trim().lowercase()
        //println(Drops)
        if(Drops.length < 3){
            this.player!!.sendMessage("No has introducido suficientes caracteres para hacer una búsqueda")
            SocketManager.send(this, "Xr")
        }
        else{
            var Monstres = World.world.getMonstres()
            var packet = ""
            try{
                for (mob in Monstres) {
                    var dropofMonster = mob.getDrops()
                    for (Drop in dropofMonster) {
                        var ItemName = World.world.getObjTemplate(Drop.getObjectId())!!.getName().lowercase()
                        if( (ItemName.contains(Drops) || ItemName.equals(Drops)) && !(mob.getGrade(1)!!.getSpells().keys.isEmpty()) ){
                            //println("On a trouvé " +ItemName)
                            var Id = mob.getId()
                            var idS = (Id).toString()+""
                            if(!packet.contains(idS) ) {
                                packet +=(Id).toString()+ ","
                            }
                        }
                    }
                }
            }
            catch (e: Exception){
                e.printStackTrace()
            }
            if( packet.length <= 0){
                this.player!!.sendMessage("Ningún monstruo encontrado que dropee : "+ Drops)
                SocketManager.send(this, "Xr")
            }
            else{
                packet = packet.substring(0,packet.length-1)
                SocketManager.send(this, "Xr"+ packet)
            }
        }
    }

    /**
     * AccountPacket *
     */
    private fun parseAccountPacket(packet: String) {
        when (packet[1]) {
            'A' -> {
                addCharacter(packet)
            }
            'B' -> {
                boostStats(packet)
            }
            'D' -> {
                deleteCharacter(packet)
            }
            'E' -> {
                when (packet[2])
                {
                    'c' -> {
                        if(this.player!!.getFight() == null)
                        {
                            this.player!!.changeColor(packet)
                        }
                    }
                    'i' -> {
                        when (packet[3])
                        {
                            '1' -> {
                                MorphitemChange(packet, this.player)
                            }
                            '0' -> {
                                MorphItemDiscard(packet, this.player)
                            }
                        }
                    }
                }
                // GameClient.java:1766: el case 'E' no tiene break y cae en 'f'. El Java
                // responde a cada AE con la posición en cola (Af); se reproduce.
                getQueuePosition()
            }
            'f' -> {
                getQueuePosition()
            }
            'g' -> {
                getGifts(packet.substring(2))
            }
            'G' -> {
                attributeGiftToCharacter(packet.substring(2))
            }
            'i' -> {
                sendIdentity(packet)
            }
            'k' -> {
                //setKeyIndex((packet.substring(2), 16).toByte())
            }
            'L' -> {
                getCharacters(/*(packet.length == 2)*/)
            }
            'R' -> {
                retry((packet.substring(2)).toInt())
            }
            'p' -> {
                when (packet[2]) {
                    'c' -> {
                        if(!player!!.isMorph()) {
                            if(player!!.getFight() == null) {
                                player!!.Restat_Stats(true)
                                Database.getStatics().playerData!!.update(player!!)
                                SocketManager.GAME_SEND_MESSAGE(player!!, "Tus características y tu parchoteo han sido reiniciados.", "2997F1")
                            }
                            else{
                                SocketManager.GAME_SEND_MESSAGE(player!!, "No puedes restat en combate", "B9121B")
                            }
                        }
                        else{
                            SocketManager.GAME_SEND_MESSAGE(player!!, "No puedes restat en el estado actual", "B9121B")
                        }
                    }
                    'k' -> {
                        if(!player!!.isMorph()) {
                            if(player!!.getFight() == null) {
                                player!!.Restat_Stats(false)
                                Database.getStatics().playerData!!.update(player!!)
                                SocketManager.GAME_SEND_MESSAGE(player!!, "Tus características han sido reiniciadas conservando tu parchoteo.", "2997F1")
                            }
                            else{
                                SocketManager.GAME_SEND_MESSAGE(player!!, "No puedes restat en combate", "B9121B")
                            }
                        }
                        else{
                            SocketManager.GAME_SEND_MESSAGE(player!!, "No puedes restat en el estado actual", "B9121B")
                        }
                    }
                    's' -> {
                        var id = (packet.substring(3)).toInt()
                        if (player!!.NerfSpell(id))
                        {
                            SocketManager.GAME_SEND_MESSAGE(player!!, "Tu hechizo ha bajado bien un nivel y tus puntos de hechizo devueltos.", "2997F1")

                        }
                        else
                        {
                            SocketManager.GAME_SEND_MESSAGE(player!!, "Tu hechizo no ha sido bajado de nivel, se ha producido un error.", "2997F1")

                        }
                    }
                }
            }
            'S' -> {
                setCharacter(packet)
            }
            'T' -> {
                sendTicket(packet)
            }
            'V' -> {
                requestRegionalVersion()
            }
            'P' -> {
                var name = NameGenerator.nameGenerator
                        .compose((java.lang.Math.random() * 3 + Formulas.getRandomValue(1, 5)).toInt())
                SocketManager.send(this, "APK" + name)
            }
        }
    }

    private fun addCharacter(packet: String) {
        var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
        if (Database.getStatics().playerData!!.exist(infos[0])) {
            SocketManager.GAME_SEND_NAME_ALREADY_EXIST(this)
            return
        }
        //Validation du nom du this.playernnage
        var isValid = true
        var name = infos[0].lowercase()
        //V?rifie primero si él contiene de termes d?acaba
        if (name.length > 20 || name.length < 3 || name.contains("modo") || name.contains("admin") || name.contains("putain") || name.contains("administrateur") || name.contains("puta")) {
            isValid = false
        }

        //Si el nombre pasada el prueba, se v?rifie que los caract?re entr? su correcto.
        if (isValid) {
            var tiretCount = 0
            var exLetterA = ' '
            var exLetterB = ' '
            for (curLetter in name.toCharArray()) {
                if (!((curLetter >= 'a' && curLetter <= 'z') || curLetter == '-')) {
                    isValid = false
                    break
                }
                if (curLetter == exLetterA && curLetter == exLetterB) {
                    isValid = false
                    break
                }
                if (curLetter >= 'a' && curLetter <= 'z') {
                    exLetterA = exLetterB
                    exLetterB = curLetter
                }
                if (curLetter == '-') {
                    if (tiretCount >= 1) {
                        isValid = false
                        break
                    } else {
                        tiretCount++
                    }
                }
            }
        }
        //Si el nombre es inválido
        if (!isValid) {
            SocketManager.GAME_SEND_NAME_ALREADY_EXIST(this)
            return
        }
        if (this.account!!.players.size >= 5) {
            SocketManager.GAME_SEND_CREATE_PERSO_FULL(this)
            return
        }
        if (this.account!!.createPlayer(infos[0], (infos[2]).toInt(), (infos[1]).toInt(), (infos[3]).toInt(), (infos[4]).toInt(), (infos[5]).toInt())) {
            SocketManager.GAME_SEND_CREATE_OK(this)
            SocketManager.GAME_SEND_PERSO_LIST(this, (this.account!!.players as java.util.Map<Int, Player>), this.account!!.getSubscribeRemaining())
        } else {
            SocketManager.GAME_SEND_CREATE_FAILED(this)
        }
    }

    private fun boost(packet: String) {
        try {
            var stat = -1
            if (this.player!!.getMorphMode()) {
                this.player!!.sendMessage("¡Estás encarnado, no puedes añadirte puntos de característica!")
                return
            }

            if (packet.substring(2).contains(";")) {
                stat = java.util.regex.Pattern.compile(";").split(packet.substring(2))[0].toInt()
                if (stat > 0) {
                    var code = 0
                    code = java.util.regex.Pattern.compile(";").split(packet.substring(2))[1].toInt()
                    if (code < 0)
                        return
                    if (this.player!!.get_capital() < code)
                        code = this.player!!.get_capital()
                    this.player!!.boostStatFixedCount(stat, code)
                }
            } else {
                stat = java.util.regex.Pattern.compile("/u000A").split(packet.substring(2))[0].toInt()
                this.player!!.boostStat(stat, true)
            }
        } catch (e: NumberFormatException) {
            e.printStackTrace()
        }
    }

    private fun boostStats(packet: String) {
        // Format 1.43.7 (cf. AS2 Account.as) : AB<bonusID>|<quantity>
        var stat = 0
        var capital = 1
        try {
            var parts = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
            stat = (parts[0]).toInt()
            if (parts.size > 1) capital = (parts[1]).toInt()
        } catch (e: Exception) {
            e.printStackTrace()
            SocketManager.GAME_SEND_MESSAGE((this.player)!!, "Boost inválido")
            return
        }
        this.player!!.boostStats2(stat, capital)
    }

    private fun deleteCharacter(packet: String) {
        var split = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
        var GUID = (split[0]).toInt()
        var answer = if (split.size > 1) split[1] else ""
        if (this.account!!.players.containsKey(GUID) && !this.account!!.players.get(GUID)!!.isOnline) {
            if (this.account!!.players.get(GUID)!!.level < 20 || (this.account!!.players.get(GUID)!!.level >= 20 && answer.equals(this.account!!.answer.replace(" ", "%20")))) {
                this.account!!.deletePlayer(GUID)
                SocketManager.GAME_SEND_PERSO_LIST(this, (this.account!!.players as java.util.Map<Int, Player>), this.account!!.getSubscribeRemaining())
            } else {
                SocketManager.GAME_SEND_DELETE_PERSO_FAILED(this)
            }
        } else {
            SocketManager.GAME_SEND_DELETE_PERSO_FAILED(this)
        }
    }

    private fun getQueuePosition() {
        SocketManager.MULTI_SEND_Af_PACKET(this, 1, 1, 1, 1)
        //SocketManager.MULTI_SEND_Af_PACKET(this, this.queuePlace.getPlace(), QueueThreadPool.executor.getQueue().size, 0, 1)
    }

    private fun getGifts(packet: String) {
        when (packet.uppercase()) {
            "FR" -> this.language = Lang.FRENCH
            "EN" -> this.language = Lang.ENGLISH
            "ES" -> this.language = Lang.SPANISH
            else -> this.language = Lang.ENGLISH
        }

        var gifts = Database.getDynamics().giftData!!.getByAccount(this.account!!.id)
        if (gifts == null)
            return
        if (!gifts.isEmpty()) {
            var data = ""
            var item = -1
            for (`object` in java.util.regex.Pattern.compile(";").split(gifts)) {
                var id = (`object`.javaSplit(",")[0]).toInt()
                var qua = (`object`.javaSplit(",")[1]).toInt()

                if (data.isEmpty()) data = "1~" + java.lang.Integer.toString(id, 16) + "~" + java.lang.Integer.toString(qua, 16) + "~~" + World.world.getObjTemplate(id)!!.getStrTemplate()
                else data += ";1~" + java.lang.Integer.toString(id, 16) + "~" + java.lang.Integer.toString(qua, 16) + "~~" + World.world.getObjTemplate(id)!!.getStrTemplate()
                if (item == -1) item = id
            }
            SocketManager.GAME_SEND_Ag_PACKET(this, item, data)
        }
    }

    private fun attributeGiftToCharacter(packet: String) {
        var infos = java.util.regex.Pattern.compile("\\|").split(packet)
        var template = (infos[0]).toInt()
        var player = World.world.getPlayer((infos[1]).toInt())
        if (player == null)
            return

        var gifts = Database.getDynamics().giftData!!.getByAccount(this.account!!.id)
        if (gifts!!.isEmpty())
            return

        for (data in java.util.regex.Pattern.compile(";").split(gifts)) {
            var split = java.util.regex.Pattern.compile(",").split(data)
            var id = (split[0]).toInt()
            if (id == template) {
                var qua = (split[1]).toInt()
                var jp = (split[2]).toInt()
                var obj: GameObject? = null
                if (qua == 1) {
                    obj = World.world.getObjTemplate(template)!!.createNewItem(qua, (jp == 1),0)
                    if (player!!.addObjet((obj)!!, true))
                        World.world.addGameObject((obj)!!, true)
                    if(obj!!.getTemplate().getType() == Constant.ITEM_TYPE_CERTIF_MONTURE)
                        obj!!.setMountStats(player, null, true).setToMax()
                    var str1 =(id).toString()+ "," + qua + "," + jp
                    var str2 =(id).toString()+ "," + qua + "," + jp + ";"
                    var str3 = ";" + id + "," + qua + "," + jp
                    gifts = gifts!!.replace(str2, "").replace(str3, "").replace(str1, "")
                } else {
                    obj = World.world.getObjTemplate(template)!!.createNewItem(1, (jp == 1),0)
                    if (player!!.addObjet((obj)!!, true))
                        World.world.addGameObject((obj)!!, true)
                    if(obj!!.getTemplate().getType() == Constant.ITEM_TYPE_CERTIF_MONTURE)
                        obj!!.setMountStats(player, null, true).setToMax()
                    var str1 =(id).toString()+ "," + qua + "," + jp
                    var str2 =(id).toString()+ "," + qua + "," + jp + ";"
                    var str3 = ";" + id + "," + qua + "," + jp
                    var cstr1 =(id).toString()+ "," + (qua - 1) + "," + jp
                    var cstr2 =(id).toString()+ "," + (qua - 1) + "," + jp + ";"
                    var cstr3 = ";" + id + "," + (qua - 1) + "," + jp
                    gifts = gifts!!.replace(str2, cstr2).replace(str3, cstr3).replace(str1, cstr1)
                }
                Database.getDynamics().giftData!!.update(player!!.getAccID(), (gifts)!!)
            }
        }

        Database.getStatics().playerData!!.update(player)
        if (gifts!!.isEmpty())
            player!!.send("AG")
        else {
            this.getGifts("")
            player!!.send("AG")
        }
    }

    private fun sendIdentity(packet: String) {}

    private fun getCharacters() {
        this.account!!.gameClient = this
        for (player in this.account!!.players.values) {
            if (player != null)
                if (player!!.fight != null && player!!.fight!!.getFighterByPerso(player) != null) {
                    this.player = player
                    this.player!!.OnJoinGame()
                    return
                }
        }

        SocketManager.GAME_SEND_PERSO_LIST(this, (this.account!!.players as java.util.Map<Int, Player>), this.account!!.getSubscribeRemaining())
    }

    private fun retry(id: Int) {
        var player = this.account!!.players.get(id)
        if(player != null) {
            player!!.revive()
            SocketManager.GAME_SEND_PERSO_LIST(this, (this.account!!.players as java.util.Map<Int, Player>), this.account!!.getSubscribeRemaining())
        } else {
            this.getSession().write("BN")
        }
    }

    private fun setCharacter(packet: String) {
        var id = (packet.substring(2)).toInt()
        if (this.account!!.players.get(id) != null) {
            this.player = this.account!!.players.get(id)
            this.logger = LoggerFactory.getLogger(this.player!!.getName())
            if (this.player != null) {
                if (this.player!!.isDead().toInt() == 1 && Config.INSTANCE.HEROIC)
                    this.getSession().write("BN")
                else
                    this.player!!.OnJoinGame()
                return
            }
        }
        SocketManager.GAME_SEND_PERSO_SELECTION_FAILED(this)
    }

    private fun sendTicket(packet: String) {
        try {
            var id = (packet.substring(2)).toInt()
            this.account = GameServer.getAndDeleteWaitingAccount(id)
            if (this.account == null) {
                SocketManager.GAME_SEND_ATTRIBUTE_FAILED(this)
                this.kick()
            } else {
                logger = LoggerFactory.getLogger(this.account!!.name)
                var ip = java.util.regex.Pattern.compile(":").split(this.session!!.getRemoteAddress().toString().substring(1))[0]
                if(this.account!!.gameClient != null)
                    this.account!!.gameClient!!.kick()
                this.account!!.gameClient = this
                this.account!!.currentIp = ip
                Database.getStatics().accountData!!.setLogged(this.account!!.id, 1)
                //logger.info("new account connected {} ", this.account.getName() + " > " + ip)
                if (Logging.USE_LOG)
                Logging.getInstance().write("AccountIpConnect", this.account!!.name + " > " + ip)
                if(Config.INSTANCE.ENCRYPT_PACKET){
                    //String key = generateKey()
                    this.getSession().write("ATK18fd8ad4a38cdd0432248a76f8f148ceb")
                    this.preparedKeys = common.CryptManager.prepareKey("8fd8ad4a38cdd0432248a76f8f148ceb")
                } else {
                    this.getSession().write("ATK0")
                }
            }
        } catch (e: Exception) {
            e.printStackTrace()
            SocketManager.GAME_SEND_ATTRIBUTE_FAILED(this)
            this.kick()
        }
    }

    private fun requestRegionalVersion() {
        SocketManager.GAME_SEND_AV0(this)
    }

    /** Fin Cuenta Paquete **/
    /**
     * Basics Paquete *
     */
    private fun parseBasicsPacket(packet: String) {
        when (packet[1]) {
            'A' -> {
                authorisedCommand(packet)
            }
            'D' -> {
                getDate()
            }
            'K' -> {
                this.send("BN")
            }
            'M' -> {
                tchat(packet)
            }
            'R', 'W' -> {
                whoIs(packet)
            }
            'S' -> {
                this.player!!.useSmiley(packet.substring(2))
            }
            'Y' -> {
                chooseState(packet)
            }
            'a' -> {
                if (packet[2] == 'M')
                    goToMap(packet)
            }
        }
    }

    private fun authorisedCommand(packet: String) {
        if (this.adminUser == null) this.adminUser = CommandAdmin((this.player)!!)
        if (this.player!!.getGroupe() == null || this.getPlayer() == null) {
            //this.getAccount().getGameClient().kick()
            return
        }

        if (Logging.USE_LOG)
            Logging.getInstance().write("CommandAdmin", this.getAccount().currentIp + " : " + this.getAccount().name + " > " + this.getPlayer().getName() + " > " + packet.substring(2))
        this.adminUser!!.apply(packet)
    }

    private fun getDate() {
        var calendar = GregorianCalendar()
        calendar.setTime(Date())
        this.send("BD" + calendar.get(Calendar.YEAR) + "|" + calendar.get(Calendar.MONTH) + "|" + calendar.get(Calendar.DAY_OF_MONTH))
        this.send("BT" + (calendar.getTime().getTime() + 3600000))
        //"BT" + (Date().getTime() + 3600000 * 2)
        //send(out, packet)
        //SocketManager.GAME_SEND_SERVER_HOUR(this)
    }

    private fun tchat(packet: String) {
        var packet = packet
        var msg: String? = null
        var lastMsg = ""
        if (this.player!!.getAccount() != null && this!!.player!!.isMuted()) {
            var remaining = (((this.getAccount().muteTime).toShort() - System.currentTimeMillis()) / 60000)
            this.player!!.send("Im117;" + this.getAccount().mutePseudo + "~" + remaining)
            return
        }

        if (this.player!!.getCurMap() != null) {
            if (this.player!!.getCurMap().isMute() && this!!.player!!.getGroupe() == null) {
                this.player!!.sendServerMessage("El mapa está silenciado actualmente.")
                return
            }
        }

        packet = packet.replace("<", "")
        packet = packet.replace(">", "")
        if (packet.length < 6)
            return

        when (packet[2]) {
            //casilla '?':// Unknow

            //    break
            '*' -> {
                if (System.currentTimeMillis() - timeLastChatMsg < 500) {
                    this.send("M10")
                    return
                }
                timeLastChatMsg = System.currentTimeMillis()
                if (!this.player!!.get_canaux().contains(packet[2] + ""))
                    return

                msg = java.util.regex.Pattern.compile("\\|").split(packet,  2)[1]
                if (CommandPlayer.analyse(this.player!!, msg)) {
                    this.player!!.send("BN")
                    return
                }
                if (msg.equals(lastMsg)) {
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "184")
                    return
                }
                if (this.player!!.isSpec() && this.player!!.getFight() != null) {
                    var team = this.player!!.getFight().getTeamId(this.player!!.getId())
                    if (team == -1)
                        return
                    SocketManager.GAME_SEND_cMK_PACKET_TO_FIGHT(this.player!!.getFight(), team, "#", this.player!!.getId(), this.player!!.getName(), msg)
                    return
                }
                if (Logging!!.USE_LOG)
                    Logging!!.getInstance().write("DefaultMessage", this.player!!.getName() + " > Map " + this.player!!.getCurMap().getId() + " > " + msg)
                if (this.player!!.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                    if (this!!.player!!.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate().getId() == 10844)
                        msg = Formulas!!.translateMsg(msg)
                if (this.player!!.getFight() == null)
                    SocketManager.GAME_SEND_cMK_PACKET_TO_MAP(this.player!!.getCurMap(), "", this.player!!.getId(), this.player!!.getName(), msg)
                else
                    SocketManager.GAME_SEND_cMK_PACKET_TO_FIGHT(this.player!!.getFight(), 7, "", this.player!!.getId(), this.player!!.getName(), msg)
                }
            '^' -> {
                msg = java.util.regex.Pattern.compile("\\|").split(packet,  2)[1]
                var x: Long = 0
                x = System.currentTimeMillis() - timeLastIncarnamMsg
                if (x < 30000) {
                    x = (30000 - x) / 1000 //Gato antiflood
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "0115;" + ((java.lang.Math.ceil((x).toDouble())).toInt() + 1))
                    return
                }
                if (msg.equals(lastMsg)) {
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "184")
                    return
                }
                if (this.player!!.getLevel() > 150)
                    return
                timeLastIncarnamMsg = System.currentTimeMillis()
                msg = java.util.regex.Pattern.compile("\\|").split(packet,  2)[1]
                lastMsg = msg
                if (this.player!!.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                    if ((this.player!!.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate()!!.getId())== 10844)
                        msg = Formulas.translateMsg(msg)
                SocketManager.GAME_SEND_cMK_PACKET_INCARNAM_CHAT(this.player!!, "^", this.player!!.getId(), this.player!!.getName(), msg)
                }
            '#' -> {
                if (!this!!.player!!.get_canaux().contains(packet[2] + ""))
                    return
                if (this.player!!.getFight() != null) {
                    msg = java.util.regex.Pattern.compile("\\|").split(packet,  2)[1]
                    var team = this.player!!.getFight().getTeamId(this.player!!.getId())
                    if (team == -1)
                        return
                    if (Logging!!.USE_LOG)
                        Logging!!.getInstance().write("TeamMessage", this.player!!.getName() + " > " + this.player!!.getFight() + " > " + msg)
                    if (this.player!!.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                        if (this.player!!.getObjetByPos(Constant!!.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate()!!.getId() == 10844)
                            msg = Formulas.translateMsg(msg)
                    SocketManager.GAME_SEND_cMK_PACKET_TO_FIGHT(this.player!!.getFight(), team, "#", this.player!!.getId(), this.player!!.getName(), msg)
                }

                }
            '$' -> run {
                if (!this!!.player!!.get_canaux().contains(packet[2] + ""))
                    return
                if (this.player!!.getParty() == null)
                    return@run
                msg = java.util.regex.Pattern.compile("\\|")!!.split(packet,  2)[1]
                if (Logging!!.USE_LOG)
                    Logging!!.getInstance().write("PartyMessage", this.player!!.getName() + " > " + this.player!!.getParty() + " > " + msg)
                if (this.player!!.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                    if (this.player!!.getObjetByPos(Constant!!.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate()!!.getId() == 10844)
                        msg = Formulas.translateMsg(msg)
                SocketManager.GAME_SEND_cMK_PACKET_TO_GROUP(this.player!!.getParty()!!, "$", this.player!!.getId(), this.player!!.getName(), msg)
                }
            ':' -> {
                if (!this.player!!.get_canaux().contains(packet[2] + ""))
                    return
                var l: Long = 0
                if (this.player!!.isInAreaNotSubscribe()) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this.player!!.getGameClient(), 'S')
                    return
                }
                if (this.player!!.cantCanal()) {
                    SocketManager.GAME_SEND_MESSAGE(this.player!!, "¡No tienes permiso para hablar en este canal!", "B9121B")
                } else if (this.player!!.isInPrison()) {
                    SocketManager!!.GAME_SEND_MESSAGE(this.player!!, "¡Estás en prisión, imposible hablar en este canal!", "B9121B")
                } else {
                    if (this.player!!.getGroupe() == null) {
                        l = System.currentTimeMillis() - timeLastTradeMsg
                        if (l < 50000) {
                            l = (50000 - l) / 1000 //Se cálculo la diff?rence en segundos
                            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "0115;" + ((java.lang.Math.ceil((l).toDouble())).toInt() + 1))
                            return
                        }
                    }
                    timeLastTradeMsg = System.currentTimeMillis()
                    msg = java.util.regex.Pattern.compile("\\|")!!.split(packet,  2)[1]
                    if (Logging!!.USE_LOG)
                        Logging!!.getInstance().write("TradeMessage", this.player!!.getName() + " > " + msg)
                    if (this.player!!.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                        if ((this.player!!.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate()!!.getId())== 10844)
                            msg = Formulas.translateMsg(msg)
                    SocketManager.GAME_SEND_cMK_PACKET_TO_ALL(this.player!!, ":", this.player!!.getId(), this.player!!.getName(), msg)
                }
                }
            '@' -> {
                if (this.player!!.getGroupe() == null)
                    return
                msg = java.util.regex.Pattern.compile("\\|")!!.split(packet,  2)[1]
                if (Logging!!.USE_LOG)
                    Logging.getInstance().write("AdminMessage", this.player!!.getName() + " > " + msg)
                SocketManager.GAME_SEND_cMK_PACKET_TO_ADMIN("@", this.player!!.getId(), this.player!!.getName(), msg)
                }
            '?' -> {
                if (!this!!.player!!.get_canaux().contains(packet[2] + ""))
                    return
                if (this.player!!.isInAreaNotSubscribe()) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this.player!!.getGameClient(), 'S')
                    return
                }
                var j: Long = 0
                if (this.player!!.cantCanal()) {
                    SocketManager.GAME_SEND_MESSAGE(this.player!!, "¡No tienes permiso para hablar en este canal!", "B9121B")
                } else if (this.player!!.isInPrison()) {
                    SocketManager!!.GAME_SEND_MESSAGE(this.player!!, "¡Estás en prisión, imposible hablar en este canal!", "B9121B")
                } else {
                    if (this.player!!.getGroupe() == null) {
                        j = System.currentTimeMillis() - timeLastRecrutmentMsg
                        if (j < 40000){
                            j = (40000 - j) / 1000 //Se cálculo la diff?rence en segundos
                            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "0115;" + ((java.lang.Math.ceil((j).toDouble())).toInt() + 1))
                            return
                        }
                    }
                    timeLastRecrutmentMsg = System.currentTimeMillis()
                    msg = java.util.regex.Pattern.compile("\\|")!!.split(packet,  2)[1]
                    if (Logging!!.USE_LOG)
                        Logging!!.getInstance().write("RecruitmentMessage", this!!.player!!.getName() + " > " + msg)
                    if (this.player!!.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                        if ((this.player!!.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate()!!.getId())== 10844)
                            msg = Formulas.translateMsg(msg)
                    SocketManager.GAME_SEND_cMK_PACKET_TO_ALL(this.player!!, "?", this.player!!.getId(), this.player!!.getName(), msg)
                }
                }
            '%' -> {
                if (!this!!.player!!.get_canaux().contains(packet[2] + ""))
                    return
                if (this.player!!.getGuild() == null)
                    return
                msg = java.util.regex.Pattern.compile("\\|")!!.split(packet,  2)[1]
                if (Logging!!.USE_LOG)
                    Logging!!.getInstance().write("GuildMessage", this.player!!.getName() + " > " + this.player!!.get_guild()!!.name + " > " + msg)
                if (this.player!!.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                    if ((this.player!!.getObjetByPos(Constant!!.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate()!!.getId())== 10844)
                        msg = Formulas.translateMsg(msg)
                SocketManager.GAME_SEND_cMK_PACKET_TO_GUILD((this.player!!.getGuild())!!, "%", this.player!!.getId(), this.player!!.getName(), msg)
                }
            '!' -> {
                if (!this!!.player!!.get_canaux().contains(packet[2] + ""))
                    return
                if (this.player!!.isInAreaNotSubscribe()) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this.player!!.getGameClient(), 'S')
                    return
                }
                if (this.player!!.get_align().toInt() == 0)
                    return
                if (this.player!!.getDeshonor() >= 1) {
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "183")
                    return
                }
                var k: Long = 0
                k = System.currentTimeMillis() - timeLastAlignMsg
                if (k < 30000) {
                    k = (30000 - k) / 1000 //Se cálculo la diff?rence en segundos
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "0115;" + ((java.lang.Math.ceil((k).toDouble())).toInt() + 1))
                    return
                }
                timeLastAlignMsg = System.currentTimeMillis()
                msg = java.util.regex.Pattern.compile("\\|")!!.split(packet,  2)[1]
                if (Logging!!.USE_LOG)
                    Logging!!.getInstance().write("AlignMessage", this.player!!.getName() + " > " + msg)
                if (this.player!!.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                    if (this.player!!.getObjetByPos(Constant!!.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate().getId() == 10844)
                        msg = Formulas.translateMsg(msg)
                SocketManager.GAME_SEND_cMK_PACKET_TO_ALIGN("!", this.player!!.getId(), this.player!!.getName(), msg, this.player!!)
                }
            else -> {
                var nom = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[0]
                msg = java.util.regex.Pattern.compile("\\|").split(packet,  2)[1]
                if (!(nom.length <= 1)) {
                    var target = World.world.getPlayerByName(nom)
                    if (target == null || target.getAccount() == null || target.getGameClient() == null) {
                        SocketManager.GAME_SEND_CHAT_ERROR_PACKET(this, nom)
                        return
                    }
                    if (target.getAccount().isEnemyWith(this.player!!.getAccount().id) || !target.isDispo(this.player!!)) {
                        SocketManager.GAME_SEND_Im_PACKET(this.player!!, "114;" + target.getName())
                        return
                    }
                    if (msg.equals(lastMsg)) {
                        SocketManager.GAME_SEND_Im_PACKET(this.player!!, "184")
                        return
                    }
                    if (this.player!!.getGroupe() == null && target.isInvisible()) {
                        SocketManager.GAME_SEND_CHAT_ERROR_PACKET(this, nom)
                        return
                    }
                    if (target.mpToTp) {
                        if (this!!.player!!.getFight() != null)
                            return
                        this.player!!.thatMap = this.player!!.getCurMap().getId().toInt()
                        this.player!!.thatCell = this.player!!.getCurCell()!!.getId()
                        this.player!!.teleport(target.getCurMap().getId(), target.getCurCell()!!.getId())
                        return
                    }

                    if (Logging!!.USE_LOG)
                        Logging!!.getInstance().write("PrivateMessage", this.player!!.getName() + " a " + target.getName() + " > " + msg)
                    if (this.player!!.getObjetByPos(Constant.ITEM_POS_ROLEPLAY_BUFF) != null)
                        if (this.player!!.getObjetByPos(Constant!!.ITEM_POS_ROLEPLAY_BUFF)!!.getTemplate().getId() == 10844)
                            msg = (Formulas.translateMsg(msg))!!
                    SocketManager.GAME_SEND_cMK_PACKET(target, "F", this.player!!.getId(), this.player!!.getName(), msg)
                    SocketManager.GAME_SEND_cMK_PACKET(this.player!!, "T", target.getId(), target.getName(), msg)
                    if(target.getAccount().isMuted())
                        this.send("Im0168;" + target.getName() + "~" + target.getAccount().muteTime)
                }
            }
        }
    }

    private fun whoIs(packet: String) {
        var packet = packet
        packet = packet.substring(2)
        var player = World.world.getPlayerByName(packet)
        if (player == null) {
            if (packet.isEmpty())
                SocketManager.GAME_SEND_BWK((this.player)!!, this.player!!.getAccount().pseudo + "|1|" + this.player!!.getName() + "|" + (if (this.player!!.getCurMap().getSubArea() != null) this.player!!.getCurMap().getSubArea()!!.area!!.id else "-1"))
            else
                this.player!!.send("PIEn" + packet)
        } else {
            if (!player!!.isOnline()) {
                this.player!!.send("PIEn" + player!!.getName())
                return
            }
            if (this.player!!.getAccount().isFriendWith(player!!.getId()))
                SocketManager.GAME_SEND_BWK(this.player!!, player!!.getAccount().pseudo + "|1|" + player!!.getName() + "|" + (if (player!!.getCurMap().getSubArea() != null) player!!.getCurMap().getSubArea()!!.area!!.id else "-1"))
            else if (player == this.player)
                SocketManager.GAME_SEND_BWK(this.player!!, this.player!!.getAccount().pseudo + "|1|" + this.player!!.getName() + "|" + (if (this.player!!.getCurMap().getSubArea() != null) this.player!!.getCurMap().getSubArea()!!.area!!.id else "-1"))
            else
                SocketManager.GAME_SEND_BWK(this.player!!, player!!.getAccount().pseudo + "|1|" + player!!.getName() + "|-1")
        }
    }

    private fun chooseState(packet: String) {
        when (packet[2]) {
            'A' -> {
                if (this.player!!._isAbsent) {
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "038")
                    this.player!!._isAbsent = false
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "037")
                    this.player!!._isAbsent = true
                }
            }
            'I' -> {
                if (this.player!!._isInvisible) {
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "051")
                    this.player!!._isInvisible = false
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "050")
                    this.player!!._isInvisible = true
                }
            }
        }
    }

    // T?l?portation de MJ
    private fun goToMap(packet: String) {
        if (this.player == null || this.player!!.getGroupe() == null)
            return
        if (this.player!!.getGroupe()?.isPlayer() == true)
            return

        var datas = packet.substring(3)
        if (datas.isEmpty())
            return
        var coordinates = java.util.regex.Pattern.compile(",").split(datas)
        if (coordinates.size < 2)
            return
        var MapX: Int = 0
        var MapY: Int = 0
        try {
            // (Accepte).toInt() également une coordonnée décimale issue d'un atlas redimensionné.
            MapX = (java.lang.Math.round(coordinates[0].toDouble())).toInt()
            MapY = (java.lang.Math.round(coordinates[1].toDouble())).toInt()
        } catch (ignored: NumberFormatException) {
            return
        }
        if (!tryDirectMapTeleport(MapX, MapY)) {
            this.player!!.sendMessage("<b>Teletransporte MJ :</b> ningún mapa de superficie jugable en [" + MapX + "," + MapY + "].")
        }
    }

    private fun tryDirectMapTeleport(mapX: Int, mapY: Int): Boolean {
        if (this.player == null || this.player!!.getFight() != null)
            return false
        var pool = getDirectTeleportCandidates(mapX, mapY)
        for (candidate in pool) {
            if (candidate == null)
                continue
            var candidateCell = candidate.getRandomFreeCellId()
            if (candidateCell >= 0 && candidate.getCase(candidateCell) != null) {
                this.player!!.teleportWithFollowers(this.player!!, candidate.getId(), candidateCell)
                return true
            }
        }
        return false
    }

    /** Fin Basics Paquete **/
    /**
     * Conquest Paquete *
     */
    private fun parseConquestPacket(packet: String) {
        when (packet[1]) {
            'b' -> {
                requestBalance()
            }
            'B' -> {
                getAlignedBonus()
            }
            'W' -> {
                worldInfos(packet)
            }
            'I' -> {
                prismInfos(packet)
            }
            'F' -> {
                prismFight(packet)
            }
        }
    }

    fun requestBalance() {
        if(this.player!!.getCurMap().getSubArea()!!.alignement == this.player!!.get_align().toInt()) {
            SocketManager.SEND_Cb_BALANCE_CONQUETE(this.player!!,(World.world.getBalanceWorldPercent((this.player!!.get_align()).toInt())).toString()+ ";" + World.world.getBalanceWorldNew((this.player!!.get_align()).toInt()))
        }
        else{
            SocketManager.SEND_Cb_BALANCE_CONQUETE(this.player!!,(World.world.getBalanceWorldPercent((this.player!!.get_align()).toInt())).toString()+ ";"+0)
        }
    }

    fun getAlignedBonus() {
        var porc = World.world.getBalanceWorldNew((this.player!!.get_align()).toInt())
        var porcN = (((java.lang.Math.rint((player!!.getGrade())!! / 2.5) + 1)) * 4)
         porcN = 1.0 + porcN/100
        SocketManager.SEND_CB_BONUS_CONQUETE(this.player!!,(porc).toString()+ "," + porc + "," + porc + ";" + porcN + "," + porcN + "," + porcN + ";")
    }

    private fun worldInfos(packet: String) {
        when (packet[2]) {
            'J' -> {
                SocketManager.SEND_CW_INFO_WORLD_CONQUETE((this.player)!!, World.world.PrismesGeoposition((this.player!!.get_align()).toInt()))
            }
            'V' -> {
                SocketManager.SEND_CW_INFO_WORLD_CONQUETE((this.player)!!, World.world.PrismesGeoposition(1))
                SocketManager.SEND_CW_INFO_WORLD_CONQUETE((this.player)!!, World.world.PrismesGeoposition(2))
            }
        }
    }

    private fun prismInfos(packet: String) {
        if (packet[2] == 'J' || packet[2] == 'V') {
            when (packet[2]) {
                'J' -> {
                    var prism = World.world.getPrisme(this.player!!.getCurMap().getSubArea()!!.prismId)
                    if (prism != null) {
                        Prism.parseAttack(this.player!!)
                        Prism.parseDefense(this.player!!)
                    }
                    SocketManager.SEND_CIJ_INFO_JOIN_PRISME(this.player!!, this.player!!.parsePrisme())
                }
            }
        }
    }

    private fun prismFight(packet: String) {
        when (packet[2]) {
            'J' -> {
                if (this.player!!.isInPrison())
                    return

                var PrismeID = this.player!!.getCurMap().getSubArea()!!.prismId
                var prism = World.world.getPrisme(PrismeID)
                if (prism == null)
                    return

                var FightID = -1
                var cellID = -1
                var MapID: Short = -1
                try {
                    FightID = prism.fightId
                    MapID = prism.map
                    cellID = prism.cell
                } catch (e: Exception) {
                    e.printStackTrace()
                }

                if (PrismeID == -1 || FightID == -1 || MapID.toInt() == -1 || cellID == -1)
                    return
                if (this.player!!.getFight() != null  || prism.alignement != this.player!!.get_align().toInt() || this.player!!.isDead().toInt() == 1 || World.world.getMap(MapID) == null){
                    SocketManager.GAME_SEND_BN(this.player!!)
                    return
                }

                var map = MapID
                var cell = cellID
                var fight = World.world.getMap(map)?.getFight(FightID)
                if(fight == null) {
                    SocketManager.GAME_SEND_BN(this.player!!)
                    return
                }

                if (this.player!!.getCurMap()!!.getId().toInt() != MapID.toInt()) {
                    this.player!!.setCurMap(this.player!!.getCurMap())
                    this.player!!.setCurCell(this.player!!.getCurCell())
                    this.player!!.teleport(map, cell)
                }

                TimerWaiter.addNext( {
                    fight.joinPrismFight(this.player!!, (if (fight.getInit0().isPrisme()) fight.getInit0() else fight.getInit1()).getTeam())
                    World.world.getOnlinePlayers().stream().filter { player -> player != null }.filter { player -> player!!.get_align() == player!!.get_align() }.forEach(Prism::parseDefense)
                }, 2, TimeUnit.SECONDS)
            }
        }
    }

    /** Fin Conquest Paquete **/
    /**
     * Gato Paquete *
     */
    private fun parseChanelPacket(packet: String) {
        when (packet[1]) {
            'C' -> {
                subscribeChannels(packet)
            }
        }
    }

    private fun subscribeChannels(packet: String) {
        var chan = packet[3] + ""
        when (packet[2]) {
            '+' -> this!!.player!!.addChanel(chan)
            '-' -> {
                this.player!!.removeChanel(chan)
            }
        }
        Database.getStatics().playerData!!.update((this.player)!!)
    }

    /** Fin Gato Paquete **/
    /**
     * Dialog Paquete *
     */
    private fun parseDialogPacket(packet: String) {
        //final Party party = this.player.getParty()
        var playerAccount = this.player!!.getSlaves()
        if (!heroQuestClient && playerAccount != null) {
            if (!playerAccount.isEmpty()) {
                for (slave in playerAccount) {
                            //Si el esclavo es null
                            if (slave == null) {
                                continue
                            }
                            //Si el esclavo no es sobria nuestro mapa
                            if (slave.getCurMap() != this.player!!.getCurMap()) {
                                continue
                            }
                            if (slave.getCurMap().hasEndFightAction(0)) {
                                continue
                            }
                            //Si el esclavo es en combate
                            if (slave.getFight() != null) {
                                continue
                            }

                            //Verification recursives
                            if (slave.getAccount() != null) {
                                if (slave.getGameClient() != null) {
                                    //Se duplique la game acción del maestro para los slaves
                                    TimerWaiter.addNext({ slave.getGameClient().parseDialogPacket(packet) }, 20, TimeUnit.MILLISECONDS)
                                }
                            }
                }
            }
        }

        when (packet[1]) {
            'C' -> {
                feature.heroes.HeroQuestSync.perform(this.player!!,packet,{ create(packet) })
            }
            'R' -> {
                feature.heroes.HeroQuestSync.perform(this.player!!,packet,{ response(packet) })
            }
            'V' -> {
                leave()
            }
        }



        /*if(party != null && this.player.getFight() == null && party.getMaster() != null && party.getMaster().getName().equals(this.player.getName())) {

            TimerWaiter.addNext({ party.getPlayers().stream().filter }({ follower1 -> party.isWithTheMaster(follower1, false) })
                    .forEach { follower -> follower.getGameClient().parseDialogPacket(packet) }, 20, TimeUnit.MILLISECONDS)
        }*/
    }

    /** Replay a server-issued misión receipt through this personaje's native diálogo rules. */
    fun replayHeroQuest(npcId: Int, packet: String) {
        if (this.player == null || this.player!!.getFight()!=null || this.player!!.getExchangeAction()!=null || this.player!!.isInAreaNotSubscribe()) return
        var npc =this.player!!.getCurMap().getNpc(npcId);if(npc==null)return
        try {
            if(packet.startsWith("DC")) { create("DC"+npcId); return; }
            if(!packet.matches(Regex("DR[0-9]+\\|[0-9]+")))return
            var question =java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[0].toInt()
            this.player!!.setExchangeAction(ExchangeAction<Int>(ExchangeAction.TALKING_WITH,(npcId)))
            var initial =npc.template.getInitQuestionId(this.player!!.getCurMap().getId().toInt())
            if(!heroQuestQuestionReachable(initial,question,mutableSetOf<Int>()))return
            this.currentDialogQuestionId=question
            response(packet) // Rechecks the offered answer && all native/Frigost prerequisites.
        } finally {
            if(this.player!!.getExchangeAction()!=null && this.player!!.getExchangeAction().type==ExchangeAction.TALKING_WITH)this.player!!.setExchangeAction(null)
            clearDialogQuestion();SocketManager.GAME_SEND_END_DIALOG_PACKET(this)
        }
    }

    private fun heroQuestQuestionReachable(questionId: Int, goal: Int, seen: MutableSet<Int>): Boolean {
        if (seen.size >= 64 || !seen.add(questionId)) return false
        var question =World.world.getNPCQuestion(questionId);if(question==null)return false
        var rendered =question.parse((this.player)!!);
    var actual =NpcDialogueProtocol.getQuestionId(rendered)
        if(actual!=questionId)return heroQuestQuestionReachable(actual,goal,seen)
        if(actual==goal)return true
        for (id in java.util.regex.Pattern.compile(";").split(question.anwsers)) {
            if(!id.matches(Regex("[0-9]+")))continue
            var answerId =(id).toInt();if(!NpcDialogueProtocol.hasResponse(rendered,answerId))continue
            var answer =World.world.getNpcAnswer(answerId);if(answer==null || answer.actions.size!=1)continue
            var action =answer.actions.get(0)
            // Only traverse pure dialogue links; never simulate rewards, combat || item consumption.
            if(action.id!=1 || !action.args!!.matches(Regex("[0-9]+")))continue
            var condition =action.cond
            if(condition!=null && !condition.isEmpty() && !condition.equals("-1") && !common.ConditionParser.validConditions(this.player,condition))continue
            if(heroQuestQuestionReachable((action.args)!!.toInt(),goal,seen))return true
        }
        return false
    }

    private fun create(packet: String) {
        try {
            if (this.player!!.isInAreaNotSubscribe() || this.player!!.getExchangeAction() != null) {
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this.player!!.getGameClient(), 'S')
                return
            }

            var id = java.util.regex.Pattern.compile((0x0A).toChar() + "").split(packet.substring(2))[0].toInt()
            var collector = World.world.getCollector(id)
            if (collector != null && collector.map == this.player!!.getCurMap().getId()) {
                SocketManager.GAME_SEND_DCK_PACKET(this, id)
                SocketManager.GAME_SEND_QUESTION_PACKET(this, World.world.getGuild(collector.guildId).parseQuestionTaxCollector())
                return
            }

            var npc = this.player!!.getCurMap().getNpc(id)
            if (npc == null) return
            SocketManager.GAME_SEND_DCK_PACKET(this, id)
            var questionId = npc.template.getInitQuestionId(this.player!!.getCurMap().getId().toInt())
            var question = World.world.getNPCQuestion(questionId)
            if (question == null) {
                SocketManager.GAME_SEND_END_DIALOG_PACKET(this)
                return
            }

            if (npc.template.id == 870) {
                var quest = Quest!!.getQuestById(185)
                if (quest != null) {
                    var questPlayer = this.player!!.getQuestPersoByQuest(quest)
                    if (questPlayer != null) {
                        if (questPlayer.isFinish) {
                            SocketManager.GAME_SEND_END_DIALOG_PACKET(this)
                            return
                        }
                    }
                }
            } else if (npc.template.id == 891) {
                var quest = Quest!!.getQuestById(200)
                if (quest != null)
                    if (this.player!!.getQuestPersoByQuest(quest) == null)
                        quest.applyQuest(this.player!!)
            } else if (npc.template.id == 925 && this.player!!.getCurMap().getId() == (9402).toShort()) {
                var quest = Quest!!.getQuestById(231)
                if (quest != null) {
                    var questPlayer = this.player!!.getQuestPersoByQuest(quest)
                    if (questPlayer != null) {
                        if (questPlayer.isFinish) {
                            question = World.world.getNPCQuestion(4127)
                            if (question == null) {
                                SocketManager.GAME_SEND_END_DIALOG_PACKET(this)
                                return
                            }
                        }
                    }
                }
            } else if (npc.template.id == 577 && this.player!!.getCurMap().getId() == (7596).toShort()) {
                if (this.player!!.hasItemTemplate(2106, 1))
                    question = World.world.getNPCQuestion(2407)
            } else if (npc!!.template.id == 1041 && this.player!!.getCurMap().getId() == (10255).toShort() && questionId == 5516) {
                if (this.player!!.get_align().toInt() == 1) {// bontarien
                    if (this.player!!.getSexe() == 0)
                        question = World.world.getNPCQuestion(5519)
                    else
                        question = World.world.getNPCQuestion(5520)
                } else if (this.player!!.get_align().toInt() == 2) {// brakmarien
                    if (this.player!!.getSexe() == 0)
                        question = World.world.getNPCQuestion(5517)
                    else
                        question = World.world.getNPCQuestion(5518)
                } else { // Neutro o mercenaire
                    question = World.world.getNPCQuestion(5516)
                }
            }

            var exchangeAction: ExchangeAction<Int> = ExchangeAction(ExchangeAction.TALKING_WITH, id)
            this.player!!.setExchangeAction(exchangeAction)
            SocketManager.GAME_SEND_QUESTION_PACKET(this, question!!.parse(this.player!!))
            for (questPlayer in ArrayList(this.player!!.getQuestPerso().values)) {
                var loc1 = false
                for (questStep in questPlayer.quest!!.questSteps)
                    if (questStep.npc != null && questStep.npc!!.id == this.player!!.getCurMap().getNpc(exchangeAction.value).template.id)
                        loc1 = true
                var quest = questPlayer.quest
                if (quest == null || questPlayer.isFinish) continue
                var npcTemplate = quest.npcTemplate
                if (npcTemplate == null && !loc1) continue
                quest.updateQuestData(this.player!!, false, 0)
            }
        } catch (e: Exception) {
            e.printStackTrace()
            this.player!!.setExchangeAction(null)
            SocketManager.GAME_SEND_END_DIALOG_PACKET(this)
        }
    }

    private fun response(packet: String) {
        try {
            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2),  -1)
            if (infos.size != 2)
                return

            var checkExchangeAction = this.player!!.getExchangeAction()
            if (checkExchangeAction == null || checkExchangeAction.type != ExchangeAction.TALKING_WITH) return
            var exchangeAction = (this.player!!.getExchangeAction() as ExchangeAction<Int>)
            if (this.player!!.getCurMap().getNpc((exchangeAction.value).toInt()) == null) {
                this.player!!.setExchangeAction(null)
                SocketManager.GAME_SEND_END_DIALOG_PACKET(this)
                return
            }

            var questionId = (infos[0]).toInt()
            var answerId = (infos[1]).toInt()
            var question = World.world.getNPCQuestion(questionId)
            if (question == null || questionId != this.currentDialogQuestionId) {
                this.player!!.setIsOnDialogAction(-1)
                this.player!!.setExchangeAction(null)
                SocketManager.GAME_SEND_END_DIALOG_PACKET(this)
                return
            }

            var renderedQuestion = question.parse(this.player!!)
            if (NpcDialogueProtocol.getQuestionId(renderedQuestion) != questionId || !NpcDialogueProtocol.hasResponse(renderedQuestion, answerId)) {
                this.player!!.setIsOnDialogAction(-1)
                this.player!!.setExchangeAction(null)
                SocketManager.GAME_SEND_END_DIALOG_PACKET(this)
                return
            }

            // La respuesta corriente es consommée antes sus acciones a fin de neutralizar un doble clic.
            this.clearDialogQuestion()
            if(feature.gladiatrool.GladiaRuntime.response(this.player,questionId,answerId))return
            if(feature.frigost.quests.FrigostQuestRuntime.response(this.player!!,questionId,answerId))return
            var answer = World.world.getNpcAnswer(answerId)
            if (feature.gladiatrool.GladiaRuntime.legacyKarnageResponse(this.player, answer)) return
            if (answer == null) {
                this.player!!.setIsOnDialogAction(-1)
                this.player!!.setExchangeAction(null)
                SocketManager.GAME_SEND_END_DIALOG_PACKET(this)
                return
            }

            try {
                if (!this.player!!.getQuestPerso().isEmpty()) {
                    for (QP in this.player!!.getQuestPerso().values) {
                        if (QP.isFinish || QP.quest == null || QP.quest.npcTemplate == null)
                            continue
                        var QEs = QP.quest.questSteps
                        for (qe in QEs) {
                            if (qe == null)
                                continue
                            if (QP.isQuestStepIsValidate(qe))
                                continue
                            var npc = qe.npc
                            var curNpc = this.player!!.getCurMap().getNpc((exchangeAction.value).toInt()).template
                            if (npc == null || curNpc == null)
                                continue
                            if (npc.id == curNpc.id)
                                QP.quest.updateQuestData(this.player!!, false, answerId)
                        }
                    }
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }

            if (answerId == 6604 || answerId == 6605) {
                var stats = ""
                var statsReplace = ""
                if (this.player!!.hasItemTemplate(10207, 1))
                    stats = this.player!!.getItemTemplate(10207)!!.getTxtStat().get(Constant.STATS_NAME_DJ)!!
                try {
                    for (answer0 in java.util.regex.Pattern.compile(";").split(question!!.anwsers)) {
                        for (action in World.world.getNpcAnswer((answer0).toInt())!!.actions) {
                            if ((action!!.id == 15 || action.id == 16) && this.player!!.hasItemTemplate(10207, 1)) {
                                for (i in java.util.regex.Pattern.compile(",").split(stats)) {
                                    var map = this.player!!.getCurMap()
                                    if (map != null) {
                                        var npc = map.getNpc((exchangeAction.value).toInt())
                                        if (npc != null && npc.template != null && Dopeul.parseConditionTrousseau(i.replace(" ", ""), npc.template.id, (map.getId()).toInt())) {
                                            this.player!!.teleport(java.util.regex.Pattern.compile(",").split(action.args)[0].toShort(), java.util.regex.Pattern.compile(",").split(action.args)[1].toInt())
                                            statsReplace = i
                                        }
                                    }
                                }
                            }
                        }
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                }

                if (answerId == 6605 && !statsReplace.isEmpty()) {
                    var newStats = ""
                    for (i in java.util.regex.Pattern.compile(",").split(stats))
                        if (!i!!.equals(statsReplace))
                            newStats += if (newStats!!.isEmpty()) i else "," + i
                    this.player!!.getItemTemplate(10207)!!.getTxtStat().remove(Constant.STATS_NAME_DJ)
                    this.player!!.getItemTemplate(10207)!!.getTxtStat()!!.put(Constant.STATS_NAME_DJ, newStats)
                }
                SocketManager!!.GAME_SEND_UPDATE_ITEM(this.player!!, (this.player!!.getItemTemplate(10207))!!)
            } else if (answerId == 4628) {
                if (this.player!!.hasItemTemplate(9487, 1)) {
                    var date = this.player!!.getItemTemplate(9487, 1)!!.getTxtStat().get(Constant.STATS_DATE)
                    var timeStamp = (date)!!.toLong()
                    if (System.currentTimeMillis() - timeStamp <= 1209600000) {
                        Action(1, "5522", "", World.world.getMap((10255).toShort())).apply(this.player!!, null, -1, -1)
                        return
                    }
                }
                Action(1, "5521", "", World.world.getMap((10255).toShort())).apply(this.player!!, null, -1, -1)
                return
            }

            var leave = answer!!.apply(this.player!!)
            if (!answer!!.isAnotherDialog()) {
                if (this.player!!.getIsOnDialogAction() == 1) {
                    this.player!!.setIsOnDialogAction(-1)
                } else {
                    if (leave) {
                        SocketManager!!.GAME_SEND_END_DIALOG_PACKET(this)
                        if(this.player!!.getExchangeAction() != null && this.player!!.getExchangeAction().type == ExchangeAction.TALKING_WITH)
                            this.player!!.setExchangeAction(null)
                    }
                }
            }
        } catch (e: Exception) {
            e!!.printStackTrace()
            this.player!!.setIsOnDialogAction(-1)
            this.player!!.setExchangeAction(null)
            SocketManager.GAME_SEND_END_DIALOG_PACKET(this)
        }
    }

    fun leave() {
        this.player!!.setAway(false)
        this!!.walk = false
        if (this.player!!.getExchangeAction() != null && this.player!!.getExchangeAction().type == ExchangeAction.TALKING_WITH)
            this.player!!.setExchangeAction(null)
        SocketManager.GAME_SEND_END_DIALOG_PACKET(this)
    }

    /** Fin Dialog Paquete **/
    /**
     * Document Paquete *
     */
    private fun parseDocumentPacket(packet: String) {
        when (packet[1]) {
            'V' -> {
                this.player!!.send("dV")
            }
        }
    }

    /** Fin Document Paquete **/
    /**
     * Exchange Paquete *
     */
    @Synchronized
        private fun parseExchangePacket(packet: String) {
        if (this.player!!.isDead().toInt() == 1)
            return
        when (packet[1]) {
            'A' -> {
                accept()
            }
            'B' -> {
                buy(packet)
            }
            'H' -> {
                bigStore(packet)
            }
            'K' -> {
                ready()
            }
            'L' -> {
                replayCraft()
            }
            'M' -> {
                //ready()
                movementItemOrKamas(packet)
            }
            'P' -> {
                movementItemOrKamasDons(packet.substring(2))
            }
            'q' -> {
                askOfflineExchange()
            }
            'Q' -> {
                offlineExchange()
            }
            'r' -> {
                putInInventory(packet)
            }
            'f' -> {
                putInMountPark(packet)
            }
            'R' -> {
                request(packet)
            }
            'S' -> {
                sell(packet)
            }
            'J' -> {
                bookOfArtisant(packet)
            }
            'W' -> {
                setPublicMode(packet)
            }
            'V' -> {
                leaveExchange(this.player!!)
            }
        }
    }

    private fun accept() {
        var checkExchangeAction = this.player!!.getExchangeAction()
        if (Main.INSTANCE.tradeAsBlocked || this.player!!.isDead().toInt() == 1 || checkExchangeAction == null || !(checkExchangeAction.value is Integer) || (checkExchangeAction.type != ExchangeAction.TRADING_WITH_PLAYER && checkExchangeAction.type != ExchangeAction.CRAFTING_SECURE_WITH))
            return

        var exchangeAction = this.player!!.getExchangeAction() as ExchangeAction<Int>
        var target = World.world.getPlayer((exchangeAction.value).toInt())
        if (target == null) return
        checkExchangeAction = target.getExchangeAction()
        if (target.isDead().toInt() == 1 || checkExchangeAction == null || !(checkExchangeAction.value is Integer) || (checkExchangeAction.type != ExchangeAction.TRADING_WITH_PLAYER && checkExchangeAction.type != ExchangeAction.CRAFTING_SECURE_WITH))
            return

        var type = this.player!!.getIsCraftingType().get(0)
        when ((type).toInt()) {
            1 -> {
                SocketManager.GAME_SEND_EXCHANGE_CONFIRM_OK(this, 1)
                SocketManager.GAME_SEND_EXCHANGE_CONFIRM_OK(target.getGameClient(), 1)
                var exchange = PlayerExchange(target, this.player!!)
                var newExchangeAction: ExchangeAction<*> = ExchangeAction(ExchangeAction.TRADING_WITH_PLAYER, exchange)
                this.player!!.setExchangeAction(newExchangeAction)
                target.setExchangeAction(newExchangeAction)
                this.player!!.getIsCraftingType().clear()
                target.getIsCraftingType().clear()
            }
            12, 13 -> {
                var player1 = if (target.getIsCraftingType().get(0) == 12) target else this.player
                var player2 = if (target.getIsCraftingType().get(0) == 13) target else this!!.player
                var craftSecure = CraftSecure((player1)!!, (player2)!!)
                SocketManager.GAME_SEND_ECK_PACKET(this, type,(craftSecure.maxCase).toString()+ ";" + this.player!!.getIsCraftingType().get(1))
                SocketManager.GAME_SEND_ECK_PACKET(target.getGameClient(), target.getIsCraftingType().get(0),(craftSecure.maxCase).toString()+ ";" + this.player!!.getIsCraftingType().get(1))
                var newExchangeAction = ExchangeAction(ExchangeAction.CRAFTING_SECURE_WITH, craftSecure)
                this.player!!.setExchangeAction(newExchangeAction)
                target.setExchangeAction(newExchangeAction)
            }
        }
    }

    private fun buy(packet: String) {
        var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
        var checkExchangeAction = this.player!!.getExchangeAction()
        if(checkExchangeAction == null || !(checkExchangeAction.value is Integer) || (checkExchangeAction.type != ExchangeAction.TRADING_WITH_OFFLINE_PLAYER && checkExchangeAction.type != ExchangeAction.TRADING_WITH_NPC && checkExchangeAction.type != ExchangeAction.TRADING_WITH_BOUTIQUE)) return
        var exchangeAction = (this.player!!.getExchangeAction() as ExchangeAction<Int>)
        if (exchangeAction.type == ExchangeAction.TRADING_WITH_OFFLINE_PLAYER) {
            var seller = World.world.getPlayer((exchangeAction.value).toInt())
            if (seller != null && seller != this.player) {
                var itemID = 0L
                var qua = 0
                var price = (0).toInt()
                try {
                    itemID = (infos[0]).toLong()
                    qua = (infos[1]).toInt()
                } catch (e: Exception) {
                    e.printStackTrace()
                    return
                }

                if (!seller.getStoreItems().containsKey(itemID) || qua <= 0) {
                    SocketManager.GAME_SEND_BUY_ERROR_PACKET(this)
                    return
                }
                price = seller.getStoreItems().get(itemID)!! * qua
                var price2 = seller.getStoreItems().get(itemID)
                var itemStore = World.world.getGameObject(itemID)
                if (itemStore == null)
                    return
                if (price > this.player!!.getKamas())
                    return
                if (qua <= 0 || qua > 100000)
                    return
                if (qua > itemStore.getQuantity())
                    qua = itemStore.getQuantity()
                if (qua == itemStore.getQuantity()) {
                    seller.getStoreItems().remove(itemStore.getGuid())
                    this.player!!.addObjet(itemStore, true)
                } else if (itemStore.getQuantity() > qua) {
                    seller.getStoreItems().remove(itemStore.getGuid())
                    itemStore.setQuantity(itemStore.getQuantity() - qua)
                    seller!!.addStoreItem(itemStore.getGuid(), (price2)!!)
                    var clone = GameObject.getCloneObjet(itemStore, qua)
                    if (this.player!!.addObjet(clone, true))
                        World.world.addGameObject(clone, true)
                } else {
                    SocketManager.GAME_SEND_BUY_ERROR_PACKET(this)
                    return
                }

                //elimina kamas
                this.player!!.addKamas((-price).toLong())
                //añade seller kamas
                seller.addKamas((price).toLong())
                Database.getStatics().playerData!!.update(seller)
                //send packets!!
                SocketManager.GAME_SEND_STATS_PACKET(this.player!!)
                SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(seller, this!!.player!!)
                SocketManager.GAME_SEND_BUY_OK_PACKET(this)
                Logging.getInstance().write("Object", "BuyModeMarchand : " + this.player!!.getName() + " : compra de " + itemStore.getTemplate().getName() + " x" + qua + " proveniente de la cuenta " + seller.getName())
                if (seller.getStoreItems().isEmpty()) {
                    if (World.world.getSeller(seller.getCurMap().getId()) != null && World.world.getSeller(seller.getCurMap().getId())!!.contains(seller.getId())) {
                        World.world.removeSeller(seller.getId(), seller.getCurMap().getId())
                        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(seller.getCurMap(), (seller.getId()).toLong())
                        leaveExchange(this.player!!)
                    }
                }
            }
        }
        else if( exchangeAction.type == ExchangeAction.TRADING_WITH_BOUTIQUE)
        {
            try {
                var id = (infos[0]).toInt()
                var qua = (infos[1]).toInt()

                if (qua <= 0 || qua > 100000)
                    return

                var template = World.world.getObjTemplate(id)
                if (template == null) {
                    SocketManager.GAME_SEND_BUY_ERROR_PACKET(this)
                    return
                }
                if ( (template.getType() == Constant.ITEM_TYPE_FAMILIER || template.getType() == Constant.ITEM_TYPE_CERTIF_MONTURE ) && qua > 1) {
                    this.player!!.sendMessage("¡Por favor compra solo una mascota cada vez!")
                    return
                }

                if (template.getPoints() > 0 && template.getBoutique() > 0) {
                    if(player!!.getAccount().webAccount == null && Config.INSTANCE.AZURIOM){
                        var mess = "No puedes cargar tus puntos de tienda porque no has vinculado tu cuenta a una cuenta web."
                        player!!.sendMessage(mess)
                        return
                    }
                    var points = 0
                    var value = 0
                    if(Config.INSTANCE.AZURIOM) {
                        value = template.getPoints() * qua
                        points = this.account!!.webAccount!!.getPoints()
                    }
                    else {
                        value = template.getPoints() * qua
                        points = this.account!!.oldpoints
                    }

                    if (points < value) {
                        SocketManager.GAME_SEND_MESSAGE(this.player!!, "No tienes suficientes puntos para comprar este artículo, actualmente tienes " + points + "  puntos de tienda y te faltan " + (value - points) + " puntos para poder comprarlo.")
                        SocketManager.GAME_SEND_BUY_ERROR_PACKET(this)
                        return
                    }
                    if(Config.INSTANCE.AZURIOM) {
                        this.account!!.webAccount!!.setPoints(points - value)
                    }
                    else{
                        this.account!!.oldpoints = points - value
                    }
                    var `object` = template!!.createNewItem(qua, true,3)
                    if (template!!.getType() == Constant.ITEM_TYPE_CERTIF_MONTURE) {
                        var mount = Mount(Constant.getMountColorByParchoTemplate(`object`!!.getTemplate().getId()), this.getPlayer().getId(), false)
                        `object`!!.clearStats()
                        `object`!!.getStats().addOneStat(995, -(mount.getId()))
                        `object`.getTxtStat().put(996, this.getPlayer().getName())
                        `object`.getTxtStat().put(997, mount.getName())
                    }
                    if (this.player!!.addObjet((`object`)!!, true)) World.world.addGameObject((`object`)!!, true)
                    if(template.getType() == Constant.ITEM_TYPE_DOFUS || template.getType() == Constant.ITEM_TYPE_FAMILIER){
                        //`object`.attachToPlayer(this.player)
                    }

                    SocketManager.GAME_SEND_BUY_OK_PACKET(this)
                    SocketManager.GAME_SEND_STATS_PACKET(this.player!!)
                    SocketManager.GAME_SEND_Ow_PACKET(this.player!!)
                    SocketManager.GAME_SEND_MESSAGE(this.player!!, "Il te reste <b>" + (points - value) + "</b> PB tras esta compra de <b>"+value+"</b> PB !")
                }
            } catch (e: Exception) {
                e.printStackTrace()
                SocketManager.GAME_SEND_BUY_ERROR_PACKET(this)
            }
            Database.getStatics().playerData!!.update(this.getPlayer())
        }
        else
        {

            try {
                var id = (infos[0]).toInt()
                var qua = (infos[1]).toInt()

                if (qua <= 0 || qua > 100000)
                    return

                var template = World.world.getObjTemplate(id)
                var npc = this.player!!.getCurMap().getNpc((exchangeAction.value).toInt())
                if (template == null) {
                    SocketManager.GAME_SEND_BUY_ERROR_PACKET(this)
                    return
                }
                if (template.getType() == 18 && qua > 1) {
                    this.player!!.sendMessage("¡Por favor compra solo una mascota cada vez!")
                    return
                }
                if (npc == null)
                    return

                var npcTemplate = npc.template
                if (!npcTemplate.haveItem(id)) {
                    SocketManager.GAME_SEND_BUY_ERROR_PACKET(this)
                    return
                }

                var attachObject = (npcTemplate.informations.toInt() and 0x2) == 2
                var `object`: GameObject? = null

                if (template!!.getPoints() > 0 && (npcTemplate.informations.toInt() and 0x4) == 4) {
                    if (!this.account!!.hasBoutiqueAccount()) {
                        this.player!!.sendMessage("No puedes usar la tienda sin una cuenta compatible.")
                        return
                    }

                    var value = template.getPoints() * qua
                    var points = (this.account!!.getBoutiquePoints())!!
                    if (points < value) {
                        SocketManager.GAME_SEND_MESSAGE(this.player!!, "No tienes suficientes puntos para comprar este artículo, actualmente tienes " + points + "  puntos de tienda y te faltan " + (value - points) + " puntos para poder comprarlo.")
                        SocketManager.GAME_SEND_BUY_ERROR_PACKET(this)
                        return
                    }

                    this.account!!.setBoutiquePoints(points - value)
                    `object` = template!!.createNewItem(qua, (npcTemplate.informations.toInt() and 0x1) == 1,3)
                    if (this.player!!.addObjet((`object`)!!, true)) World.world.addGameObject((`object`)!!, true)
                    if (attachObject) `object`!!.attachToPlayer(this.player!!)
                    SocketManager.GAME_SEND_BUY_OK_PACKET(this)
                    SocketManager.GAME_SEND_STATS_PACKET(this.player!!)
                    SocketManager.GAME_SEND_Ow_PACKET(this.player!!)
                    SocketManager.GAME_SEND_MESSAGE(this.player!!, "Il te reste : " + (points - value) + " puntos de tienda !")
                } else if (template.getPoints() == 0) {
                    var price = template.getPrice() * qua
                    if (price < 0) return
                    if(template.getMoney() == -1) {
                        if (this.player!!.getKamas() < price) {
                            SocketManager.GAME_SEND_BUY_ERROR_PACKET(this)
                            return
                        }

                        `object` = template.createNewItem(qua, (npcTemplate.informations.toInt() and 0x1) == 1, 0)
                        this.player!!.setKamas(this!!.player!!.getKamas() - price)
                        if (this.player!!.addObjet((`object`)!!, true)) World.world.addGameObject((`object`)!!, true)
                        if (attachObject) `object`!!.attachToPlayer(this.player!!)
                        SocketManager.GAME_SEND_BUY_OK_PACKET(this)
                        SocketManager.GAME_SEND_STATS_PACKET(this.player!!)
                        SocketManager.GAME_SEND_Ow_PACKET(this.player!!)
                    }
                    else {
                        price = template.getNewPrice() * qua
                        if (!this.player!!.hasItemTemplate(template.getMoney(),price)) {
                            SocketManager.GAME_SEND_BUY_ERROR_PACKET(this)
                            return
                        }
                        `object` = template.createNewItem(qua, (npcTemplate.informations.toInt() and 0x1) == 1, 0)
                        this.player!!.removeByTemplateID(template.getMoney(),price)
                        if (this.player!!.addObjet((`object`)!!, true)) World.world.addGameObject((`object`)!!,true)
                        if (attachObject) `object`!!.attachToPlayer(this.player!!)
                        SocketManager.GAME_SEND_BUY_OK_PACKET(this)
                    }
                }

                if (`object` != null && template.getType() == Constant.ITEM_TYPE_CERTIF_MONTURE) {
                    var mount = Mount(Constant.getMountColorByParchoTemplate(`object`.getTemplate().getId()), this.getPlayer().getId(), false)
                    `object`.clearStats()
                    `object`.getStats().addOneStat(995, -(mount.getId()))
                    `object`.getTxtStat().put(996, this.getPlayer().getName())
                    `object`.getTxtStat().put(997, mount.getName())
                }
            } catch (e: Exception) {
                e.printStackTrace()
                SocketManager.GAME_SEND_BUY_ERROR_PACKET(this)
            }
        }
    }

    private fun bigStore(packet: String) {
        if (this.player!!.getExchangeAction() == null || this.player!!.getExchangeAction().type != ExchangeAction.AUCTION_HOUSE_BUYING || this.player!!.getFight() != null || this.player!!.isAway())
            return
        var exchangeAction = (this.player!!.getExchangeAction() as ExchangeAction<Int>)
        var templateID: Int = 0
        when (packet[2]) {
            'B' -> {
                var info = java.util.regex.Pattern.compile("\\|").split(packet.substring(3)) //ligneID || amount || price

                var curHdv: Hdv? = null
                if(Config.INSTANCE.HDV_GLOBAL){
                    curHdv = World.world.getHdv(-1)
                }
                else{
                    curHdv = World.world.getHdv(java.lang.Math.abs(exchangeAction.value))
                }
                var ligneID = (info[0]).toInt()
                var amount = (info[1]).toByte()
                var hL = curHdv?.getLine(ligneID)
                if (hL == null) {
                    SocketManager.GAME_SEND_MESSAGE(this.player!!, "[1] Se ha producido un error al confirmar la compra. Contacta con un administrador.")
                    return
                }
                var hE = hL.doYouHave((amount).toInt(), (info[2]).toInt())
                if (hE == null) {
                    // Intervient cuando un cliente ach?te varias veces la m?me recurso.
                    // Par exemple une pyrute ? 45'000k!! trois fois. Au bout d'un moment elle monte ? 100'000k, mais le client
                    // voit toujours 45'000k. Il doit il y avoir un manque de paquet envoy?. La 4?me avait bugg?.
                    SocketManager.GAME_SEND_MESSAGE(this.player!!, "[2 - Template '" + hL.templateId + "'] Se ha producido un error al confirmar la compra. Contacta con un administrador.")
                    return
                }
                var owner = (hE.owner)!!
                if (owner == null) {
                    SocketManager.GAME_SEND_MESSAGE(this.player!!, "[3 - Template '" + hL.templateId + "'] Este objeto no tiene propietario. Contacta con un administrador.")
                    return
                }
                if (owner == this.player!!.getAccount().id) {
                    SocketManager.GAME_SEND_MESSAGE(this.player!!, "No puedes comprar tu propio objeto.")
                    return
                }
                if (curHdv?.buyItem(ligneID, amount, ((info[2]).toInt()), this.player) == true) {

                    SocketManager.GAME_SEND_EHm_PACKET(this!!.player!!, "-",(ligneID).toString()+ "") //Quita la línea
                    var remaining = curHdv?.getLine(ligneID)
                    if (remaining != null && !remaining.isEmpty)
                        SocketManager.GAME_SEND_EHm_PACKET(this.player!!, "+", remaining.parseToEHm()) //R?ajthise la línea si ella no es vacío
                    this.player!!.refreshStats()
                    SocketManager.GAME_SEND_Ow_PACKET(this.player!!)
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "068") //Envía el mensaje "Lote achet?"
                } else {
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "172") //Envía un mensaje de error de compra
                }
            }
            'l' -> run {
                templateID = (packet.substring(3))!!.toInt()
                if (feature.hdv.AutoHdvRules.fullSoul(hdvBrowseCategory)) {
                    var soulHdv = if (Config.INSTANCE.HDV_GLOBAL) World.world.getHdv(-1) else World.world.getHdv((this.player!!.getCurMap().getId()).toInt())
                    if(soulHdv!=null)SocketManager.GAME_SEND_EHl((this.player)!!,soulHdv.parseSouls(hdvBrowseCategory,templateID))
                    return@run
                }
                var str = ""
                if(Config.INSTANCE.HDV_GLOBAL) {
                    str = World.world.getHdv(-1)?.parseToEHl((packet.substring(3)).toInt()) ?: ""
                }
                else {
                    str = World.world.getHdv((this.player!!.getCurMap().getId()).toInt())?.parseToEHl((packet.substring(3)).toInt()) ?: ""
                }
                try {
                    if (str.isEmpty()) {
                        SocketManager.GAME_SEND_EHM_PACKET((this.player)!!, "-",(templateID).toString()+ "")
                    }
                    else {
                        SocketManager.GAME_SEND_EHl((this.player)!!, str)
                    }
                } catch (e: NullPointerException)//Si hay error, quita la plantilla de la lista en el cliente
                {
                    e.printStackTrace()
                    SocketManager.GAME_SEND_EHM_PACKET((this.player)!!, "-", java.lang.String.valueOf(templateID) + "")
                }
            }
            'P' -> {
                templateID = (packet.substring(3)).toInt()
                // In lleno-soul categories this ID belongs to a monstruo, not un objeto.
                if (feature.hdv.AutoHdvRules.fullSoul(hdvBrowseCategory) || World.world.getObjTemplate(templateID) == null)
                    this.player!!.send("EHP"+templateID+"|0")
                else SocketManager.GAME_SEND_EHP_PACKET(this.player!!, templateID)
            }
            'T' -> {
                var categ =1
                try {
                    categ = (packet.substring(3)).toInt()
                }
                catch (e: NumberFormatException) {
                    // Handle the error appropriately
                    World.world.logger.error("Invalid input for bigStore: " + packet, e)
                    // You can also añade some fallback logic if needed
                }
                var hdvid = 0
                if(exchangeAction.value < 0)
                {
                    if(Config.INSTANCE.HDV_GLOBAL){
                        hdvid = World.world.getHdv(-1)?.hdvId ?: -1
                    }
                    else{
                        if(World.world.getHdv((this.player!!.getCurMap().getId()).toInt()) != null) {
                            hdvid = World.world.getHdv((this.player!!.getCurMap().getId()).toInt())!!.hdvId
                        }
                        else{
                            hdvid = -1
                        }
                    }
                }
                else{
                    hdvid = exchangeAction.value
                }
                var allTemplate = ""
                hdvBrowseCategory=categ
                if(Config.INSTANCE.HDV_GLOBAL) {
                    allTemplate = World.world.getHdv(-1)?.parseTemplate(categ) ?: ""
                }
                else{
                    allTemplate = World.world.getHdv((this.player!!.getCurMap().getId()).toInt())?.parseTemplate(categ) ?: ""
                }
                SocketManager.GAME_SEND_EHL_PACKET(this.player!!, categ, allTemplate)
            }
            'S' -> run {
                var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(3)) //type || templateId
                var id = (infos[1])!!.toInt()
                var category = (infos[0]).toInt()
                var searchHdv = if (Config.INSTANCE.HDV_GLOBAL) World.world.getHdv(-1) else World.world.getHdv((this.player!!.getCurMap().getId()).toInt())
                if (searchHdv == null) {
                    this.player!!.send("EHS")
                    return
                }
                var templates = searchHdv.parseTemplate(category)
                hdvBrowseCategory=category
                if (templates.isEmpty()) {
                    this.player!!.send("EHS")
                } else {
                    var templateAvailable = false
                    for (templateId in java.util.regex.Pattern.compile(";").split(templates)) {
                        if (templateId.equals(java.lang.String.valueOf(id))) {
                            templateAvailable = true
                            break
                        }
                    }

                    if (!templateAvailable) {
                        this.player!!.send("EHS")
                        return
                    }

                    this.player!!.send("EHSK")
                    // Una recherche HDV  debe réinjecter que el template elegido, no toda la catégorie.
                    SocketManager.GAME_SEND_EHL_PACKET(this.player!!, category, java.lang.String.valueOf(id))
                    if(feature.hdv.AutoHdvRules.fullSoul(category)) {
                        SocketManager.GAME_SEND_EHl(this.player!!,searchHdv.parseSouls(category,id))
                        return@run
                    }
                    SocketManager.GAME_SEND_EHP_PACKET(this.player!!, id)
                    try {
                        SocketManager.GAME_SEND_EHl(this.player!!, searchHdv, id)
                    } catch (e: NullPointerException) {
                        e.printStackTrace()
                        SocketManager.GAME_SEND_EHM_PACKET(this.player!!, "-", java.lang.String.valueOf(id))
                    }
                }
            }
        }
    }

    private fun ready() {
        if(this.player!!.getExchangeAction() == null) return
        var exchangeAction = this.player!!.getExchangeAction()
        var value = exchangeAction.value
        if (exchangeAction.type == ExchangeAction.CRAFTING && value is JobAction) {
            if (((value as JobAction)).isCraft()) {
                ((value as JobAction)).startCraft(this.player!!)
            }
        }

        if (exchangeAction.type == ExchangeAction.TRADING_WITH_NPC_EXCHANGE && value is PlayerExchange.NpcExchange)
            ((value as PlayerExchange.NpcExchange)).toogleOK(false)
        if (exchangeAction.type == ExchangeAction.TRADING_WITH_NPC_PETS && value is PlayerExchange.NpcExchangePets)
            ((value as PlayerExchange.NpcExchangePets)).toogleOK(false)
        if (exchangeAction.type == ExchangeAction.TRADING_WITH_NPC_PETS_RESURRECTION && value is PlayerExchange.NpcRessurectPets)
            ((value as PlayerExchange.NpcRessurectPets)).toogleOK(false)
        if (exchangeAction!!.type == ExchangeAction.TRADING_WITH_NPC_SELL_STUFF && value is PlayerExchange.NpcExchangeSellItem) {
            ((value as PlayerExchange.NpcExchangeSellItem)).toogleOK(false)
            if(this.player!!.getExchangeAction() != null) {
                if(((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchangeSellItem)).getKamas(true) != 0.toLong()) {
                    ((value as PlayerExchange.NpcExchangeSellItem)).toogleOK(true)
                }
            }
        }

        if (exchangeAction.type == ExchangeAction.TRADING_WITH_NPC_BREAK && value is PlayerExchange.NpcBreakItem) {
            ((value as PlayerExchange.NpcBreakItem)).toogleOK(false)
            if (((value as PlayerExchange.NpcBreakItem)).getObjects().isEmpty())
                return

            // La selección completa es validada antes del primero cálculo y antes toda destruction de objeto.
            for (couple in ((value as PlayerExchange.NpcBreakItem))!!.getObjects()) {
                var `object` = this.player!!.getItems().get(couple.first)
                if (`object` == null || `object`.getTemplate() == null || !this.player!!.hasItemGuid((couple.first)!!) || couple.second == null || couple.second!! < 1 || `object`.getQuantity() < couple.second!! || `object`.getPosition() != Constant.ITEM_POS_NO_EQUIPED || `object`.isAttach() || !ArrayUtils.contains(Constant.FILTER_EQUIPEMENT, `object`.getTemplate().getType())) {
                    this.player!!.send("Ea3")
                    return
                }
            }

            var fragment = Fragment(Database.getStatics().objectData!!.getNextId(), "")
            for (couple in ((value as PlayerExchange.NpcBreakItem)).getObjects()) {
                var `object` = this.player!!.getItems().get(couple.first)
                if (`object` == null || couple.second!! < 1 || `object`.getQuantity() < (couple.second)!!) {
                    this.player!!.send("Ea3")
                    break
                }
                var lvl = `object`.getTemplate().getLevel()
                for (k in couple!!.second!! downTo (0 + 1)) {
                    var type = `object`.getTemplate().getType()
                    var rarity = `object`.getRarity()
                    if (type > 11 && type < 16 && type > 23 && type != 81 && type != 82)
                        continue
                    for (entry1 in `object`.getStats().getEffects().entries) {
                        var jet = entry1.value
                        for (rune in Rune.runes) {
                            if (entry1.key == rune.getCharacteristic()) {
                                if (rune.id == 1557 || rune.id == 1558 || rune.id == 7438) {
                                    var puissance = 1.5 * (java.lang.Math.pow((`object`.getTemplate().getLevel()).toDouble(), 2.0) / java.lang.Math.pow((rune.weight).toDouble(), (5.0 / 4.0))) + ((jet - 1) / rune.weight) * (66.66 - 1.5 * (java.lang.Math.pow((`object`.getTemplate().getLevel()).toDouble(), 2.0) / java.lang.Math.pow((rune.weight).toDouble(), (55.0 / 4.0))))
                                    var chance = (java.lang.Math.ceil(puissance)).toInt()
                                    if (chance > 66) chance = 66
                                    else if (chance <= 0) chance = 1
                                    if (Formulas.getRandomValue(1, 100) <= chance)
                                        fragment.addRune(rune.id)
                                } else {
                                    var `val` = (rune.bonus).toDouble()
                                    if (rune.id == 7451 || rune.id == 10662) `val` *= 3.0
                                    var tauxGetMin = World.world.getTauxObtentionIntermediaire(`val`, true, (`val` != 30.toDouble()))
                                    var tauxGetMax = (tauxGetMin / (2.0 / 3.0)) / 0.9
                                    var tauxMax = (java.lang.Math.ceil(tauxGetMax)).toInt()
                                    var tauxGet = (java.lang.Math.ceil(tauxGetMin)).toInt()
                                    var tauxMin = 2 * (tauxMax - tauxGet) - 2

                                    if (rune.id == 7433 || rune.id == 7434 || rune.id == 7435 || rune.id == 7441)
                                        tauxMax++
                                    if (jet < tauxMin) continue
                                    for (i in jet downTo (0 + 1) step tauxMax) {
                                        var j = 0
                                        if (i > tauxMax) j = tauxMax
                                        else j = i
                                        if (j == tauxMax) fragment.addRune(rune.id)
                                        else if (Formulas.getRandomValue(1, 100) < (100 * (tauxMax - j) / (tauxMax - tauxMin)))
                                            fragment.addRune(rune.id)
                                    }
                                }
                            }
                        }
                    }
                    if( (lvl >= 5) &&  !(`object`.parseStatsString().isEmpty())  ) {
                        //println(`object`.parseStatsString())
                        if(false){ // V1 never multiplies native NPC resale prices by rarity
                            var runeID = 0
                            var chance =0
                            when (rarity){
                                2 -> {
                                    runeID = 17202
                                    chance = 20
                                }
                                3 -> {
                                    runeID = 17203
                                    chance = 15
                                }
                                4 -> {
                                    runeID = 17204
                                    chance = 10
                                }
                                5 -> {
                                    runeID = 17205
                                    chance = 5
                                }
                                else -> {
                                }
                            }

                            if (Formulas.getRandomValue(1, 100) <= chance)
                                fragment.addRune(runeID)
                        }
                    }
                }

                if (couple.second == `object`.getQuantity()) {
                    this.player!!.deleteItem(`object`.getGuid())
                    World.world.removeGameObject(`object`.getGuid())
                    SocketManager.SEND_OR_DELETE_ITEM(this, `object`!!.getGuid())
                } else {
                    `object`.setQuantity(`object`.getQuantity() - (couple.second)!!)
                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player!!, `object`)
                }
            }

            World.world.addGameObject(fragment, true)
            this.player!!.addObjet(fragment)
            SocketManager.GAME_SEND_Ec_PACKET(this!!.player!!, "K;8378")
            SocketManager.GAME_SEND_Ow_PACKET(this.player!!)
            SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player!!.getCurMap(), this.player!!.getId(), "+8378")
            //this.player.startActionOnCell(this.player.getGameAction())
            ((value as PlayerExchange.NpcBreakItem)).toogleOK(true)
        }

        if ((exchangeAction.type == ExchangeAction.TRADING_WITH_PLAYER || exchangeAction.type == ExchangeAction.CRAFTING_SECURE_WITH) && value is Exchange)
            if (((value as Exchange)).toogleOk(this.player!!.getId()))
                ((value as Exchange)).apply()
        if (exchangeAction.type == ExchangeAction.BREAKING_OBJECTS && value is BreakingObject) {
            if (((value as BreakingObject)).objects.isEmpty())
                return

            var fragment = Fragment(Database.getStatics().objectData!!.getNextId(), "")
            for (couple in ((value as BreakingObject)).objects) {
                var `object` = this.player!!.getItems().get(couple.first)
                if (`object` == null || couple.second!! < 1 || `object`.getQuantity() < (couple.second)!!) {
                    this.player!!.send("Ea3")
                    break
                }
                var lvl = `object`.getTemplate().getLevel()
                for (k in couple!!.second!! downTo (0 + 1)) {
                    var type = `object`.getTemplate().getType()
                    var rarity = `object`.getRarity()
                    if (type > 11 && type < 16 && type > 23 && type != 81 && type != 82)
                        continue
                    for (entry1 in `object`.getStats().getEffects().entries) {
                        var jet = entry1.value
                        for (rune in Rune.runes) {
                            if (entry1.key == rune.getCharacteristic()) {
                                if (rune.id == 1557 || rune.id == 1558 || rune.id == 7438) {
                                    var puissance = 1.5 * (java.lang.Math.pow((`object`.getTemplate().getLevel()).toDouble(), 2.0) / java.lang.Math.pow((rune.weight).toDouble(), (5.0 / 4.0))) + ((jet - 1) / rune.weight) * (66.66 - 1.5 * (java.lang.Math.pow((`object`.getTemplate().getLevel()).toDouble(), 2.0) / java.lang.Math.pow((rune.weight).toDouble(), (55.0 / 4.0))))
                                    var chance = (java.lang.Math.ceil(puissance)).toInt()
                                    if (chance > 66) chance = 66
                                    else if (chance <= 0) chance = 1
                                    if (Formulas.getRandomValue(1, 100) <= chance)
                                        fragment.addRune(rune.id)
                                } else {
                                    var `val` = (rune.bonus).toDouble()
                                    if (rune.id == 7451 || rune.id == 10662) `val` *= 3.0
                                    var tauxGetMin = World.world.getTauxObtentionIntermediaire(`val`, true, (`val` != 30.toDouble()))
                                    var tauxGetMax = (tauxGetMin / (2.0 / 3.0)) / 0.9
                                    var tauxMax = (java.lang.Math.ceil(tauxGetMax)).toInt()
                                    var tauxGet = (java.lang.Math.ceil(tauxGetMin)).toInt()
                                    var tauxMin = 2 * (tauxMax - tauxGet) - 2

                                    if (rune.id == 7433 || rune.id == 7434 || rune.id == 7435 || rune.id == 7441)
                                        tauxMax++
                                    if (jet < tauxMin) continue
                                    for (i in jet downTo (0 + 1) step tauxMax) {
                                        var j = 0
                                        if (i > tauxMax) j = tauxMax
                                        else j = i
                                        if (j == tauxMax) fragment.addRune(rune.id)
                                        else if (Formulas.getRandomValue(1, 100) < (100 * (tauxMax - j) / (tauxMax - tauxMin)))
                                            fragment.addRune(rune.id)
                                    }
                                }
                            }
                        }
                    }
                    if( (lvl >= 5) &&  !(`object`.parseStatsString().isEmpty())  ) {
                        //println(`object`.parseStatsString())
                        if(false){ // V1 never multiplies native NPC resale prices by rarity
                            var runeID = 0
                            var chance =0
                            when (rarity){
                                2 -> {
                                    runeID = 17202
                                    chance = 20
                                }
                                3 -> {
                                    runeID = 17203
                                    chance = 15
                                }
                                4 -> {
                                    runeID = 17204
                                    chance = 10
                                }
                                5 -> {
                                    runeID = 17205
                                    chance = 5
                                }
                                else -> {
                                }
                            }

                            if (Formulas.getRandomValue(1, 100) <= chance)
                                fragment.addRune(runeID)
                        }
                    }
                }

                if (couple.second == `object`.getQuantity()) {
                    this.player!!.deleteItem(`object`.getGuid())
                    World.world.removeGameObject(`object`.getGuid())
                    SocketManager.SEND_OR_DELETE_ITEM(this, `object`.getGuid())
                } else {
                    `object`.setQuantity(`object`.getQuantity() - (couple.second)!!)
                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player!!, `object`)
                }
            }

            World.world.addGameObject(fragment, true)
            this.player!!.addObjet(fragment)
            SocketManager.GAME_SEND_Ec_PACKET(this!!.player!!, "K;8378")
            SocketManager.GAME_SEND_Ow_PACKET(this!!.player!!)
            SocketManager.GAME_SEND_IO_PACKET_TO_MAP(this.player!!.getCurMap(), this.player!!.getId(), "+8378")
            this.player!!.startActionOnCell(this.player!!.getGameAction())
            ((value as BreakingObject)).objects.clear()
        }
    }

    private fun replayCraft() {
        if (this.player!!.getExchangeAction() != null && this.player!!.getExchangeAction().type == ExchangeAction.CRAFTING)
            if (((this.player!!.getExchangeAction()!!.value as JobAction)).getJobCraft() == null)
                ((this.player!!.getExchangeAction()!!.value as JobAction)).putLastCraftIngredients()
    }

    @Synchronized
        private fun movementItemOrKamas(packet: String) {
        var packet = packet
        if(feature.frigost.quests.QuestPersonalItems.blockedPacket(this.player,packet)){this.player!!.sendMessage("Este objeto de Frigost es personal : se queda en tu mochila.");return;}



        if(this.player!!.getExchangeAction() == null) return
        if(packet.contains("NaN")) {
            this.player!!.sendMessage("Error : StartExchange : (" + this.player!!.getExchangeAction().type + ") : " + packet + "\nA enviar a un administrador.")
            return
        }

        when (this.player!!.getExchangeAction().type) {
            ExchangeAction.TRADING_WITH_ME -> {
                when (packet[2]) {
                    'O' -> {
                        if (packet[3] == '+') {
                            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                var guid = (infos[0]).toLong()
                                var qua = (infos[1])!!.toInt()
                                var price = (infos[2]).toInt()
                                var obj = this.player!!.getItems()[guid]
                                if (obj == null)
                                    return
                                if (qua <= 0 || obj.isAttach())
                                    return
                                if (price <= 0)
                                    return

                                if (qua > obj.getQuantity())
                                    qua = obj.getQuantity()
                                this.player!!.addInStore(obj.getGuid(), price, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio Tienda '" + packet + "' => " + e.message)
                                e.printStackTrace()
                                return
                            }
                        } else {
                            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                var guid = (infos[0]).toLong()
                                var qua = (infos[1]).toInt()
                                if (qua <= 0)
                                    return
                                var obj = World.world.getGameObject(guid)
                                if (obj == null)
                                    return
                                if (qua < 0)
                                    return
                                if (qua > obj.getQuantity())
                                    return
                                if (qua < obj.getQuantity())
                                    qua = obj.getQuantity()
                                this.player!!.removeFromStore(obj.getGuid(), qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio Tienda '" + packet + "' => " + e.message)
                                e.printStackTrace()
                                return
                            }
                        }
                    }
                }
            }
            ExchangeAction.TRADING_WITH_BOUTIQUE -> {
                when (packet[2]) {
                    'O' -> {
                        if (packet[3] == '+') {
                            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                var guid = (infos[0])!!.toLong()
                                var qua = (infos[1]).toInt()
                                var quaInExch = ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchange)).getQuaItem(guid, false)
                                if (!this.player!!.hasItemGuid(guid)) return
                                var obj = World.world.getGameObject(guid)
                                if (obj == null) return
                                if (qua > obj.getQuantity() - quaInExch)
                                    qua = obj.getQuantity() - quaInExch
                                if (qua <= 0)
                                    return

                                ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchange)).addItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                                e.printStackTrace()
                                return
                            }
                        } else {
                            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                var guid = (infos[0]).toLong()
                                var qua = (infos[1]).toInt()
                                if (qua <= 0)
                                    return
                                if (!this.player!!.hasItemGuid(guid))
                                    return

                                var obj = World.world.getGameObject(guid)
                                if (obj == null)
                                    return
                                if (qua > ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchange)).getQuaItem(guid, false))
                                    return

                                ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchange)).removeItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                                e.printStackTrace()
                                return
                            }
                        }
                    }
                    'G' -> {
                        try {
                            var numb = (packet!!.substring(3)).toLong()
                            if (this!!.player!!.getKamas() < numb)
                                numb = this.player!!.getKamas()
                            ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchange)).setKamas(false, numb)
                        } catch (e: NumberFormatException) {
                            World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                            e.printStackTrace()
                            return
                        }
                    }
                }
            }
            ExchangeAction.TRADING_WITH_COLLECTOR -> {
                var Collector = World.world.getCollector(((this.player!!.getExchangeAction()!!.value as Integer).toInt()))
                if (Collector == null || Collector.inFight > 0)
                    return
                when (packet[2]) {
                    'G' -> {
                        if (packet[3] == '-') //Se quita
                        {
                            var P_Kamas = -1L
                            try {
                                P_Kamas = (packet.substring(4)).toInt().toLong()
                            } catch (e: NumberFormatException) {
                                e.printStackTrace()
                                World.world.logger.error("Error Intercambio CC '" + packet + "' => " + e.message)
                            }
                            if (P_Kamas < 0)
                                return
                            if (Collector.kamas >= P_Kamas) {//Faille no conocido ! :p
                                var P_Retrait = Collector.kamas - P_Kamas
                                Collector.kamas = Collector.kamas - P_Kamas
                                if (P_Retrait < 0) {
                                    P_Retrait = 0
                                    P_Kamas = Collector.kamas
                                }
                                Collector.kamas = P_Retrait
                                this.player!!.addKamas((P_Kamas).toLong())
                                SocketManager.GAME_SEND_STATS_PACKET(this.player!!)
                                SocketManager.GAME_SEND_EsK_PACKET(this.player!!, "G" + Collector.kamas)
                            }
                        }
                    }
                    'O' -> {
                        if (packet[3] == '-') //Se quita
                        {
                            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            var guid = 0L
                            var qua = (0).toInt()
                            try {
                                guid = (infos[0]).toLong()
                                qua = (infos[1]).toInt()
                            } catch (e: NumberFormatException) {
                                // ok
                                return
                            }

                            if (guid <= 0 || qua <= 0)
                                return

                            var obj = World.world.getGameObject(guid)
                            if (obj == null)
                                return

                            if (Collector.haveObjects(guid)) {
                                Collector.removeFromCollector(this.player!!, guid, qua)
                            }
                            Collector.addLogObjects(guid, obj)
                        }
                    }
                }
                Database.getStatics().guildData!!.update((this.player!!.getGuild())!!)
            }
            ExchangeAction.BREAKING_OBJECTS -> {
                var breakingObject = ((this.player!!.getExchangeAction()!!.value as BreakingObject))
                if (packet[2] == 'O') {
                    if (packet[3] == '+') {
                        if (breakingObject.objects.size >= 8)
                            return

                        var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                        try {
                            var id = (infos[0]).toLong()
                            var qua = (infos[1]).toInt()
                            if (!this.player!!.hasItemGuid(id))
                                return

                            var `object` = this.player!!.getItems().get(id)
                            if (`object` == null || `object`.isAttach())
                                return
                            if (qua < 1)
                                return
                            if (qua > `object`.getQuantity())
                                qua = `object`.getQuantity()
                            var type = `object`.getTemplate().getType()
                            if (type > 11 && type < 16 && type > 23 && type != 81 && type != 82)
                                return

                            SocketManager.SEND_EMK_MOVE_ITEM(this, 'O', "+",(id).toString()+ "|" + breakingObject.addObject(id, qua))
                        } catch (e: NumberFormatException) {
                            World.world.logger.error("Error Intercambio CC '" + packet + "' => " + e.message)
                            e.printStackTrace()
                            return
                        }
                    } else if (packet[3] == '-') {
                        var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                        try {
                            var id = (infos[0]).toLong()
                            var qua = (infos[1]).toInt()
                            var `object` = World.world.getGameObject(id)
                            if (`object` == null)
                                return
                            if (qua < 1)
                                return

                            var quantity = breakingObject.removeObject(id, qua)
                            if (quantity <= 0)
                                SocketManager.SEND_EMK_MOVE_ITEM(this, 'O', "-",(id).toString()+ "")
                            else
                                SocketManager.SEND_EMK_MOVE_ITEM(this, 'O', "+",(id).toString()+ "|" + quantity)
                        } catch (e: NumberFormatException) {
                            World.world.logger.error("Error Intercambio CC '" + packet + "' => " + e.message)
                            e.printStackTrace()
                            return
                        }
                    }
                } else if(packet[2] == 'R') {
                    var count = (packet.substring(3)).toInt()
                    breakingObject.count = count
                    TimerWaiter.addNext( {
                        for (i in 0 until count) {
                            if(breakingObject.isStop) break
                            try {
                                Thread.sleep(1000)
                            } catch (e: InterruptedException) {
                                e!!.printStackTrace()
                            }
                            this.player!!.send("EA" + (breakingObject.count - (i + 1)))
                            this!!.ready()
                        }
                        if(breakingObject.isStop) this.player!!.send("Ea2")
                        else this.player!!.send("Ea1")
                        breakingObject.isStop = false
                    }, 10, TimeUnit.MILLISECONDS)
                } else if(packet[2] == 'r') {
                    breakingObject.isStop = true
                }
            }
            ExchangeAction.IN_MOUNT -> {
                var mount = this.player!!.getMount()
                if (mount == null) return
                when (packet[2]) {
                    'O' -> {
                        var id = 0L
                        var cant = 0
                        try {
                            id = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[0].toLong()
                            cant = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[1].toInt()
                        } catch (e: Exception) {
                            World.world.logger.error("Error Intercambio DD '" + packet + "' => " + e.message)
                            e.printStackTrace()
                            return
                        }
                        if (id == 0L || cant <= 0)
                            return
                        if (World.world.getGameObject(id) == null) {
                            SocketManager.GAME_SEND_MESSAGE(this.player!!, "Error 1 de inventario de dragopavo : ¡el objeto no existe!")
                            return
                        }
                        when (packet[3]) {
                            '+' -> mount.addObject(id, cant, this.player!!)
                            '-' -> {
                                mount.removeObject(id, cant, this.player!!)
                            }
                            ',' -> {
                            }
                        }
                    }
                }

            }
            ExchangeAction.TRADING_WITH_NPC_EXCHANGE -> {
                when (packet[2]) {
                    'O' -> {
                        if (packet[3] == '+') {
                            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                var guid = (infos[0])!!.toLong()
                                var qua = (infos[1]).toInt()
                                var quaInExch = ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchange)).getQuaItem(guid, false)
                                if (!this.player!!.hasItemGuid(guid)) return
                                var obj = this.player!!.getItems()[guid]
                                if (obj == null) return
                                if (qua > obj.getQuantity() - quaInExch)
                                    qua = obj.getQuantity() - quaInExch
                                if (qua <= 0 || obj.isAttach())
                                    return

                                //((this.player.getExchangeAction()!!.value as PlayerExchange.NpcExchange)).setKamas(true, kamas)
                                ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchange)).addItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                                e.printStackTrace()
                                return
                            }
                        } else {
                            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                var guid = (infos[0]).toLong()
                                var qua = (infos[1]).toInt()
                                if (qua <= 0)
                                    return
                                if (!this.player!!.hasItemGuid(guid))
                                    return

                                var obj = World.world.getGameObject(guid)
                                if (obj == null)
                                    return
                                if (qua > ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchange)).getQuaItem(guid, false))
                                    return

                                //((this.player.getExchangeAction()!!.value as PlayerExchange.NpcExchange)).setKamas(true, kamas)
                                ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchange)).removeItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                                e.printStackTrace()
                                return
                            }
                        }
                    }
                    'G' -> {
                        try {
                            var numb = (packet!!.substring(3)).toLong()
                            if (this!!.player!!.getKamas() < numb)
                                numb = this.player!!.getKamas()
                            ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchange)).setKamas(false, numb)
                        } catch (e: NumberFormatException) {
                            World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                            e.printStackTrace()
                            return
                        }
                    }
                }
            }
            ExchangeAction.TRADING_WITH_NPC_PETS -> {
                when (packet[2]) {
                    'O' -> {
                        if (packet[3] == '+') {
                            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                var guid = (infos[0])!!.toLong()
                                var qua = (infos[1]).toInt()
                                var quaInExch = ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchangePets)).getQuaItem(guid, false)
                                if (!this.player!!.hasItemGuid(guid))
                                    return
                                var obj = this.player!!.getItems()[guid]
                                if (obj == null)
                                    return

                                if (qua > obj.getQuantity() - quaInExch)
                                    qua = obj.getQuantity() - quaInExch
                                if (qua <= 0 || obj.isAttach())
                                    return

                                ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchangePets)).addItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio Mascotas '" + packet + "' => " + e.message)
                                e.printStackTrace()
                                return
                            }
                        } else {
                            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                var guid = (infos[0]).toLong()
                                var qua = (infos[1]).toInt()
                                if (qua <= 0)
                                    return
                                if (!this.player!!.hasItemGuid(guid))
                                    return

                                var obj = World.world.getGameObject(guid)
                                if (obj == null)
                                    return
                                if (qua > ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchangePets)).getQuaItem(guid, false))
                                    return

                                ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchangePets)).removeItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio Mascotas '" + packet + "' => " + e.message)
                                e.printStackTrace()
                                return
                            }
                        }
                    }
                    'G' -> {
                        try {
                            var numb = (packet.substring(3)).toLong()
                            if (numb < 0)
                                return
                            if (this!!.player!!.getKamas() < numb)
                                numb = this.player!!.getKamas()
                            ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchangePets)).setKamas(false, numb)
                        } catch (e: NumberFormatException) {
                            World.world.logger.error("Error Intercambio Mascotas '" + packet + "' => " + e.message)
                            e.printStackTrace()
                            return
                        }
                    }
                }
            }
            ExchangeAction.TRADING_WITH_NPC_SELL_STUFF -> {
                when (packet[2]) {
                    'O' -> {
                        if (packet[3] == '+') {
                            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                var guid = (infos[0])!!.toLong()
                                var qua = (infos[1]).toInt()
                                var quaInExch = ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchangeSellItem)).getQuaItem(guid, false)
                                if (!this.player!!.hasItemGuid(guid)) return
                                var obj = this.player!!.getItems()[guid]
                                if (obj == null) return
                                if (qua > obj.getQuantity() - quaInExch)
                                    qua = obj.getQuantity() - quaInExch
                                if (qua <= 0 || obj.isAttach())
                                    return

                                var type = (obj.getTemplate().getType())!!
                                if ((ArrayUtils.contains(Constant.ITEM_SUPERTYPE_CAPTURE,type))){
                                    SocketManager.GAME_SEND_MESSAGE(this.player!!,"<b>[Rachet & B(l)ank]</b> Puede que aún necesites eso, te lo dejo.")
                                    return
                                }

                                var kamasActuel =  ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchangeSellItem)).getKamas(true)
                                var kamas = ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchangeSellItem)).getKamasSwitchItem(guid, qua)
                                kamas = kamasActuel + kamas
                                ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchangeSellItem)).setKamas(true, kamas)
                                ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchangeSellItem)).addItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                                e.printStackTrace()
                                return
                            }
                        } else {
                            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                var guid = (infos[0]).toLong()
                                var qua = (infos[1]).toInt()
                                if (qua <= 0)
                                    return
                                if (!this.player!!.hasItemGuid(guid))
                                    return

                                var obj = World.world.getGameObject(guid)
                                if (obj == null)
                                    return
                                if (qua > ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchangeSellItem)).getQuaItem(guid, false))
                                    return

                                var kamasActuel =  ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchangeSellItem)).getKamas(true)
                                var kamas = ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchangeSellItem)).getKamasSwitchItem(guid, qua)
                                if (obj.getTemplate().getBoutique() > 0)
                                    kamas = 0
                                if(kamasActuel > kamas){
                                    kamas = kamasActuel - kamas
                                }
                                else{
                                    kamas = 0
                                }
                                ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchangeSellItem)).setKamas(true, kamas)
                                ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchangeSellItem)).removeItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                                e.printStackTrace()
                                return
                            }
                        }
                    }
                    'G' -> {
                        try {
                            var numb = (packet!!.substring(3)).toLong()
                            if (this!!.player!!.getKamas() < numb)
                                numb = this.player!!.getKamas()
                            ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcExchangeSellItem)).setKamas(false, numb)
                        } catch (e: NumberFormatException) {
                            World.world.logger.error("Error Intercambio NPC '" + packet + "' => " + e.message)
                            e.printStackTrace()
                            return
                        }
                    }
                }
            }
            ExchangeAction.TRADING_WITH_NPC_BREAK -> {
                when (packet[2]) {
                    'O' -> {
                        if (packet[3] == '+') {
                            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                var guid = (infos[0])!!.toLong()
                                var qua = (infos[1]).toInt()
                                var quaInExch = ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcBreakItem)).getQuaItem(guid, false)
                                if (!this.player!!.hasItemGuid(guid))
                                    return
                                var obj = this.player!!.getItems()[guid]
                                if (obj == null)
                                    return

                                if (qua > obj.getQuantity() - quaInExch)
                                    qua = obj.getQuantity() - quaInExch
                                if (qua <= 0 || obj.isAttach())
                                    return

                                var type = obj.getTemplate().getType()
                                if( ArrayUtils.contains( Constant.FILTER_EQUIPEMENT,type) && !(ArrayUtils.contains( Constant.ITEM_SUPERTYPE_CAPTURE,type) ) ){

                                }
                                else{
                                    SocketManager.GAME_SEND_MESSAGE(this.player!!,"<b>[Bris'Heur]</b> No haré nada con eso, puedes quedártelo.")
                                    return
                                }

                                SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this.player!!.getGameClient(), 'G', "",(qua).toString()+ "")
                                ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcBreakItem)).addItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio kamas '" + packet + "' => " + e.message)
                                e.printStackTrace()
                                return
                            }
                        } else {
                            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                var guid = (infos[0]).toLong()
                                var qua = (infos[1]).toInt()
                                if (qua <= 0)
                                    return
                                if (!this.player!!.hasItemGuid(guid))
                                    return

                                var obj = World.world.getGameObject(guid)
                                if (obj == null)
                                    return
                                if (qua > ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcBreakItem)).getQuaItem(guid, false))
                                    return

                                ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcBreakItem)).removeItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio kamas '" + packet + "' => " + e.message)
                                e.printStackTrace()
                                return
                            }
                        }
                    }
                    'G' -> {
                        try {
                            var numb = (packet.substring(3)).toLong()
                            if (numb < 0)
                                return
                            if (this!!.player!!.getKamas() < numb)
                                numb = this.player!!.getKamas()
                            ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcBreakItem)).setKamas(false, numb)
                        } catch (e: NumberFormatException) {
                            World.world.logger.error("Error Intercambio kamas '" + packet + "' => " + e.message)
                            e.printStackTrace()
                            return
                        }
                    }
                }
            }
            ExchangeAction.TRADING_WITH_NPC_PETS_RESURRECTION -> {
                when (packet[2]) {
                    'O' -> {
                        if (packet[3] == '+') {
                            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {

                                var guid = (infos[0])!!.toLong()
                                var qua = (infos[1]).toInt()
                                var quaInExch = ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcRessurectPets)).getQuaItem(guid, false)
                                if (!this.player!!.hasItemGuid(guid))
                                    return
                                var obj = World.world.getGameObject(guid)
                                if (obj == null)
                                    return

                                if (qua > obj.getQuantity() - quaInExch)
                                    qua = obj.getQuantity() - quaInExch
                                if (qua <= 0)
                                    return

                                ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcRessurectPets)).addItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio RMascotas '" + packet + "' => " + e.message)
                                e.printStackTrace()
                                return
                            }
                        } else {
                            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                var guid = (infos[0]).toLong()
                                var qua = (infos[1]).toInt()
                                if (qua <= 0)
                                    return
                                if (!this.player!!.hasItemGuid(guid))
                                    return

                                var obj = World.world.getGameObject(guid)
                                if (obj == null)
                                    return
                                if (qua > ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcRessurectPets)).getQuaItem(guid, false))
                                    return

                                ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcRessurectPets)).removeItem(guid, qua)
                            } catch (e: NumberFormatException) {
                                World.world.logger.error("Error Intercambio RMascotas '" + packet + "' => " + e.message)
                                e.printStackTrace()
                                return
                            }
                        }
                    }
                    'G' -> {
                        try {
                            var numb = (packet.substring(3)).toLong()
                            if (numb < 0)
                                return
                            if (this!!.player!!.getKamas() < numb)
                                numb = this.player!!.getKamas()
                            ((this.player!!.getExchangeAction()!!.value as PlayerExchange.NpcRessurectPets)).setKamas(false, (numb).toLong())
                        } catch (e: NumberFormatException) {
                            e.printStackTrace()
                            return
                        }
                    }
                }
            }
            ExchangeAction.AUCTION_HOUSE_SELLING -> {
                when (packet[3]) {
                    '-' -> {
                        var count = 0
                        var cheapestID = 0
                        try {
                            cheapestID = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[0].toInt()
                            count = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[1].toInt()
                        } catch (e: Exception) {
                            World.world.logger.error("Error Intercambio HDV '" + packet + "' => " + e.message)
                            e.printStackTrace()
                            return
                        }
                        if (count <= 0)
                            return
                        var recover = this.player!!.getAccount().recoverItem(cheapestID) //Quita el objeto de la lista de venta del cuenta
                        if(recover) {
                            SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this, '-', "",(cheapestID).toString()+ "")
                            // DEMONIS_HDV_RELIST_REFRESH_1541
                            // El retirada de una ofrece debe reconstruire immediatement la lista vendeur.
                            // Sin este rafraichissement, el cliente conserva un estado local obsoleto que
                            // impide de remettre el mismo objeto en venta hasta el próximo EL completo.
                            var currentHdv = (World.world.getHdv(java.lang.Math.abs((this.player!!.getExchangeAction()!!.value as Int))))
                            if (currentHdv != null) {
                                SocketManager.GAME_SEND_HDVITEM_SELLING(this.player!!, currentHdv)
                            }

                        }
                        else{
                            this.player!!.sendMessage("Se ha detectado un error durante el proceso, informa del problema en la sección 'Soporte'|'Bug' de Discord ")
                        }
                    }
                    '+' -> {
                        if ((java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[1]).toInt() > 127) {
                            SocketManager.GAME_SEND_MESSAGE(this.player!!, "Has alcanzado el límite máximo del número de objetos.")
                            return
                        }

                        var itmID = 0L
                         var price = 0
                        var amount = 0
                        try {
                            itmID = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[0].toLong()
                            amount = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[1].toByte().toInt()
                            price = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[2].toInt()
                        } catch (e: Exception) {
                            World.world.logger.error("Error Intercambio HDV '" + packet + "' => " + e.message)
                            // Arrive quand price n'est pas dans le pacquet. C'est que le joueur ne veut pas mettre dans un hdv, mais dans autre chose ... Un paquet qui est MO+itmID || qt?
                            // Peeut-?tre apr?sa voir utilis!!? le concasseur ...
                            e.printStackTrace()
                            SocketManager.GAME_SEND_MESSAGE(this.player!!, "Se ha producido un error al poner en venta tu objeto. Por favor reconéctate para corregir el error. Personaje " + this.getPlayer().getName() + " y paquete " + packet + ".")
                            return
                        }

                        if (amount <= 0 || price <= 0)
                            return
                        if (java.util.regex.Pattern.compile("\\|").split(packet.substring(1))[2] == "0" || java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[2] == "0" || java.util.regex.Pattern.compile("\\|").split(packet.substring(3))[2] == "0")
                            return

                        var curHdv = World.world.getHdv(java.lang.Math.abs((this.player!!.getExchangeAction()!!.value as Int))) ?: return
                        curHdv.hdvId
                        var taxe = ((price).toInt() * (curHdv.taxe / 100))
                        if (taxe < 0)
                            return

                        if (!this!!.player!!.hasItemGuid(itmID))//V?rifie si le this.playernnage a bien l'item sp?cifi? et l'argent pour payer la taxe
                            return
                        if (this.player!!.getAccount().countHdvEntries(curHdv.hdvId) >= curHdv.maxAccountItem) {
                            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "058")
                            return
                        }
                        if (this.player!!.getKamas() < taxe) {
                            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "176")
                            return
                        }

                        var obj = World.world.getGameObject(itmID) //R?cup?re el objeto
                        if (obj!!.isAttach()) return
                        this.player!!.addKamas((taxe * -1).toLong()) //Retire le importe de la taxe au this.playernnage
                        SocketManager.GAME_SEND_STATS_PACKET(this.player!!) //Pone a día los kamas del cliente

                        var qua = if (amount == 1) 1 else if (amount == 2) 10 else 100
                        if (qua > obj!!.getQuantity())//Si quiere poner más de esta objeto en venta que este que él poss?de
                            return
                        var rAmount = (java.lang.Math.pow(10.0, amount.toDouble()) / 10).toInt()
                        var newQua = (obj!!.getQuantity() - rAmount)
                        if (newQua <= 0)//Si es varios objetos juntos quita solo la quantit? de posta en venta
                        {
                            this.player!!.removeItem(itmID) //Enl?ve l'item de l'inventaire du this.playernnage
                            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player!!, itmID) //Envía un paquete al cliente para quitar el objeto de su inventario
                        } else {
                            obj!!.setQuantity(obj!!.getQuantity() - rAmount)
                            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player!!, obj)
                            var newObj = GameObject.getCloneObjet(obj, rAmount)
                            World.world.addGameObject(newObj, true)
                            obj = newObj
                        }
                        var toAdd = HdvEntry(World.world.getNextObjectHdvId(), price, amount.toByte(), this.player!!.getAccount().id, obj)
                        toAdd.sellerPlayer = this.player!!.getId()
                        curHdv.addEntry(toAdd, false) // Añade el ofrece en el HDV réellement abierto por el jugador.
                        SocketManager.GAME_SEND_EXCHANGE_OTHER_MOVE_OK(this, '+', "", toAdd.parseToEmK())
                        // En HDV global, le rafraîchissement doit!! réutiliser l'instance courante.
                        // Una instancia resuelta desde la mapa viderait artificiellement la lista vendeur.
                        SocketManager.GAME_SEND_HDVITEM_SELLING(this.player!!, curHdv)
                        Database.getStatics().playerData!!.update(this.player!!)
                        }
                }
            }
            ExchangeAction!!.CRAFTING -> {
                //Si no acción de crafteo, se se para la
                if (!((this.player!!.getExchangeAction()!!.value as JobAction)).isCraft())
                    return
                if (packet[2] == 'O') //((this.player.getExchangeAction()!!.value as JobAction)).getJobCraft() == null
                {
                    packet = packet.replace("-", ";-").replace("+", ";+").substring(4)
                    for (part in java.util.regex.Pattern.compile(";").split(packet)) {
                        try {
                            var c = part[0]
                            var infos = java.util.regex.Pattern.compile("\\|").split(part.substring(1))
                            var id = (infos[0]).toLong()
                            var quantity = (infos[1]).toInt()
                            if (quantity <= 0) return
                            if (c == '+') {
                                if (!this.player!!.hasItemGuid(id))
                                    return

                                var obj = this.player!!.getItems().get(id)
                                if (obj == null || obj.isAttach())
                                    return
                                if (obj.getQuantity() < quantity)
                                    quantity = obj.getQuantity()
                                if(obj.getObvijevanId() != 0){
                                    this.player!!.sendMessage("No es posible fabricar/FM un item Obvijevant, empieza por disociar tu item de su Obvejivant")
                                    return
                                }

                                if(obj.getMimibiote() != -1){
                                    this.player!!.sendMessage("No es posible fabricar/FM un item Mimibiote, empieza por disociar tu item de su mimibiote")
                                    return
                                }


                                ((this.player!!.getExchangeAction()!!.value as JobAction)).addIngredient(this.player!!, id, quantity)
                            } else if (c == '-') {
                                ((this.player!!.getExchangeAction()!!.value as JobAction)).addIngredient(this.player!!, id, -quantity)
                            }
                        } catch (e: Exception) {
                            e.printStackTrace()
                        }
                    }
                } else if (packet[2] == 'R') {
                    if (((this.player!!.getExchangeAction()!!.value as JobAction))!!.getJobCraft() == null) {
                        var job = ((this.player!!.getExchangeAction()!!.value as JobAction))
                        ((this.player!!.getExchangeAction()!!.value as JobAction)).setJobCraft(((this.player!!.getExchangeAction()!!.value as JobAction)).oldJobCraft)
                        ready()
                    }
                    ((this.player!!.getExchangeAction()!!.value as JobAction)).getJobCraft().setAction((packet.substring(3)).toInt())
                } else if (packet[2] == 'r') {
                    if (this.player!!.getExchangeAction().value != null) {
                        if (((this.player!!.getExchangeAction()!!.value as JobAction)).getJobCraft() != null) {
                            ((this.player!!.getExchangeAction()!!.value as JobAction)).broken = true
                        }
                    }
                }
            }
            ExchangeAction.IN_BANK -> {
                when (packet[2]) {
                    'G' -> {
                        if (Main.INSTANCE.tradeAsBlocked)
                            return
                        var kamas = 0L
                        try {
                            kamas = (packet.substring(3)).toLong()
                        } catch (e: Exception) {
                            World.world.logger.error("Error Intercambio Banco '" + packet + "' => " + e.message)
                            e.printStackTrace()
                            return
                        }
                        if (kamas == 0L)
                            return

                        synchronized(this.player!!) { synchronized(this.player!!.getAccount()) {
                        if (kamas > 0)//Si Se añade de kamas a la banco
                        {
                            if (this.player!!.getKamas() < kamas)
                                kamas = this.player!!.getKamas()
                            // TODO : La gestión de négatif
                            if(Formulas!!.willLongAdditionOverflow(this.player!!.getBankKamas(),kamas!!)){
                                this.player!!.setBankKamas(this.player!!.getBankKamas() + kamas) //Se ajthise los kamas a la banco
                                this.player!!.setKamas(this.player!!.getKamas() - kamas) //On retire les kamas du this.playernnage
                            }
                            else{
                                this.player!!.setBankKamas(this.player!!.getBankKamas() + kamas) //Se ajthise los kamas a la banco
                                this.player!!.setKamas(this.player!!.getKamas() - kamas) //On retire les kamas du this.playernnage
                            }

                            //(this.player.setBankKamas(this.player.getBankKamas())!! + kamas) //On ajthise les kamas a la banque
                            //(this.player.setKamas(this.player!!.getKamas())!! - kamas) //On retire les kamas du this.playernnage
                            SocketManager.GAME_SEND_STATS_PACKET(this.player!!)
                            SocketManager.GAME_SEND_EsK_PACKET(this.player!!, "G" + this.player!!.getBankKamas())
                        } else {
                            kamas = -kamas //Se repasse en positif
                            if (this!!.player!!.getBankKamas() < kamas)
                                kamas = this.player!!.getBankKamas()
                            this.player!!.setBankKamas(this.player!!.getBankKamas() - kamas) //Se quita los kamas de la banco
                            this.player!!.setKamas(this.player!!.getKamas() + kamas) //On ajthise les kamas du this.playernnage
                            SocketManager.GAME_SEND_STATS_PACKET(this.player!!)
                            SocketManager.GAME_SEND_EsK_PACKET(this.player!!, "G" + this.player!!.getBankKamas())
                        }
                        }}

                    }
                    'O' -> {
                        if (Main.INSTANCE.tradeAsBlocked)
                            return
                        var guid = 0L
                        var qua = 0
                        try {
                            guid = (java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[0]).toLong()
                            qua = (java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[1]).toInt()
                        } catch (e: Exception) {
                            World.world.logger.error("Error Intercambio Banco '" + packet + "' => " + e.message)
                            e.printStackTrace()
                            return
                        }

                        if (guid == 0.toLong() || qua <= 0)
                            return

                        when (packet[3]) {
                            '+' -> this.player!!.addInBank(guid, qua)
                            '-' -> {
                                var `object` = World.world.getGameObject(guid)
                                if(`object` != null) {
                                    if (`object`.getTxtStat().containsKey(Constant.STATS_OWNER_1)) {
                                        var player = World.world!!.getPlayerByName((`object`.getTxtStat().get(Constant.STATS_OWNER_1))!!)
                                        if (player != null) {
                                            if (!player!!.getName().equals(this.player!!.getName()))
                                                return
                                        }
                                    }
                                    this.player!!.removeFromBank(guid, qua)
                                }
                            }
                        }
                    }
                }
            }
            ExchangeAction.IN_TRUNK -> {
                if (Main.INSTANCE!!.tradeAsBlocked)
                    return
                var t = (this.player!!.getExchangeAction()!!.value as Trunk)
                when (packet[2]) {
                    'G' -> {
                        var kamas = 0L
                        try {
                            kamas = (packet.substring(3)).toInt().toLong()
                        } catch (e: Exception) {
                            World.world.logger.error("Error Intercambio Cofre '" + packet + "' => " + e.message)
                            e.printStackTrace()
                            return
                        }

                        if (kamas == 0L)
                            return

                        if (kamas > 0)//Si Se ajthise de kamas al cofre
                        {
                            if (this.player!!.getKamas() < kamas)
                                kamas = this.player!!.getKamas()
                            t.kamas = t.kamas + kamas //On!! ajthise les kamas au coffre
                            this.player!!.setKamas(this.player!!.getKamas() - kamas) //On retire les kamas du this.playernnage
                            SocketManager.GAME_SEND_STATS_PACKET(this.player!!)
                        } else {
                            kamas = -kamas //Se repasse en positif
                            if (t.kamas < kamas)
                                kamas = t!!.kamas
                            t.kamas = t.kamas - kamas //On!! retire les kamas de la banque
                            this.player!!.setKamas(this.player!!.getKamas() + kamas) //On ajthise les kamas du this.playernnage
                            SocketManager.GAME_SEND_STATS_PACKET(this!!.player!!)
                        }
                        World.world.getOnlinePlayers().stream().filter { player -> player!!.getExchangeAction() != null && player!!.getExchangeAction().type == ExchangeAction.IN_TRUNK && ((this.player!!.getExchangeAction()!!.value as Trunk)).id == ((player!!.getExchangeAction()!!.value as Trunk)).id }
                                .forEach { P -> SocketManager.GAME_SEND_EsK_PACKET(P, "G" + t.kamas) }
                        Database.getDynamics().trunkData!!.update(t)
                    }
                    'O' -> {
                        var guid = 0L
                        var qua = 0
                        try {
                            guid = (java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[0]).toLong()
                            qua = (java.util.regex.Pattern.compile("\\|").split(packet.substring(4))[1]).toInt()
                        } catch (e: Exception) {
                            World.world.logger.error("Error Intercambio Cofre '" + packet + "' => " + e.message)
                            e.printStackTrace()
                            return
                        }

                        if (guid == 0.toLong() || qua <= 0)
                            return

                        when (packet[3]) {
                            '+' -> t.addInTrunk(guid, qua, this.player!!)
                            '-' -> {
                                t.removeFromTrunk(guid, qua, this.player!!)
                            }
                        }
                    }
                }
            }
            ExchangeAction.CRAFTING_SECURE_WITH, ExchangeAction.TRADING_WITH_PLAYER -> {
                when (packet[2]) {
                    'O' -> {
                        if (packet[3] == '+') {
                            for (arg in java.util.regex.Pattern.compile("\\+").split(packet.substring(4))) {
                                var infos = java.util.regex.Pattern.compile("\\|").split(arg)
                                try {
                                    var guid = (infos[0])!!.toLong()
                                    var qua = (infos[1]).toInt()
                                    var quaInExch = ((this.player!!.getExchangeAction()!!.value as PlayerExchange)).getQuaItem(guid, this.player!!.getId())
                                    if (!this.player!!.hasItemGuid(guid)) {
                                        return
                                    }
                                    var obj = this.player!!.getItems()[guid]
                                    if (obj == null){
                                        return
                                    }
                                    if (qua > obj.getQuantity() - quaInExch)
                                        qua = obj.getQuantity() - quaInExch
                                    if (qua <= 0 || obj.isAttach()) {
                                        //this.player.sendMessage("Tu ne peux" + e.getMessage())
                                        return
                                    }
                                    ((this!!.player!!.getExchangeAction()!!.value as PlayerExchange)).addItem(guid, qua, this.player!!.getId())
                                } catch (e: NumberFormatException) {
                                    this.player!!.sendMessage("Error : PlayerExchange : " + packet + "\n" + e.message)
                                    e.printStackTrace()
                                    return
                                }
                            }
                        } else {
                            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(4))
                            try {
                                var guid = (infos[0]).toLong()
                                var qua = (infos[1]).toInt()
                                if (qua <= 0)
                                    return
                                if (!this.player!!.hasItemGuid(guid))
                                    return

                                var obj = this.player!!.getItems()[guid]
                                if (obj == null)
                                    return
                                if (qua > ((this.player!!.getExchangeAction()!!.value as PlayerExchange)).getQuaItem(guid, this.player!!.getId()))
                                    return

                                ((this!!.player!!.getExchangeAction()!!.value as PlayerExchange)).removeItem(guid, qua, this.player!!.getId())
                            } catch (e: NumberFormatException) {
                                this.player!!.sendMessage("Error : PlayerExchange : " + packet + "\n" + e.message)
                                e.printStackTrace()
                                return
                            }
                        }
                    }
                    'G' -> {
                        try {
                            if(packet!!.substring(3).contains("NaN")) return
                            var numb = (packet!!.substring(3)).toLong()
                            if (this.player!!.getKamas() < numb)
                                numb = this.player!!.getKamas()
                            if (numb < 0)
                                return
                            ((this.player!!.getExchangeAction()!!.value as PlayerExchange)).setKamas(this.player!!.getId(), numb)
                        } catch (e: NumberFormatException) {
                            World.world.logger.error("Error Intercambio PvP '" + packet + "' => " + e.message)
                            e.printStackTrace()
                            return
                        }
                    }
                }
            }
        }
    
    }

    /* private void recursiveBreakingObject(BreakingObject breakingObject, final int i, int count) {
        if (breakingObject.isStop() || !(i < count)) {
            if (breakingObject.isStop()) this.player.send("Ea2");
            else this.player.send("Ea1");
            breakingObject.isStop = false;
            return;
        }

        TimerWaiter.addNext(() -> {
            this.player.send("EA" + (breakingObject.getCount() - i));
            ArrayList<Couple<Long, Integer>> objects = new ArrayList<>(breakingObject.getObjects());
            this.ready();
            breakingObject.setObjects(objects);
            this.recursiveBreakingObject(breakingObject, i + 1, count);
        }, 1000, TimeUnit.MILLISECONDS);
    }*/
    @Synchronized
        private fun movementItemOrKamasDons(packet: String) {
        if (feature.frigost.quests.QuestPersonalItems.blockedPacket(this.player, packet)) { this.player!!.sendMessage("Este objeto de Frigost es personal : se queda en tu mochila."); return; }

        if (this.player!!.getExchangeAction() != null && this.player!!.getExchangeAction().type == ExchangeAction.CRAFTING_SECURE_WITH) {
            if (((this.player!!.getExchangeAction()!!.value as CraftSecure)).getNeeder() == this.player) {
                var type = (java.lang.String.valueOf(packet[0])).toByte()
                when (packet[1]) {
                    'O' -> {
                        var split = java.util.regex.Pattern.compile("\\|").split(packet.substring(3))
                        var adding = packet[2] == '+'
                        var guid = (split[0]).toLong()
                        var quantity = (split[1]).toInt()
                        ((this.player!!.getExchangeAction()!!.value as CraftSecure)).setPayItems(type, adding, guid, quantity)
                    }
                    'G' -> {
                        ((this.player!!.getExchangeAction()!!.value as CraftSecure)).setPayKamas(type, ((packet.substring(2)).toInt()).toLong())
                    }
                }
            }
        }
    
    }

    private fun askOfflineExchange() {
        if (this.player!!.getExchangeAction() != null || this.player!!.getFight() != null || this.player!!.isAway())
            return
        if (this.player!!.parseStoreItemsList().isEmpty()) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "123")
            return
        }
        if (SoulStone.isInArenaMap((this.player!!.getCurMap().getId()).toInt()) || this.player!!.getCurMap().mapNoMerchant()) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "113")
            return
        }
        if (this.player!!.getCurMap().getId().toInt() == 33 || this.player!!.getCurMap().getId().toInt() == 38 || this.player!!.getCurMap().getId().toInt() == 4601 || this.player!!.getCurMap().getId().toInt() == 4259 || this.player!!.getCurMap().getId().toInt() == 8036 || this.player!!.getCurMap().getId().toInt() == 10301) {
            if (this.player!!.getCurMap().getStoreCount() >= 25) {
                SocketManager.GAME_SEND_Im_PACKET(this.player!!, "125;25")
                return
            }
        } else if (this.player!!.getCurMap().getStoreCount() >= 6) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "125;6")
            return
        }
        for (entry in this.player!!.getStoreItems().entries) {
            if (entry.value <= 0) {
                this.kick()
                return
            }
        }


        var taxe = this.player!!.storeAllBuy() / 1000
        if (taxe < 0) {
            this.kick()
            return
        }

        SocketManager.GAME_SEND_Eq_PACKET(this.player!!, (taxe).toLong())
    }

    private fun offlineExchange() {
        if (SoulStone.isInArenaMap((this.player!!.getCurMap().getId()).toInt()) || this.player!!.getCurMap().mapNoMerchant()) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "113")
            return
        }
        if (this.player!!.getCurMap().getId().toInt() == 33 || this.player!!.getCurMap().getId().toInt() == 38 || this.player!!.getCurMap().getId().toInt() == 4601 || this.player!!.getCurMap().getId().toInt() == 4259 || this.player!!.getCurMap().getId().toInt() == 8036 || this.player!!.getCurMap().getId().toInt() == 10301) {
            if (this.player!!.getCurMap().getStoreCount() >= 25) {
                SocketManager.GAME_SEND_Im_PACKET(this.player!!, "125;25")
                return
            }
        } else if (this.player!!.getCurMap().getStoreCount() >= 6) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "125;6")
            return
        }
        var taxe = this.player!!.storeAllBuy() / 1000
        if (this.player!!.getKamas() < taxe) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "176")
            return
        }
        if (taxe < 0) {
            SocketManager.GAME_SEND_MESSAGE(this.player!!, "Error de modo mercader, la suma es negativa.")
            return
        }
        var orientation = Formulas.getRandomValue(1, 3)
        this.player!!.setKamas(this.player!!.getKamas() - taxe)
        this.player!!.set_orientation(orientation)
        var map = (this.player!!.getCurMap())!!
        this.player!!.setShowSeller(true)
        World.world.addSeller(this.player!!)
        this.kick()
        map.getPlayers().stream().filter { player -> player != null && player!!.isOnline() }.forEach { player -> SocketManager.GAME_SEND_MERCHANT_LIST(player, player!!.getCurMap().getId()) }
    }

    @Synchronized
        private fun putInInventory(packet: String) { // TODO : gestionado que los caso de echange interno sin cambiar aquella con de objetos
        if(this.player!!.getExchangeAction() != null && this.player!!.getExchangeAction().type == ExchangeAction.IN_MOUNTPARK) {
            var id = -1L
            var park = this.player!!.getCurMap().getMountPark()
            var mount: Mount? = null
            try { id = (packet.substring(3)).toLong(); } catch (ignored: Exception) {}

            when (packet[2]) {
                'C' -> {
                    if(id == -1L || !this.player!!.hasItemGuid((id).toLong()))
                        return
                    if(park!!.hasEtableFull(this.player!!.getId())) {
                        this.player!!.send("Im1105")
                        return
                    }

                    var `object` = World.world.getGameObject((id).toLong())
                    if(`object` == null || `object`.getTemplate() == null || `object`.getTemplate().getType() != Constant.ITEM_TYPE_CERTIF_MONTURE || `object`.getQuantity() != 1) {
                        this.player!!.send("Im1104")
                        return
                    }

                    var mountReference = `object`.getStats().getEffect(Constant.STATS_DD_ID)
                    var mountId = if (mountReference > 0) -mountReference else mountReference
                    if(mountId >= 0) {
                        this.player!!.send("Im1104")
                        return
                    }
                    mount = World.world.getMountById(mountId)
                    if(mount == null || World.world.checkIfDDAlreadySomeWhereElse(mountId)) {
                        this.player!!.send("Im1104")
                        return
                    }

                    var previousOwner = mount.getOwner()
                    mount.setOwner(this.player!!.getId())
                    park!!.etable.add(mount)
                    // El étable es persistée antes de la consommation del certificado : un crash intermédiaire privilégie un duplicado détectable más aunque una pérdida de montura.
                    if(!Database.getDynamics().mountParkData!!.updateSafe(park)) {
                        park!!.etable!!.remove(mount)
                        mount.setOwner(previousOwner)
                        SocketManager.GAME_SEND_MESSAGE(this.player!!,"La transferencia de la montura ha fallado. El certificado ha sido conservado.")
                        return
                    }

                    // El inventario, el propietario de la Mount y la eliminación del certificado su validés en una transacción de la base estático.
                    this.player!!.removeItem((id).toLong())
                    if(!Database.getStatics().mountData!!.transferCertificateToStableSafe(mount, this.player, `object`)) {
                        this.player!!.getItems().put((id).toLong(), `object`)
                        park!!.etable.remove(mount)
                        mount.setOwner(previousOwner)
                        if(!Database.getDynamics().mountParkData!!.updateSafe(park)) {
                            System.err.println("[v1.5.4] Fallo crítico del rollback de establo para la montura " + mountId + ". El certificado se ha conservado.")
                        }
                        SocketManager.GAME_SEND_MESSAGE(this.player!!,"La transferencia de la montura ha fallado. El certificado ha sido conservado.")
                        return
                    }

                    World.world.removeGameObject((id).toLong())
                    `object`.getTxtStat().remove(EffectConstant.EFFECTID_INVALID_MOUNT)
                    SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player!!, `object`.getGuid())
                    SocketManager.GAME_SEND_Ee_PACKET(this.player!!,if (mount.getSize() == 50) '~' else '+', mount.parse())
                }
                'c' -> {
                    mount = World.world.getMountById(id.toInt())
                    if(!park!!.etable.contains(mount) || mount == null)
                        return

                    park!!.etable!!.remove(mount)
                    mount.setOwner(this.player!!.getId())
                    var `object` = Constant.getParchoTemplateByMountColor(mount.getColor())!!.createNewItem(1, false,0)
                    `object`!!.setMountStats(this.player!!, mount, false)
                    World.world.addGameObject(`object`, true)
                    this.player!!.addObjet(`object`)
                    SocketManager.GAME_SEND_Ee_PACKET(this.player!!, '-',(mount.getId()).toString()+ "")
                    Database.getStatics().mountData!!.update(mount)
                    Database.getStatics().playerData!!.update(this.player!!)
                }
                'g' -> {
                    mount = World.world.getMountById(id.toInt())
                    if(!park!!.etable.contains(mount) || mount == null) {
                        SocketManager.GAME_SEND_Im_PACKET(this.player!!, "1104")
                        return
                    }
                    if(this.player!!.getMount() != null) {
                        SocketManager.GAME_SEND_BN(this)
                        return
                    }
                    if(mount.getFecundatedDate() != -1.toLong()) {
                        SocketManager.GAME_SEND_BN(this)
                        return
                    }

                    mount!!.setOwner(this.player!!.getId())
                    park!!.etable!!.remove(mount)
                    this.player!!.setMount(mount)
                    SocketManager.GAME_SEND_Re_PACKET(this.player!!, "+", mount)
                    SocketManager.GAME_SEND_Ee_PACKET(this.player!!, '-',(mount.getId()).toString()+ "")
                    SocketManager.GAME_SEND_Rx_PACKET(this.player!!)
                    Database.getStatics().mountData!!.update(mount)
                    Database.getStatics().playerData!!.update(this.player!!)
                }
                'p' -> {
                    if(this.player!!.getMount() != null && this.player!!.getMount()!!.getId().toLong() == id) {
                        if(park!!.hasEtableFull(this.player!!.getId())) {
                            this.player!!.send("Im1105")
                            return
                        }

                        mount = this!!.player!!.getMount()
                        if(mount!!.objects.size == 0) {
                            if(this.player!!.isOnMount())
                                this.player!!.toogleOnMount()
                            if(!park!!.etable!!.contains(mount))
                                park!!.etable.add(mount)
                            mount.setOwner(this.player!!.getId())
                            this.player!!.setMount(null)
                            Database.getStatics().mountData!!.update(mount)
                            SocketManager.GAME_SEND_Ee_PACKET(this.player!!,if (mount.getSize() == 50) '~' else '+', mount.parse())
                            SocketManager.GAME_SEND_Re_PACKET(this.player!!, "-", null)
                            SocketManager.GAME_SEND_Rx_PACKET(this.player!!)
                        } else {
                            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "1106")
                        }
                        Database.getStatics().mountData!!.update(mount)
                        Database.getStatics().playerData!!.update(this.player!!)
                    }
                }
            }
            Database.getStatics().mountParkData!!.update(park!!)
        }
    }

    @Synchronized
        private fun putInMountPark(packet: String) {
        if(this.player!!.getExchangeAction() != null && this.player!!.getExchangeAction().type == ExchangeAction.IN_MOUNTPARK) {
            var id = -1
            var park = this.player!!.getCurMap().getMountPark()
            var mount: Mount? = null
            try { id = (packet.substring(3)).toInt();	} catch (ignored: Exception) {}

            when (packet[2]) {
                'g' -> {
                    if(park!!.hasEtableFull(this.player!!.getId())) {
                        this.player!!.send("Im1105")
                        return
                    }

                    mount = World.world.getMountById(id)
                    if(!park!!.etable.contains(mount))
                        park!!.etable!!.add(mount)
                    park!!.delRaising(mount.getId())
                    mount.setOwner(this.player!!.getId())
                    this.player!!.getCurMap().getMountPark()!!.delRaising(id)
                    SocketManager.GAME_SEND_Ef_MOUNT_TO_ETABLE(this!!.player!!, '-',(mount.getId()).toString()+ "")
                    SocketManager.GAME_SEND_Ee_PACKET(this.player!!,if (mount.getSize() == 50) '~' else '+', mount.parse())
                    SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.player!!.getCurMap(), (id).toLong())
                    mount.setMapId((-1).toShort())
                    mount.setCellId(-1)
                    Database.getStatics().mountData!!.update(mount)
                    Database.getStatics().playerData!!.update(this.player!!)
                }
                'p' -> {
                    if(this.player!!.getMount() != null) {
                        if(this.player!!.getMount()!!.getObjects().size != 0) {
                            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "1106")
                            return
                        }
                    }

                    if(park!!.hasEnclosFull(this.player!!.getId())) {
                        this.player!!.send("Im1107")
                        return
                    }

                    if(this.player!!.getMount() != null && this.player!!.getMount()!!.getId() == id) {
                        if (this!!.player!!.isOnMount())
                            this.player!!.toogleOnMount()
                        if(this!!.player!!.isOnMount())
                            return
                        this.player!!.setMount(null)
                    }

                    mount = World.world.getMountById(id)
                    mount.setOwner(this.player!!.getId())
                    mount.setMapId(park!!.map.id)
                    mount.setCellId(park!!.placeOfSpawn)
                    park!!.etable!!.remove(mount)
                    park!!.addRaising(id)
                    SocketManager.GAME_SEND_Ef_MOUNT_TO_ETABLE(this.player!!, '+', mount.parse())
                    SocketManager.GAME_SEND_Ee_PACKET(this.player!!, '-',(mount.getId()).toString()+ "")
                    SocketManager.GAME_SEND_GM_MOUNT_TO_MAP(park!!.map, mount)
                    Database.getStatics().mountData!!.update(mount)
                    Database.getStatics().playerData!!.update(this.player!!)
                }
            }
            Database.getStatics().mountParkData!!.update(park!!)
        }
    }

    private fun request(packet: String) {
        if (this.player!!.getExchangeAction() != null && this.player!!.getExchangeAction().type != ExchangeAction.AUCTION_HOUSE_BUYING && this.player!!.getExchangeAction().type != ExchangeAction.AUCTION_HOUSE_SELLING) {
            SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this, 'O')
            return
        }
        if(this.player!!.getFight() != null){
            this.player!!.sendMessage("No puedes hacer intercambios durante los combates")
            return
        }

        if (packet.substring(2, 4).equals("13") && this.player!!.getExchangeAction() == null) { // Craft s?curis? : celui qui n'a pas le job ( this.player ) souhaite invit? player
            try {
                var split = java.util.regex.Pattern.compile("\\|").split(packet)
                var id = (split[1]).toInt()
                var skill = (split[2]).toInt()
                if( ((163 <= skill && skill <= 169) || (113 <= skill && skill <= 120))  &&  skill != 1 ){
                    this.player!!.sendMessage("La forjamagia múltiple no es operativa")
                    return
                }

                var player = World.world.getPlayer(id)
                if (player == null) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this, 'E')
                    return
                }
                if (player!!.getCurMap() != this.player!!.getCurMap() || !player!!.isOnline()) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this, 'E')
                    return
                }
                if (player!!.isAway() || this.player!!.isAway()) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this, 'O')
                    return
                }

                var jobs = player!!.getJobs()
                if (jobs == null)
                    return

                var `object` = player!!.getObjetByPos(Constant.ITEM_POS_ARME)
                if (!DemonisJobs.TOOLLESS && `object` == null) {
                    this.player!!.send("BN")
                    return
                }
                var ok = false
                for (job in jobs) {
                    if (job.skills!!.isEmpty())
                        continue
                    if (!DemonisJobs!!.TOOLLESS && !job.isValidTool(`object`!!.getTemplate().getId()))
                        continue
                    for (cell in this.player!!.getCurMap().getCases()) {
                        if (cell.getObject() != null) {
                            if (cell.getObject()!!.template != null) {
                                var io = cell.getObject()!!.template!!.id
                                var skills = job.skills.get(io)
                                if (skills != null) {
                                    for (arg in skills) {
                                        if (arg == skill && player!!.getMetierBySkill(skill) != null && PathFinding.getDistanceBetween(player!!.getCurMap(), player!!.getCurCell()!!.getId(), cell.getId()) < 4) {
                                            ok = true
                                            break
                                        }
                                    }
                                }
                            }
                        }
                    }

                    if (ok)
                        break
                }

                if (!ok) {
                    this.player!!.send("ERET")
                    return
                }

                var exchangeAction: ExchangeAction<Int> = ExchangeAction(ExchangeAction!!.CRAFTING_SECURE_WITH, id)
                this.player!!.setExchangeAction(exchangeAction)
                var exchangeAction1: ExchangeAction<Int> = ExchangeAction(ExchangeAction.CRAFTING_SECURE_WITH, this.player!!.getId())
                player!!.setExchangeAction(exchangeAction1)
                this.player!!.getIsCraftingType().add(13)
                player!!.getIsCraftingType().add(12)
                this.player!!.getIsCraftingType()!!.add(skill)
                player!!.getIsCraftingType()!!.add(skill)
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_OK(this, this.player!!.getId(), id, 12)
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_OK(player!!.getGameClient(), this.player!!.getId(), id, 12)
            } catch (e: NumberFormatException) {
                e.printStackTrace()
            }
            return
        }
        else if (packet.substring(2, 4).equals("12") && this.player!!.getExchangeAction() == null) { // Craft s?curis? : celui qui ? le job ( this.player ) souhaite invit? player

            try {
                var split = java.util.regex.Pattern.compile("\\|").split(packet)
                var id = (split[1]).toInt()
                var skill = (split[2]).toInt()
                if( ((163 <= skill && skill <= 169) || (113 <= skill && skill <= 120))  &&  skill != 1 ){
                    this.player!!.sendMessage("La forjamagia múltiple no es operativa")
                    return
                }

                var player = World.world.getPlayer(id)
                if (player == null) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this, 'E')
                    return
                }
                if (player!!.getCurMap() != this.player!!.getCurMap() || !player!!.isOnline()) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this, 'E')
                    return
                }
                if (player!!.isAway() || this.player!!.isAway()) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this, 'O')
                    return
                }

                var jobs = this.player!!.getJobs()
                if (jobs == null) return
                var `object` = this.player!!.getObjetByPos(Constant.ITEM_POS_ARME)
                if (!DemonisJobs.TOOLLESS && `object` == null) return
                var ok = false
                for (job in jobs) {
                    if (job.skills.isEmpty() || (!DemonisJobs.TOOLLESS && !job.isValidTool(`object`!!.getTemplate().getId()))) continue
                    for (cell in this.player!!.getCurMap().getCases()) {
                        if (cell.getObject() != null) {
                            if (cell.getObject()!!.template != null) {
                                var io = cell.getObject()!!.template!!.id
                                var skills = job.skills.get(io)
                                if (skills != null) {
                                    for (arg in skills) {
                                        if (arg == skill && this.player!!.getMetierBySkill(skill) != null && PathFinding.getDistanceBetween(this.player!!.getCurMap(), this.player!!.getCurCell()!!.getId(), cell.getId()) < 4) {
                                            ok = true
                                            break
                                        }
                                    }
                                }
                            }
                        }
                    }
                    if (ok) break
                }

                if (!ok) {
                    this.player!!.sendMessage("Estás demasiado lejos del taller.")
                    return
                }

                var exchangeAction: ExchangeAction<Int> = ExchangeAction(ExchangeAction!!.CRAFTING_SECURE_WITH, id)
                this.player!!.setExchangeAction(exchangeAction)
                exchangeAction = ExchangeAction(ExchangeAction.CRAFTING_SECURE_WITH, this.player!!.getId())
                player!!.setExchangeAction(exchangeAction)
                this.player!!.getIsCraftingType().add(12)
                player!!.getIsCraftingType().add(13)
                this.player!!.getIsCraftingType()!!.add(skill)
                player!!.getIsCraftingType()!!.add(skill)
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_OK(this, this.player!!.getId(), id, 12)
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_OK(player!!.getGameClient(), this.player!!.getId(), id, 13)
            } catch (e: NumberFormatException) {
                e.printStackTrace()
            }
            return
        }
        else if (packet!!.substring(2, 4).equals("11") && (this.player!!.getExchangeAction() == null || this.player!!.getExchangeAction().type == ExchangeAction.AUCTION_HOUSE_SELLING)) {//Ouverture HDV compra
            if(this.player!!.getExchangeAction() != null) leaveExchange(this.player!!)
            if (this.player!!.getDeshonor() >= 5) {
                SocketManager.GAME_SEND_Im_PACKET(this.player!!, "183")
                return
            }

            var hdv: Hdv? = null
            // Si se a el servidor en HDV Global
            if(Config.INSTANCE.HDV_GLOBAL) {
                hdv = World.world.getHdv(-1)
            }
            else{
                hdv = World.world.getHdv((this.player!!.getCurMap().getId()).toInt())
            }

            if (hdv != null) {
                var info = "1,10,100;" + hdv.getStrCategory() + ";" + hdv.parseTaxe() + ";" + hdv.lvlMax + ";" + hdv!!.maxAccountItem + ";-1;" + hdv.getSellTime()
                SocketManager.GAME_SEND_ECK_PACKET(this.player!!, 11, info)
                var exchangeAction: ExchangeAction<Int> = ExchangeAction(ExchangeAction.AUCTION_HOUSE_BUYING, -this.player!!.getCurMap().getId()) //R?cup?re el ID del mapa y rend esta valor n?gative
                this.player!!.setExchangeAction(exchangeAction)
            }
            return
        }
        else if (packet.substring(2, 4).equals("15") && this.player!!.getExchangeAction() == null) {
            var mount = this.player!!.getMount()
            if(mount != null) {
                var exchangeAction: ExchangeAction<Int> = ExchangeAction(ExchangeAction.IN_MOUNT, mount.getId())
                this.player!!.setExchangeAction(exchangeAction)
                SocketManager.GAME_SEND_ECK_PACKET(this, 15, java.lang.String.valueOf(mount.getId()))
                SocketManager.GAME_SEND_EL_MOUNT_PACKET(this.player!!, mount)
                SocketManager.GAME_SEND_Ew_PACKET(this.player!!, mount.getActualPods(), mount.getMaxPods())
            }
            return
        }
        else if (packet!!.substring(2, 4).equals("17") && this.player!!.getExchangeAction() == null) {//Ressurection famillier
            var id = ((packet.substring(5))!!.toInt())!!
            if (this.player!!.getCurMap().getNpc(id) != null) {
                var ech = PlayerExchange.NpcRessurectPets(this.player!!, this.player!!.getCurMap().getNpc(id).template)
                var exchangeAction: ExchangeAction<PlayerExchange.NpcRessurectPets> = ExchangeAction(ExchangeAction.TRADING_WITH_NPC_PETS_RESURRECTION, ech)
                this.player!!.setExchangeAction(exchangeAction)
                SocketManager.GAME_SEND_ECK_PACKET(this.player!!, 9, java.lang.String.valueOf(id))
            }
        }
        else if (packet!!.substring(2, 4).equals("19") && this.player!!.getExchangeAction() == null) {// To Selling stuff
            var id = ((packet.substring(5))!!.toInt())!!
            if (this.player!!.getCurMap().getNpc(id) != null) {
                var ech = PlayerExchange.NpcExchangeSellItem(this.player!!, this.player!!.getCurMap().getNpc(id).template)
                var exchangeAction: ExchangeAction<PlayerExchange.NpcExchangeSellItem> = ExchangeAction(ExchangeAction.TRADING_WITH_NPC_SELL_STUFF, ech)
                this.player!!.setExchangeAction(exchangeAction)
                SocketManager.GAME_SEND_ECK_PACKET(this.player!!, 2, java.lang.String.valueOf(id))
            }
        }
        else if (packet!!.substring(2, 4).equals("20") && this.player!!.getExchangeAction() == null) { // To break `objeto`
            var id = ((packet.substring(5))!!.toInt())!!
            if (this.player!!.getCurMap().getNpc(id) != null) {
                var ech = PlayerExchange.NpcBreakItem(this.player!!, this.player!!.getCurMap().getNpc(id).template)
                var exchangeAction: ExchangeAction<PlayerExchange.NpcBreakItem> = ExchangeAction(ExchangeAction.TRADING_WITH_NPC_BREAK, ech)
                this.player!!.setExchangeAction(exchangeAction)
                SocketManager.GAME_SEND_ECK_PACKET(this.player!!, 2, java.lang.String.valueOf(id))
            }
        }
        else if (packet.substring(2, 4).equals("10") && (this.player!!.getExchangeAction() == null || this.player!!.getExchangeAction().type == ExchangeAction.AUCTION_HOUSE_BUYING) ) {//Ouverture HDV venta
            if(this.player!!.getFight() != null){
                SocketManager.GAME_SEND_Im_PACKET(this.player!!, "183")
                return
            }
            if(this.player!!.getExchangeAction() != null) leaveExchange(this.player!!)
            if (this.player!!.getDeshonor() >= 5) {
                SocketManager.GAME_SEND_Im_PACKET(this.player!!, "183")
                return
            }

            var hdv: Hdv? = null
            // Si se a el servidor en HDV Global
            if(Config.INSTANCE.HDV_GLOBAL) {
                hdv = World.world.getHdv(-1)
            }
            else{
                hdv = World.world.getHdv((this.player!!.getCurMap().getId()).toInt())
            }

            //Hdv hdv = World.world.getHdv(this.player.getCurMap().getId())
            if (hdv != null) {
                var infos = "1,10,100;" + hdv.getStrCategory() + ";" + hdv.parseTaxe() + ";" + hdv.lvlMax + ";" + hdv.maxAccountItem + ";-1;" + hdv.getSellTime()
                SocketManager.GAME_SEND_ECK_PACKET(this.player!!, 10, infos)
                var exchangeAction: ExchangeAction<Int>? = null
                if(Config.INSTANCE.HDV_GLOBAL) {
                    exchangeAction = ExchangeAction(ExchangeAction.AUCTION_HOUSE_SELLING, -World.world.changeHdv(-1))
                }
                else{
                    exchangeAction = ExchangeAction(ExchangeAction.AUCTION_HOUSE_SELLING, -World.world.changeHdv((this.player!!.getCurMap().getId()).toInt()))
                }

                this.player!!.setExchangeAction(exchangeAction)
                SocketManager.GAME_SEND_HDVITEM_SELLING(this.player!!, hdv)
            }

            /*else
            {
                var infos = "1,10,100;" + hdv.getStrCategory() + ";" + hdv.parseTaxe() + ";" + hdv.getLvlMax() + ";" + hdv.getMaxAccountItem() + ";-1;" + hdv.getSellTime()
                SocketManager.GAME_SEND_ECK_PACKET(this.player, 10, infos)
                var exchangeAction = ExchangeAction(ExchangeAction.AUCTION_HOUSE_SELLING, - World.world.changeHdv(this.player.getCurMap().getId()))
                this.player.setExchangeAction(exchangeAction)
                SocketManager.GAME_SEND_HDVITEM_SELLING(this.player, hdv)
            }*/
            return
        }
        if (this.player!!.getExchangeAction() != null) {
            SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this, 'O')
            return
        }
        var id = 0
        when (packet[2]) {
            '0' -> {
                id = (packet.substring(4)).toInt()
                var npc = this.player!!.getCurMap().getNpc(id)
                if (npc != null) {
                    if (feature.gladiatrool.GladiaRuntime.openWalletShop(this.player, id)) return
                    var exchangeAction: ExchangeAction<Int> = ExchangeAction(ExchangeAction.TRADING_WITH_NPC, id)
                    this.player!!.setExchangeAction(exchangeAction)
                    SocketManager.GAME_SEND_ECK_PACKET(this, 0, java.lang.String.valueOf(id))
                    var itemIDMoney = npc.template.UsespecificMoney()
                    if(npc.template.UsespecificMoney() != -1){
                        this.player!!.sendMessage("Atención, este PNJ compra con "+ World.world.getObjTemplate(itemIDMoney)!!.getName())
                    }
                    SocketManager.GAME_SEND_ITEM_VENDOR_LIST_PACKET(this, npc)
                }
            }
            '1' -> {
                try {
                    id = packet.substring(4).toInt()
                    var target = World.world.getPlayer(id)
                    if (target == null || target.getCurMap() != this.player!!.getCurMap() || !target.isOnline() || target.getId() == this.player!!.getId()) {
                        SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this, 'E')
                        return
                    }
                    if (target.isAway() || this.player!!.isAway() || target.getExchangeAction() != null || this.player!!.getExchangeAction() != null) {
                        SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this, 'O')
                        return
                    }
                    if (target.getGroupe() != null && this.player!!.getGroupe() == null) {
                        if (target.getGroupe()?.isPlayer() == false) {
                            SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this, 'E')
                            return
                        }
                    }
                    var exchangeAction: ExchangeAction<Int> = ExchangeAction(ExchangeAction!!.TRADING_WITH_PLAYER, id)
                    this.player!!.setExchangeAction(exchangeAction)
                    exchangeAction = ExchangeAction(ExchangeAction.TRADING_WITH_PLAYER, this.player!!.getId())
                    target.setExchangeAction(exchangeAction)
                    this.player!!.getIsCraftingType()!!.add(1)
                    target.getIsCraftingType()!!.add(1)
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_OK(this, this.player!!.getId(), id, 1)
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_OK(target.getGameClient(), this.player!!.getId(), id, 1)
                } catch (e: NumberFormatException) {
                    e.printStackTrace()
                }
            }
            '2' -> {
                id = ((packet.substring(4))!!.toInt())!!
                if (this.player!!.getCurMap().getNpc(id) != null) {
                    var ech = PlayerExchange.NpcExchange(this.player!!, this.player!!.getCurMap().getNpc(id).template)
                    var exchangeAction: ExchangeAction<PlayerExchange.NpcExchange> = ExchangeAction(ExchangeAction.TRADING_WITH_NPC_EXCHANGE, ech)
                    this.player!!.setExchangeAction(exchangeAction)
                    SocketManager.GAME_SEND_ECK_PACKET(this.player!!, 2, java.lang.String.valueOf(id))
                }
            }
            '4' -> {
                id = Integer.valueOf(java.util.regex.Pattern.compile("\\|").split(packet)[1])
                var seller = World.world.getPlayer(id)
                if (seller == null || !seller.isShowSeller() || seller.getCurMap() != this.player!!.getCurMap()) return
                var exchangeAction: ExchangeAction<Int> = ExchangeAction(ExchangeAction.TRADING_WITH_OFFLINE_PLAYER, id)
                this.player!!.setExchangeAction(exchangeAction)
                SocketManager.GAME_SEND_ECK_PACKET(this.player!!, 4, java.lang.String.valueOf(seller.getId()))
                SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(seller, this.player!!)
            }
            '6' -> {
                var exchangeAction = ExchangeAction(ExchangeAction.TRADING_WITH_ME, this.player!!.getId())
                this.player!!.setExchangeAction(exchangeAction)
                SocketManager.GAME_SEND_ECK_PACKET(this.player!!, 6, "")
                SocketManager.GAME_SEND_ITEM_LIST_PACKET_SELLER(this.player!!, this.player!!)
            }
            '8' -> {
                var collector = World.world.getCollector((packet.substring(4)).toInt())
                if (collector == null || collector.inFight > 0 || collector.inExchange || collector.guildId != this.player!!.getGuild()!!.id || collector.map != this.player!!.getCurMap().getId())
                    return
                if (!this.player!!.getGuildMember()!!.canDo(Constant.G_COLLPERCO)) {
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "1101")
                    return
                }
                collector!!.inExchange = true
                var exchangeAction = ExchangeAction(ExchangeAction.TRADING_WITH_COLLECTOR, collector.id)
                this.player!!.setExchangeAction(exchangeAction)
                this.player!!.DialogTimer()
                SocketManager.GAME_SEND_ECK_PACKET(this, 8, java.lang.String.valueOf(collector.id))
                SocketManager.GAME_SEND_ITEM_LIST_PACKET_PERCEPTEUR(this, collector)
            }
            '9' -> {
                id = ((packet.substring(4))!!.toInt())!!
                if (this.player!!.getCurMap().getNpc(id) != null) {
                    var ech = PlayerExchange.NpcExchangePets(this.player!!, this.player!!.getCurMap().getNpc(id).template)
                    this.player!!.setExchangeAction(ExchangeAction(ExchangeAction.TRADING_WITH_NPC_PETS, ech))
                    SocketManager.GAME_SEND_ECK_PACKET(this.player!!, 9, java.lang.String.valueOf(id))
                }
            }
        }
    }

    private fun sell(packet: String) {
        try {
            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
            var id = (infos[0]).toLong()
            var quantity = (infos[1]).toInt()
            if (!this.player!!.hasItemGuid(id)) {
                SocketManager.GAME_SEND_SELL_ERROR_PACKET(this)
                return
            }

            this.player!!.sellItem(id, quantity)
        } catch (e: Exception) {
            e.printStackTrace()
            SocketManager.GAME_SEND_SELL_ERROR_PACKET(this)
        }
    }

    private fun bookOfArtisant(packet: String) {
        when (packet[2]) {
            'F' -> {
                var Metier = (packet.substring(3)).toInt()
                var cant = 0
                for (artissant in World.world.getOnlinePlayers()) {
                    if (artissant.getMetiers().isEmpty())
                        continue
                    var send = ""
                    var id = artissant.getId()
                    var name = artissant.getName()
                    var color =(artissant.getColor1()).toString()+ "," + artissant.getColor2() + "," + artissant.getColor3()
                    var accesoire = artissant.getGMStuffString()
                    var sex = ((artissant.getSexe()).toInt()).toInt()
                    var map = artissant.getCurMap().getId()
                    var inJob = if ((map.toInt() == 8731 || map.toInt() == 8732)) 1 else 0
                    var classe = artissant.getClasse()
                    for (SM in artissant.getMetiers().values) {
                        if (SM.template.id != Metier)
                            continue
                        cant++
                        send = "+" + SM.template.id + ";" + id + ";" + name + ";" + SM.get_lvl() + ";" + map + ";" + inJob + ";" + classe + ";" + sex + ";" + color + ";" + accesoire + ";" + SM.getOptBinValue() + "," + SM.slotsPublic
                        SocketManager.SEND_EJ_LIVRE((this.player)!!, send)
                    }
                }
                if (cant == 0)
                    SocketManager.GAME_SEND_MESSAGE((this.player)!!, "En estos momentos no hay ningún artesano disponible del oficio que buscas.")
            }
        }
    }

    private fun setPublicMode(packet: String) {
        when (packet[2]) {
            '+' -> {
                this.player!!.setMetierPublic(true)
                var metier = ""
                var first = false
                for (SM in this.player!!.getMetiers().values) {
                    SocketManager.SEND_Ej_LIVRE(this.player!!, "+" + SM.template.id)
                    if (first)
                        metier += ";"
                    metier += JobConstant.actionMetier(SM.template.id)
                    first = true
                }
                SocketManager.SEND_EW_METIER_PUBLIC(this.player!!, "+")
                SocketManager.SEND_EW_METIER_PUBLIC(this.player!!, "+" + this.player!!.getId() + "|" + metier)
                }
            '-' -> {
                this.player!!.setMetierPublic(false)
                for (metiers in this.player!!.getMetiers().values) {
                    SocketManager.SEND_Ej_LIVRE(this.player!!, "-" + metiers.template.id)
                }
                SocketManager.SEND_EW_METIER_PUBLIC(this.player!!, "-")
                SocketManager.SEND_EW_METIER_PUBLIC(this.player!!, "-" + this.player!!.getId())
            }
        }
    }

    /** Fin Exchange Paquete **/
    /**
     * Emote Paquete *
     */
    private fun parseEnvironementPacket(packet: String) {
        when (packet[1]) {
            'D' -> {
                setDirection(packet)
            }
            'U' -> {
                useEmote(packet)
            }
        }
    }

    private fun setDirection(packet: String) {
        try {
            if (this.player!!.getFight() != null || this.player!!.isDead().toInt() == 1)
                return
            var dir = (packet.substring(2)).toInt()
            if (dir > 7 || dir < 0)
                return
            this.player!!.set_orientation(dir)
            SocketManager.GAME_SEND_eD_PACKET_TO_MAP(this.player!!.getCurMap(), (this.player!!.getId()).toLong(), dir)
        } catch (e: NumberFormatException) {
            e.printStackTrace()
        }
    }

    private fun useEmote(packet: String) {
        var emote = (packet.substring(2)).toInt()
        if (emote == -1)
            return
        if (this.player == null)
            return
        if (this.player!!.getFight() != null)
            return //No de ?mote en combate
        if (!this.player!!.getEmotes().contains(emote))
            return
        if (emote != 1 || emote != 19 && this.player!!.isSitted())
            this.player!!.setSitted(false)
        when ((emote).toInt()) {
            20, 19, 1 -> {
                this.player!!.setSitted(!this.player!!.isSitted())
            }
        }

        if (this.player!!.emoteActive() == 1 || this.player!!.emoteActive() == 19 || this.player!!.emoteActive() == 21)
            this.player!!.setEmoteActive(0)
        else
            this.player!!.setEmoteActive(emote)
        var MP = this.player!!.getCurMap().getMountPark()
        SocketManager.GAME_SEND_eUK_PACKET_TO_MAP(this.player!!.getCurMap(), (this.player!!.getId()).toLong(), this.player!!.emoteActive())
        if((emote == 2 || emote == 4 || emote == 3 || emote == 6 || emote == 8 || emote == 10) && MP != null)
        {
            var mounts: ArrayList<Mount> = ArrayList()
            for (id in MP.getListOfRaising()) {
                var mount = World.world.getMountById(id)
                if(mount != null)
                    if(mount.getOwner() == this.player!!.getId())
                        mounts.add(mount)
            }
            var player = this.player
            if(mounts.isEmpty()) return
            var mount = mounts.get(Formulas.getRandomValue(0, mounts.size - 1))
            if(mounts.size > 0) {
                var cells = 0
                when ((emote).toInt()) {
                    2, 4 -> {
                        cells = 1
                    }
                    3, 8 -> {
                        cells = Formulas.getRandomValue(2, 3)
                    }
                    6, 10 -> {
                        cells = Formulas.getRandomValue(4, 7)
                    }
                }

                mount.moveMounts((player)!!, cells, !(emote == 2 || emote == 3 || emote == 10))
            }
        }
    }

    /** Fin Emote Paquete **/
    /**
     * Friend Paquete *
     */
    private fun parseFrienDDacket(packet: String) {
        when (packet[1]) {
            'A' -> {
                addFriend(packet)
            }
            'D' -> {
                removeFriend(packet)
            }
            'L' -> {
                SocketManager.GAME_SEND_FRIENDLIST_PACKET((this.player)!!)
            }
            'O' -> {
                when (packet[2]) {
                    '-' -> {
                        this.player!!.SetSeeFriendOnline(false)
                        SocketManager.GAME_SEND_BN(this.player!!)
                    }
                    '+' -> {
                        this.player!!.SetSeeFriendOnline(true)
                        SocketManager.GAME_SEND_BN(this.player!!)
                        }
                }
            }
            'J' -> {
                joinWife(packet)
            }
        }
    }

    private fun addFriend(packet: String) {
        var packet = packet
        if (this.player == null)
            return
        var guid = -1
        when (packet[2]) {
            '%' -> {
                packet = packet.substring(3)
                var P = World.world.getPlayerByName(packet)
                if (P == null || !P.isOnline())//Si P es nulo, o si P es nonNul y P desconectado
                {
                    SocketManager.GAME_SEND_FA_PACKET(this.player!!, "Ef")
                    return
                }
                guid = P.getAccID()
                }
            '*' -> {
                packet = packet.substring(3)
                var C = World.world.getAccountByPseudo(packet)
                if (C == null || !C.isOnline()) {
                    SocketManager.GAME_SEND_FA_PACKET(this.player!!, "Ef")
                    return
                }
                guid = C.id
                }
            else -> {
                packet = packet.substring(2)
                var Pr = World.world.getPlayerByName(packet)
                if (Pr == null || !Pr.isOnline())//Si P es nulo, o si P es nonNul y P desconectado
                {
                    SocketManager.GAME_SEND_FA_PACKET(this.player!!, "Ef")
                    return
                }
                guid = Pr.getAccount().id
            }
        }
        if (guid == -1 || guid == this.account!!.id) {
            SocketManager.GAME_SEND_FA_PACKET(this.player!!, "Ef")
            return
        }
        account!!.addFriend(guid)
    }

    private fun removeFriend(packet: String) {
        var packet = packet
        if (this.player == null)
            return
        var guid = -1
        when (packet[2]) {
            '%' -> {
                packet = packet.substring(3)
                var P = World.world.getPlayerByName(packet)
                if (P == null)//Si P es nulo, o si P es nonNul y P desconectado
                {
                    SocketManager.GAME_SEND_FD_PACKET(this.player!!, "Ef")
                    return
                }
                guid = P.getAccID()
                }
            '*' -> {
                packet = packet.substring(3)
                var C = World.world.getAccountByPseudo(packet)
                if (C == null) {
                    SocketManager.GAME_SEND_FD_PACKET(this.player!!, "Ef")
                    return
                }
                guid = C.id
                }
            else -> {
                packet = packet.substring(2)
                var Pr = World.world.getPlayerByName(packet)
                if (Pr == null || !Pr.isOnline())//Si P es nulo, o si P es nonNul y P desconectado
                {
                    SocketManager.GAME_SEND_FD_PACKET(this.player!!, "Ef")
                    return
                }
                guid = Pr.getAccount().id
            }
        }
        if (guid == -1 || !account!!.isFriendWith(guid)) {
            SocketManager.GAME_SEND_FD_PACKET(this.player!!, "Ef")
            return
        }
        account!!.removeFriend(guid)
    }

    private fun joinWife(packet: String) {
        var Wife = World.world.getPlayer(this.player!!.getWife())
        if (Wife == null)
            return
        if (!Wife.isOnline()) {
            if (Wife.getSexe() == 0)
                SocketManager.GAME_SEND_Im_PACKET(this.player!!, "140")
            else
                SocketManager.GAME_SEND_Im_PACKET(this.player!!, "139")
            SocketManager.GAME_SEND_FRIENDLIST_PACKET(this.player!!)
            return
        }
        when (packet[2]) {
            'S' -> {
                // TP Mariage : mettre une condition!! de donjon ...
                if (Wife.getCurMap().mapNoTeleport() || Wife.getCurMap().haveMobFix()) {
                    SocketManager.GAME_SEND_MESSAGE(this.player!!, "Una barrera mágica te impide reunirte con tu cónyuge.")
                    return
                }
                if (this.player!!.getFight() != null)
                    return
                else
                    this.player!!.meetWife(Wife)
            }
            'C' -> {
                if (packet[3] == '+')//Si lanzamiento de la traque
                {
                    if (this.player!!.follow != null)
                        this!!.player!!.follow!!.follower.remove(this.player!!.getId())
                    SocketManager!!.GAME_SEND_FLAG_PACKET(this.player!!, Wife)
                    this.player!!.follow = Wife
                    Wife.follower.put(this.player!!.getId(), this.player!!)
                } else
                //On arrete de suivre!!
                {
                    SocketManager!!.GAME_SEND_DELETE_FLAG_PACKET(this.player!!)
                    this.player!!.follow = null
                    Wife.follower.remove(this.player!!.getId())
                }
            }
        }
    }

    /** Fin Friend Paquete **/
    /**
     * Pelea Paquete *
     */
    private fun parseFightPacket(packet: String) {
        try {
            when (packet[1]) {
                'D' -> {
                    var key = -1
                    try {
                        key = (packet.substring(2).replace((0x0).toString()+ "", "")).toInt()
                    } catch (e: Exception) {
                        e.printStackTrace()
                    }
                    if (key == -1)
                        return
                    SocketManager.GAME_SEND_FIGHT_DETAILS(this, this.player!!.getCurMap().getFight(key))
                }
                'H' -> {
                    if (this!!.player!!.getFight() == null)
                        return
                    this.player!!.getFight().toggleHelp(this.player!!.getId())
                }
                'L' -> {
                    SocketManager.GAME_SEND_FIGHT_LIST_PACKET(this, this.player!!.getCurMap())
                }
                'N' -> {
                    if (this!!.player!!.getFight() == null)
                        return
                    this.player!!.getFight().toggleLockTeam(this.player!!.getId())
                }
                'P' -> {
                    if (this!!.player!!.getFight() == null || this!!.player!!.getParty() == null)
                        return
                    this.player!!.getFight().toggleOnlyGroup(this.player!!.getId())
                }
                'S' -> {
                    if (this.player!!.getFight() != null)
                        this.player!!.getFight().toggleLockSpec(this.player!!)
                }
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    /** Fin Pelea Paquete **/
    /**
     * Game Paquete *
     */
    private fun parseGamePacket(packet: String) {
        var sub = packet[1]
        if (sub == 'І') sub = 'I'
        when (sub) {
            'A' -> {
                if (this.player != null)
                    sendActions(packet)
            }
            'C' -> {
                if (this.player != null)
                    this.player!!.sendGameCreate()
            }
            'd' -> {
                showMonsterTarget(packet)
            }
            'D' -> {
                SocketManager.GAME_SEND_MAPDATA_COMPLETE((this.player)!!)
            }
            'f' -> {
                setFlag(packet)
            }
            'F' -> {
                this.player!!.setGhost()
            }
            'G' -> {
                when (packet[2])
                {
                    'K' -> {

                    }
                }
            }
            'I' -> run {
                // Una acción de fin de combate puede disparar un GI interno que aplica
                // una téléportation. Este GI interno no debe consommer el throttle :
                // el cliente enverra luego su verdadero GI después recepción del GDM de la
                // nueva mapa, a fin de obtenir los entités y informaciones complementarios.
                if (this.player != null && this.player!!.needEndFight() != -1) {
                    getExtraInformations()
                    AutopilotManager.onClientMapReady(this.player)
                feature.frigost.quests.FrigostQuestRuntime.onMap(this.player!!)
                    return@run
                }

                var now = System.currentTimeMillis()
                var currentMapId = if (this.player != null && this.player!!.getCurMap() != null) this.player!!.getCurMap().getId().toInt() else Int.MIN_VALUE
                if (currentMapId == lastEntityRequestMapId && now - lastEntityRequestTime < ENTITY_REQUEST_THROTTLE_MS) {
                    AutopilotManager.onClientMapReady(this.player)
                feature.frigost.quests.FrigostQuestRuntime.onMap(this.player!!)
                    return@run
                }
                lastEntityRequestTime = now
                lastEntityRequestMapId = currentMapId
                getExtraInformations()
                AutopilotManager.onClientMapReady(this.player)
                feature.frigost.quests.FrigostQuestRuntime.onMap(this.player!!)
            }
            'K' -> {
                actionAck(packet)
            }
            'P' -> {
                this.player!!.toggleWings(packet[2])
            }
            'p' -> {
                setPlayerPosition(packet)
            }
            'Q' -> {
                leaveFight(packet)
            }
            'R' -> {
                readyFight(packet)
            }
            'm' -> {
                echangePlayerPosition(packet)
            }
            't' -> {
                if (this.player!!.getFight() != null) {
                    var compagnon = getControlledInvocationForCurrentTurn()
                    if (compagnon != null) {
                        this.player!!.getFight().playerPass(compagnon.getPlayer()!!)
                    } else {
                        this.player!!.getFight().playerPass(this.player!!)
                    }
                }
            }
        }
    }

    private fun echangePlayerPosition(packet: String) {
        var packet = packet
        if (this.player!!.getFight() == null)
            return
        try {

            packet = packet.substring(2)
            //String[] parts = java.util.regex.Pattern.compile(";").split(packet)
            //int cellcible = (parts[0]).toInt()
            var placement = java.util.regex.Pattern.compile(";").split(packet,  -1)
            if (placement.size == 1) {
                this.player!!.getFight().exchangePlace2(this.player!!, (placement[0]).toInt())
            } else if (placement.size == 2) {
                this.player!!.getFight().moveControlledPreparation(this.player!!,
                        (placement[0]).toInt(), (placement[1]).toInt())
            }
        } catch (e: NumberFormatException) {
            e.printStackTrace()
        }
    }

    @Synchronized
        private fun sendActions(packet: String) {
        var actionID: Int = 0
        try {
            actionID = (packet.substring(2, 5)).toInt()
        } catch (e: NumberFormatException) {
            e.printStackTrace()
            return
        }

        // Una pide de déplacement provenant del jugador es prioritaire sobria el Autopilot.
        // El anulación intervient antes de los verrous genéricos a fin que un clic manual
        // interrompe siempre la ruta, aunque el déplacement es luego rechazado para
        // una otro razón por el motor de juego.
        if (actionID == 1 && AutopilotManager.isActive(this.player)) {
            AutopilotManager.cancel(this.player, false)
        }

        if (actionID == 1) cancelHarvest()
        if (this.player!!.getDoAction()) {
            SocketManager.GAME_SEND_GA_PACKET(this, "", "0", "", "")
            return
        }

        var nextGameActionID = getNextGameActionId()
        var GA = GameAction(nextGameActionID, actionID, packet)
        when (actionID) {
            1 -> {
                var oldCase = this.player!!.getCurCell()
                this.gameParseDeplacementPacket(GA)
                /*final Party party = this.player.getParty()
                if(party != null && this.player.getFight() == null && party.getMaster() != null && party.getMaster().getName().equals(this.player.getName())) {
                    TimerWaiter.addNext({ party.getPlayers().stream() }
                            .filter({ follower1 -> party.isWithTheMaster(follower1, false) })
                            .forEach { follower -> 
                                if(follower.getCurCell().getId() != oldCase.getId())
                                    follower.teleport(follower.getCurMap().getId(), oldCase.getId())
                                follower.getGameClient().sendActions(packet) }, 10, TimeUnit.MILLISECONDS)
                }*/

            }
            34 -> {
                gameCheckSign(packet)
            }
            300 -> {
                gameTryCastSpell(packet)
            }
            303 -> {
                gameTryCac(packet)
            }
            500 -> {
                gameAction(GA)
                this.player!!.setGameAction(GA)
            }
            507 -> {
                houseAction(packet)
            }
            512 -> {
                if (this!!.player!!.get_align().toInt() == Constant.ALIGNEMENT_NEUTRE)
                    return
                this.player!!.openPrismeMenu()
            }
            618 -> {
                this.player!!.setisOK((packet.substring(5, 6)).toInt())
                SocketManager!!.GAME_SEND_cMK_PACKET_TO_MAP(this.player!!.getCurMap(), "", this.player!!.getId(), this.player!!.getName(), "Oui")
                var boy = this.player!!.getCurMap().getCase(282)!!.getPlayers()[0]
                var girl = this.player!!.getCurMap().getCase(297)!!.getPlayers()[0]

                if (girl.getisOK() > 0 && boy.getisOK() > 0)
                    World.world.wedding(girl, boy, 1)
                else
                    World.world.priestRequest(boy, girl,if (this.player == boy) girl else boy)
            }
            619 -> {
                this.player!!.setisOK(0)
                SocketManager!!.GAME_SEND_cMK_PACKET_TO_MAP(this.player!!.getCurMap(), "", this.player!!.getId(), this.player!!.getName(), "Non")
                var boy = this.player!!.getCurMap().getCase(282)!!.getPlayers()[0]
                var girl = this.player!!.getCurMap().getCase(297)!!.getPlayers()[0]
                World.world.wedding(girl, boy, 0)
            }
            900 -> {
                if (Main.INSTANCE.fightAsBlocked)
                    return
                gameAskDuel(packet)
            }
            901 -> {
                if (Main.INSTANCE.fightAsBlocked)
                    return
                gameAcceptDuel(packet)
            }
            902 -> {
                if (Main.INSTANCE.fightAsBlocked)
                    return
                gameCancelDuel(packet)
            }
            903 -> {
                gameJoinFight(packet)
            }
            906 -> {
                if (Main.INSTANCE.fightAsBlocked)
                    return
                gameAggro(packet)
            }
            909 -> {
                if (Main.INSTANCE.fightAsBlocked)
                    return
                var calcul = System.currentTimeMillis() - Config.INSTANCE.startTime
                /*if(calcul < 600000) {
                    this.player.sendMessage("Debes esperar aún " + ((600000 - calcul) / 60000) + " minute(s).")
                    return
                }*/
                gameCollector(packet)
            }
            912 -> {
                if (Main.INSTANCE.fightAsBlocked)
                    return
                var calcul = System.currentTimeMillis() - Config.INSTANCE.startTime
                if(calcul < 600000) {
                    this.player!!.sendMessage("Debes esperar aún " + ((600000 - calcul) / 60000) + " minute(s).")
                    return
                }
                gamePrism(packet)
            }
        }
    }

    /**
     * Enruta los clics hacia la invocación o el personaje OneWindows autorizado,
     * uniquement durante su limpia turno. Una
     * referencia CurrentCompagnon caducada nunca debe desplazar el propietario
     * ni vaciar su barra de hechizos al turno siguiente.
     */
    private fun getControlledInvocationForCurrentTurn(): Fighter? {
        if (this.player == null || this.player!!.getFight() == null) return null
        var fight = this.player!!.getFight()
        var companion = this.player!!.getCurrentCompagnon()
        var current = fight.getFighterByOrdreJeu()
        if (companion == null || companion != current || companion.getPlayer() == null || companion.hasLeft() || companion.isDead() || !companion.canPlay()) {
            return null
        }
        // El control de invocaciones queda independiente del modo OneWindows.
        if (companion.isInvocation()) return if (companion.isControllable()) companion else null
        var follower = companion.getPlayer()
        var master = fight.getFighterByPerso(this.player!!)
        if (!this.player!!.oneWindows || follower == this.player || follower!!.getSlaveLeader() != this.player || !this.player!!.PlayerList1.contains(follower) || follower!!.getFight() != fight || master == null || master.hasLeft() || master.getTeam() != companion.getTeam() || fight.getFighterByPerso(follower)!! != companion) return null
        return companion
    }

    private fun getNextGameActionId(): Int {
        // Never reuse a completed/cancelled ID: delayed GKK/GKE must not affect a new harvest.
        while (actions.containsKey(nextActionSequence)) {
            nextActionSequence++
        }
        return nextActionSequence++
    }

    @Synchronized
        fun startAutopilotMovement(path: String): Int {
        if (this.player == null || this.player!!.getFight() != null || this.player!!.getCurMap() == null || this.player!!.getCurCell() == null || path == null || path.isEmpty() || this.walk) {
            return -1
        }

        var gameActionId = getNextGameActionId()
        var action = GameAction(gameActionId, 1, "GA001" + path)
        action.args = path
        this.depla = System.currentTimeMillis()
        var visualPath = "a" + World.world.getCryptManager().cellID_To_Code(this.player!!.getCurCell()!!.getId()) + path
        SocketManager.GAME_SEND_GA_PACKET_TO_MAP(
                this.player!!.getCurMap(),
                java.lang.String.valueOf(gameActionId),
                1,
                java.lang.String.valueOf(this.player!!.getId()),
                visualPath
        )
        this.addAction(action)
        this.player!!.setSitted(false)
        this.player!!.setAway(true)
        return gameActionId
    }

    private fun gameParseDeplacementPacket(GA: GameAction) {
        var path = GA.packet!!.substring(5)
        if (AutopilotManager.isActive(this.player)) {
            AutopilotManager.cancel(this.player, false)
        }

        if (this.player!!.getFight() == null) {
            if (this.player!!.getBlockMovement()) {
                SocketManager.GAME_SEND_GA_PACKET(this, "", "0", "", "")
                removeAction(GA)
                return
            }
            if (this.player!!.isDead().toInt() == 1) {
                SocketManager.GAME_SEND_BN(this.player!!)
                removeAction(GA)
                return
            }
            if (this.player!!.getDoAction()) {
                SocketManager.GAME_SEND_GA_PACKET(this, "", "0", "", "")
                removeAction(GA)
                return
            }
            if (this.player!!.getMount() != null && (!this.player!!.isGhost())){
                if (!this.player!!.getMorphMode() && (this.player!!.getPodUsed() > this.player!!.getMaxPod() || this.player!!.getMount()!!.getActualPods() > this.player!!.getMount()!!.getMaxPods())) {
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "112")
                    SocketManager.GAME_SEND_GA_PACKET(this, "", "0", "", "")
                    removeAction(GA)
                    return
                }
            }
            if (this.player!!.getPodUsed() > this.player!!.getMaxPod() && !this.player!!.isGhost() && !this.player!!.getMorphMode()) {
                SocketManager.GAME_SEND_Im_PACKET(this.player!!, "112")
                SocketManager.GAME_SEND_GA_PACKET(this, "", "0", "", "")
                removeAction(GA)
                return
            }
            //(Si)!!.toInt() d?placement inutile
            var targetCell = this.player!!.getCurMap().getCase(World.world.getCryptManager().cellCode_To_ID(path.substring(path.length - 2)))
            if (this.player!!.getCurMap().getId().toInt() == 6824 && this.player!!.start != null && targetCell!!.getId() == 325 && !this.player!!.start!!.leave) {
                this.player!!.start!!.leave = true
                SocketManager.GAME_SEND_GA_PACKET(this, "", "0", "", "")
                removeAction(GA)
                return
            }

            if(targetCell == null){
                SocketManager.GAME_SEND_GA_PACKET(this, "", "0", "", "")
                removeAction(GA)
                return
            }

            if (!targetCell.isWalkable(false)) {
                SocketManager.GAME_SEND_GA_PACKET(this, "", "0", "", "")
                removeAction(GA)
                return
            }

            var pathRef: AtomicReference<String> = AtomicReference(path)
            var result = 0
            if (this.player!!.getCurrentCompagnon() != null) {
                result = PathFinding.isValidPath(this.player!!.getCurMap(), this!!.player!!.getCurrentCompagnon()!!.getCell()!!.getId(), pathRef, null, this.player!!.getCurrentCompagnon()!!.getPlayer(), targetCell.getId())
            } else {
                result = PathFinding.isValidPath(this.player!!.getCurMap(), this.player!!.getCurCell()!!.getId(), pathRef, null, this.player, targetCell.getId())
            }
            if (result <= -9999) {
                result += 10000
                GA.tp = true
            }
            if (result == 0) {
                if (this.tryStartPendingManualMonsterFight()) {
                    SocketManager.GAME_SEND_GA_PACKET(this, "", "0", "", "")
                    removeAction(GA)
                    return
                }
                if (targetCell.getObject() != null) {
                    logger!!.debug("Objeto Interactivo {} en la celda {} al final del movimiento",
                            (targetCell.getObject()!!.id), targetCell.getId())
                    InteractiveObject.getActionIO(this.player!!, targetCell, targetCell.getObject()!!.id)
                    InteractiveObject.getSignIO(this.player!!, targetCell.getId(), targetCell.getObject()!!.id)
                    SocketManager.GAME_SEND_GA_PACKET(this, "", "0", "", "")
                    removeAction(GA)
                    return
                }
                SocketManager.GAME_SEND_GA_PACKET(this, "", "0", "", "")
                removeAction(GA)
                return
            }
            if (result != -1000 && result < 0)
                result = -result
            //Se tiene en cuenta el nuevo ruta
            path = pathRef.get()
            //Si el ruta es inválido
            if (result == -1000)
                path = World.world.getCryptManager().getHashedValueByInt(this.player!!.get_orientation()) + World.world.getCryptManager().cellID_To_Code(this.player!!.getCurCell()!!.getId())
            //On (sauvegarde).toInt() le path dans la variable
            GA!!.args = path
            this.depla = System.currentTimeMillis()
            if (this.player!!.walkFast) {
                this.player!!.getCurCell()!!.removePlayer(this.player!!)
                SocketManager!!.GAME_SEND_BN(this)
                //Se toma la casilla cibl?e
                var nextCell = this.player!!.getCurMap().getCase(World.world.getCryptManager().cellCode_To_ID(path.substring(path.length - 2)))
                targetCell = this.player!!.getCurMap().getCase(World.world.getCryptManager().cellCode_To_ID(GA.packet!!.substring(GA.packet!!.length - 2)))
                //On d?finie la case et on ajthise le this.playernnage sur la case
                this.player!!.setCurCell(nextCell)
                this.player!!.set_orientation(World.world.getCryptManager().getIntByHashedValue(path[path.length - 3]))
                this.player!!.getCurCell()!!.addPlayer(this.player!!)
                if (!this!!.player!!.isGhost())
                    this.player!!.setAway(false)
                this.player!!.getCurMap().onPlayerArriveOnCell(this.player!!, this.player!!.getCurCell()!!.getId())
                var manualFightStarted = this.player!!.getFight() == null && this.tryStartPendingManualMonsterFight()
                if (!manualFightStarted)
                    this!!.clearPendingManualMonsterFightTarget()
                if (!manualFightStarted && this.player!!.getFight() == null && targetCell!!.getObject() != null) {
                    logger!!.debug("Objeto Interactivo {} en la celda {} tras la acción",
                            (targetCell!!.getObject()!!.id),(this.player!!.getCurMap().getId()).toString()+";"+targetCell!!.id)
                    InteractiveObject.getActionIO(this.player!!, targetCell!!, targetCell!!.getObject()!!.id)
                    InteractiveObject.getSignIO(this.player!!, targetCell!!.getId(), targetCell!!.getObject()!!.id)
                }
                SocketManager!!.GAME_SEND_GA_PACKET(this, "", "0", "", "")
                removeAction(GA)
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.player!!.getCurMap(), (this.player!!.getId()).toLong())
                SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(this.player!!.getCurMap(), this.player!!)
                return
            } else {
                if(this.player!!.getCurrentCompagnon() != null) {
                    SocketManager.GAME_SEND_GA_PACKET_TO_MAP(this.player!!.getCurMap(), "" + GA.id, 1,(this.player!!.getCurrentCompagnon()!!.getPlayer()!!.getId()).toString()+ "", "a" + World.world.getCryptManager().cellID_To_Code(this.player!!.getCurrentCompagnon()!!.getCell()!!.getId()) + path)
                }
                else {
                    SocketManager.GAME_SEND_GA_PACKET_TO_MAP(this.player!!.getCurMap(), "" + GA.id, 1,(this.player!!.getId()).toString()+ "", "a" + World.world.getCryptManager().cellID_To_Code(this.player!!.getCurCell()!!.getId()) + path)
                }
            }

            this!!.addAction(GA)
            this.player!!.setSitted(false)
            this.player!!.setAway(true)
        } else {

            var controlled = getControlledInvocationForCurrentTurn()
            if(controlled != null) {
                if (controlled!!.getPlayer() != null) {
                    GA.args = path
                    this.player!!.getFight().cast(controlled, { this.player!!.getFight().onFighterDeplace(controlled, GA) })
                }
            }
            else{
                var fighter = this.player!!.getFight().getFighterByPerso(this.player!!)
                if (fighter != null) {
                    GA.args = path
                    this.player!!.getFight().cast(this.player!!.getFight().getFighterByPerso(this.player!!)!!, { this.player!!.getFight().onFighterDeplace(fighter, GA) })
                }
            }
        }
    }

    private fun gameCheckSign(packet: String) {
        var quest = Quest.getQuestById((packet.substring(5)).toInt())
        if (quest == null) return
        var questPlayer = this.player!!.getQuestPersoByQuest(quest)
        if (questPlayer == null)
            quest.applyQuest(this.player!!) // Si no ha la qu?te
        else
            SocketManager.GAME_SEND_MESSAGE(this.player!!, "Ya has aprendido la misión.")
    }

    private fun gameTryCastSpell(packet: String) {
        try {
            var split = java.util.regex.Pattern.compile(";").split(packet)
            if(packet.contains("undefined") || split == null || split.size != 2)
                return

            var id = (split[0]!!.substring(5)).toInt()
            var cellId = (split[1]).toInt()
            var fight = this.player!!.getFight()
            var controlled = getControlledInvocationForCurrentTurn()
            if(controlled == null) {
                if (fight != null) {
                    var SS = this!!.player!!.getSortStatBySortIfHas(id)
                    if (SS != null){
                        this.player!!.getFight().cast(this.player!!.getFight().getFighterByPerso(this.player!!)!!, { this.player!!.getFight().tryCastSpell(this.player!!.getFight().getFighterByPerso(this.player!!)!!, SS, cellId) })
                    }
                    else{
                        this.player!!.getFight().cast(this.player!!.getFight().getFighterByPerso(this.player!!)!!, { this.player!!.getFight().tryCastSpell(this.player!!.getFight().getFighterByPerso(this.player!!)!!, SS!!, cellId) })
                        SocketManager.GAME_SEND_GA_PACKET(this.player!!.getGameClient(), "", "0", "", "")
                        this.player!!.sendMessage("No tienes el hechizo necesario")
                    }
                }
            }
            else {
                var player = controlled.getPlayer()
                if (fight != null) {
                    var SS = player!!.getSortStatBySortIfHas(id)
                    if (SS != null) {
                        if (!player!!.getFight().getCurAction().isEmpty()) {
                            getDate()
                            player!!.getFight()!!.setCurAction("")
                        }
                        this.player!!.getFight().cast(controlled, { this.player!!.getFight().tryCastSpell(controlled, SS, cellId) })
                    }
                    else{
                        SocketManager.GAME_SEND_GA_PACKET(this.player!!.getGameClient(), "", "0", "", "")
                        this.player!!.sendMessage("No tienes el hechizo necesario (invo)")
                    }
                }
            }
        } catch (e: Exception) {
            e.printStackTrace()
            if (Logging.USE_LOG)
                Logging.getInstance().write("Error", "onTrySpell error" + e.message + "|" + packet)
        }
    }

    private fun gameTryCac(packet: String) {
        try {
            if(packet!!.contains("undefined")) return
            var cell = (packet.substring(5)).toInt()
            var fight = this.player!!.getFight()
            if (fight == null || !fight.getCurAction().isEmpty()) return
            var controlled = getControlledInvocationForCurrentTurn()
            var caster = if (controlled != null) controlled else fight.getFighterByPerso(this.player!!)
            // Sin compañero autorizado, nunca e emprunter el personaje cuyo es el turno.
            if (caster == null || caster != fight.getFighterByOrdreJeu() || !caster.canPlay() || caster.isDead() || caster.hasLeft()) return
            fight.cast(caster, { fight.tryCaC(caster.getPlayer()!!, cell) })
        } catch (e: Exception) {
            e.printStackTrace()
            if (Logging.USE_LOG)
                Logging.getInstance().write("Error", "onTryCac error" + e.message + "|" + packet)
        }
    }

    @Synchronized
        private fun gameAction(GA: GameAction) {
        var packet = GA.packet!!.substring(5)
        var cellID = -1
        var actionID = -1
        try {
            cellID = java.util.regex.Pattern.compile(";").split(packet)[0].toInt()
            actionID = java.util.regex.Pattern.compile(";").split(packet)[1].toInt()
        } catch (e: Exception) {
            e.printStackTrace()
        }

        if (walk) {
            actions.put(-1, GA)
            return
        }

        //Si paquete inválido, o celda introuvable
        if (cellID == -1 || actionID == -1 || this.player == null || this.player!!.getCurMap() == null || this.player!!.getCurMap().getCase(cellID) == null)
            return

        GA.args =(cellID).toString()+ ";" + actionID
        this.player!!.getGameClient().addAction(GA)
        if (this.player!!.isDead().toInt() == 0)
            this.player!!.startActionOnCell(GA)
    }

    private fun houseAction(packet: String) {
        var actionID = (packet.substring(5)).toInt()
        var h = this.player!!.getInHouse()
        if (h == null)
            return
        when (((actionID).toInt())){
            81 -> {
                h.lock(this.player!!)
            }
            97 -> {
                h.buyIt(this.player!!)
            }
            98, 108 -> {
                h.sellIt(this.player!!)
            }
        }
    }

    private fun gameAskDuel(packet: String) {
        if (this.player!!.getCurMap().getPlaces().equals("|", ignoreCase = true)) {
            SocketManager.GAME_SEND_DUEL_Y_AWAY(this, this.player!!.getId())
            return
        }
        if(this.player!!.getCurMap().mapNoDefie())
        {
            return
        }
        try {
            if (this.player!!.cantDefie())
                return
            var guid = (packet.substring(5))!!.toInt()
            if (this.player!!.isAway() || this.player!!.getFight() != null || this.player!!.isDead().toInt() == 1) {
                SocketManager.GAME_SEND_DUEL_Y_AWAY(this, this.player!!.getId())
                return
            }
            var Target = World.world.getPlayer(guid)
            if (Target == null)
                return
            if (this.player!!.isInAreaNotSubscribe()) {
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this.player!!.getGameClient(), 'S')
                return
            }
            if (Target.isInAreaNotSubscribe()) {
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this.player!!.getGameClient(), 'S')
                return
            }

            if (Target.isAway() || Target.getFight() != null || Target.getCurMap().getId() != this.player!!.getCurMap().getId() || Target.isDead().toInt() == 1 || Target.getExchangeAction() != null || this.player!!.getExchangeAction() != null) {
                SocketManager.GAME_SEND_DUEL_E_AWAY(this, this.player!!.getId())
                return
            }
            this.player!!.setDuelId(guid)
            this.player!!.setAway(true)
            World.world.getPlayer(guid)!!.setDuelId(this.player!!.getId())
            World.world.getPlayer(guid)!!.setAway(true)
            SocketManager.GAME_SEND_MAP_NEW_DUEL_TO_MAP(this.player!!.getCurMap(), this.player!!.getId(), guid)
        } catch (e: NumberFormatException) {
            e.printStackTrace()
        }
    }

    private fun gameAcceptDuel(packet: String) {
        if (this.player!!.cantDefie())
            return
        var guid = -1
        try {
            guid = (packet.substring(5)).toInt()
        } catch (e: NumberFormatException) {
            e.printStackTrace()
            return
        }
        if (this.player!!.getDuelId() != guid || this.player!!.getDuelId() == -1 || this!!.player!!.isDead().toInt() == 1)
            return
        SocketManager!!.GAME_SEND_MAP_START_DUEL_TO_MAP(this.player!!.getCurMap(), this.player!!.getDuelId(), this.player!!.getId())
        var fight = this.player!!.getCurMap().newFight(World.world.getPlayer(this.player!!.getDuelId())!!, this.player!!, Constant.FIGHT_TYPE_CHALLENGE)
        var player = World.world.getPlayer(this.player!!.getDuelId())
        this.player!!.setFight(fight)
        this.player!!.setAway(false)
        player!!.setFight(fight)
        player!!.setAway(false)
    }

    private fun gameCancelDuel(packet: String) {
        try {
            if (this.player!!.getDuelId() == -1)
                return
            SocketManager.GAME_SEND_CANCEL_DUEL_TO_MAP(this.player!!.getCurMap(), this.player!!.getDuelId(), this.player!!.getId())
            var player = World.world.getPlayer(this.player!!.getDuelId())
            player!!.setAway(false)
            player!!.setDuelId(-1)
            this.player!!.setAway(false)
            this.player!!.setDuelId(-1)
        } catch (e: NumberFormatException) {
            e.printStackTrace()
        }
    }

    private fun gameJoinFight(packet: String) {
        if (this.player!!.getFight() != null)
            return
        if (this.player!!.isDead().toInt() == 1)
            return

        var infos = java.util.regex.Pattern.compile(";").split(packet.substring(5))
        if (infos!!.size == 1) {
            try {
                var F = this.player!!.getCurMap().getFight((infos[0]).toInt())
                if (F != null)
                    F.joinAsSpectator(this.player!!)
            } catch (e: Exception) {
                e.printStackTrace()
            }
        } else {
            try {
                var guid = (infos[1]).toInt()
                if (this.player!!.isAway()) {
                    SocketManager.GAME_SEND_GA903_ERROR_PACKET(this, 'o', guid)
                    return
                }
                var player = World.world.getPlayer(guid)
                var fight: Fight? = null

                if (player == null) {
                    var prism = World.world.getPrisme(guid)
                    if(prism != null)
                        fight = prism.fight
                } else {
                    fight = player!!.getFight()
                }
                if (fight == null)
                    return
                if (fight.getState() > 2) {
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "191")
                    return
                }
                if (this.player!!.isInAreaNotSubscribe()) {
                    SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this.player!!.getGameClient(), 'S')
                    return
                }

                if(fight.getPrism() != null)
                    fight.joinPrismFight(this.player!!, if (fight.getTeam0().containsKey(guid)) 0 else 1)
                else {
                    fight!!.joinFight(this.player!!, guid)
                    if (this.player!!.getSlaves() != null) {
                        if (this.player!!.getSlaves().size > 0) {

                            var ok = false
                            ok = true
                            if (ok) {
                                for (slave in this.player!!.PlayerList1) {
                                    //Si el esclavo es null
                                    if (slave == null) {
                                        continue
                                    }
                                    //Si el esclavo no es sobria nuestro mapa
                                    if (slave.getCurMap() != this.player!!.getCurMap()) {
                                        continue
                                    }
                                    //Si el esclavo es en combate
                                    if (slave.getFight() != null) {
                                        continue
                                    }

                                    //Verification recursives
                                    if (slave.getAccount() != null) {
                                        if (slave.getAccount().gameClient != null) {
                                            //Se duplique la game acción del maestro para los slaves
                                            // slave.getAccount().getGameClient().gameParseDeplacementPacket(GA)
                                            try{
                                                fight.joinFight(slave,guid)
                                            }
                                            catch (e: Exception){
                                                e.printStackTrace()
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    private fun gameAggro(packet: String) {
        try {
            if (this.player == null)
                return
            if (this.player!!.getFight() != null)
                return
            if (this.player!!.isGhost())
                return
            if (this.player!!.isDead().toInt() == 1)
                return
            if (this.player!!.isInAreaNotSubscribe()) {
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this.player!!.getGameClient(), 'S')
                return
            }
            if (this.player!!.getCurMap().mapNoAgression()) {
                this.player!!.sendMessage("No puedes agredir en este mapa.")
                return
            }
            if (this.player!!.cantAgro())
                return
            var id = ((packet.substring(5)).toInt()).toInt()
            var target = World.world.getPlayer(id)
            if (target == null || !target.isOnline() || target.getFight() != null || target.getCurMap().getId() != this.player!!.getCurMap().getId() || target.get_align() == this.player!!.get_align() || this.player!!.getCurMap().getPlaces().equals("|", ignoreCase = true) || !target.canAggro() || target.isDead().toInt() == 1)
                return
            if(target.getAccount().currentIp.equals(this.getAccount().currentIp) && this.getPlayer().getGroupe() == null ) {
                this.player!!.sendMessage("No puedes agredir a tu propio personaje.")
                return
            }
            if (this.player!!.restriction!!.aggros.containsKey(target.getAccount().currentIp) && this.getPlayer()!!.getGroupe() == null ){
                if ((System.currentTimeMillis() - (this.player!!.restriction!!.aggros.get(target.getAccount().currentIp))!!) < 1000 * 60 * 60) {
                    SocketManager.GAME_SEND_MESSAGE(this.player!!, "Tienes que esperar aún " + (60 - (((System.currentTimeMillis() - (this.player!!.restriction!!.aggros.get(target.getAccount().currentIp))!!) / 60) / 1000)) + " minute(s).")
                    return
                } else {
                    this.player!!.restriction!!.aggros.remove(target.getAccount().currentIp)
                }
            }

            if(this.getPlayer().getGroupe() == null) {
                this.player!!.restriction!!.aggros.put(target.getAccount().currentIp, System.currentTimeMillis())
            }

            if (target.isInAreaNotSubscribe()) {
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(target.getGameClient(), 'S')
                return
            }
            if (target.get_align().toInt() == 0) {
                this.player!!.setDeshonor(this.player!!.getDeshonor() + 1)
                SocketManager.GAME_SEND_Im_PACKET(this.player!!, "084;1")
            }
            this.player!!.toggleWings('+')
            SocketManager.GAME_SEND_GA_PACKET_TO_MAP(this.player!!.getCurMap(), "", 906,(this.player!!.getId()).toString()+ "",(id).toString()+ "")
            this.player!!.getCurMap().newFight(this.player!!, target, Constant.FIGHT_TYPE_AGRESSION)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    private fun gameCollector(packet: String) {
        try {
            if (this.player == null)
                return
            if (this.player!!.getFight() != null)
                return
            if (this.player!!.getExchangeAction() != null || this.player!!.isDead().toInt() == 1 || this.player!!.isAway())
                return

            var id = (packet.substring(5)).toInt()
            var target = World.world.getCollector(id)
            if (target == null || target.inFight > 0)
                return
            if (this.player!!.getCurMap().getId() != target.map)
                return
            if (target.inExchange) {
                SocketManager.GAME_SEND_Im_PACKET(this.player!!, "1180")
                return
            }

            SocketManager.GAME_SEND_GA_PACKET_TO_MAP(this.player!!.getCurMap(), "", 909,(this.player!!.getId()).toString()+ "",(id).toString()+ "")
            this.player!!.getCurMap().startFightVersusPercepteur(this.player!!, target)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    private fun gamePrism(packet: String) {
        try {
            if (this.player!!.isGhost())
                return
            if (this.player!!.getFight() != null)
                return
            if (this.player!!.getExchangeAction() != null)
                return
            if ((this!!.player!!.get_align()).toInt() == 0)
                return
            if (this.player!!.isDead().toInt() == 1)
                return
            var id = (packet.substring(5)).toInt()
            var Prisme = World.world.getPrisme(id)
            if ((Prisme!!.inFight == 0 || Prisme!!.inFight == -2))
                return
            SocketManager.SEND_GA_ACTION_TO_Map(this.player!!.getCurMap(), "", 909,(this.player!!.getId()).toString()+ "",(id).toString()+ "")
            this.player!!.getCurMap().startFightVersusPrisme(this.player!!, Prisme)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    private fun showMonsterTarget(packet: String) {
        var chalID = 0
        chalID = java.util.regex.Pattern.compile("i").split(packet)[1].toInt()
        if (chalID != 0 && this.player!!.getFight() != null) {
            var fight = this.player!!.getFight()
            if (fight.getAllChallenges().containsKey(chalID))
                fight.getAllChallenges().get(chalID)!!.showCibleToPerso(this.player!!)
        }
    }

    private fun setFlag(packet: String) {
        if (this.player == null)
            return
        if (this.player!!.getFight() == null)
            return
        var cellID = -1
        try {
            cellID = (packet.substring(2)).toInt()
        } catch (e: Exception) {
            e.printStackTrace()
        }
        if (cellID == -1)
            return
        this.player!!.getFight().showCaseToTeam(this.player!!.getId(), cellID)
    }

    private fun getExtraInformations() {
        try {
            if (this.player != null && this.player!!.needEndFight() != -1) {
                if (player!!.castEndFightAction())
                    player!!.getCurMap().applyEndFightAction(player!!)
                player!!.setNeededEndFight(-1, null)
            } else {
                sendExtraInformations()
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    private fun sendExtraInformations() {
        try {
            if(this.player == null) return
            if (this.player!!.getFight() != null && !this.player!!.getFight().isFinish()) {
                //Only Recaudador
                SocketManager.GAME_SEND_MAP_GMS_PACKETS(this.player!!.getFight().getMap(), this.player!!)
                SocketManager.GAME_SEND_GDK_PACKET(this)
                if (this.player!!.getFight().playerReconnect(this.player!!))
                    return
            }

            //Casas
            World.world.getHouseManager().load(this.player!!, (this.player!!.getCurMap().getId()).toInt())
            //Objetos en el mapa
            SocketManager.GAME_SEND_MAP_GMS_PACKETS(this.player!!.getCurMap(), this.player!!)
            SocketManager.GAME_SEND_MAP_MOBS_GMS_PACKETS(this.player!!.getGameClient(), this.player!!.getCurMap())
            SocketManager.GAME_SEND_MAP_NPCS_GMS_PACKETS(this, this.player!!.getCurMap())
            SocketManager.GAME_SEND_MAP_PERCO_GMS_PACKETS(this, this.player!!.getCurMap())
            SocketManager.GAME_SEND_MAP_OBJECTS_GDS_PACKETS(this, this.player!!.getCurMap())
            SocketManager.GAME_SEND_GDK_PACKET(this)
            SocketManager.GAME_SEND_MAP_FIGHT_COUNT(this, this.player!!.getCurMap())
            SocketManager.SEND_GM_PRISME_TO_MAP(this, this.player!!.getCurMap())
            SocketManager.GAME_SEND_MERCHANT_LIST(this.player!!, this.player!!.getCurMap().getId())
            //Las bandera de combates
            Fight.FightStateAddFlag(this.player!!.getCurMap(), this.player!!)
            //Cercado
            SocketManager.GAME_SEND_Rp_PACKET(this.player!!, this.player!!.getCurMap().getMountPark())
            //objeto en el cercado
            SocketManager.GAME_SEND_GDO_OBJECT_TO_MAP(this, this.player!!.getCurMap())
            SocketManager.GAME_SEND_GM_MOUNT(this, this.player!!.getCurMap(), true)
            //objetos al suelo
            this.player!!.getCurMap().sendFloorItems(this.player!!)
            //Lleva int?ractif
            InteractiveDoor.show(this.player!!)
            //Prisma
            //World.world.showPrismes(this.player)
            this.player!!.refreshCraftSecure(false)
            this.player!!.afterFight = false
            //Capabilities
            SocketManager.send(this.player!!, "GDD" + this.player!!.getCurMap().getCapabilitiesCompiled())
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    @Synchronized
        fun cancelHarvest() {
        if (player == null || player!!.getCurJobAction() == null) return
        var cancelled = player!!.getCurJobAction()!!.cancelHarvest(player!!)
        if (cancelled == null) return
        actions.remove(cancelled.id, cancelled)
        if (player!!.getGameAction() == cancelled) player!!.setGameAction(null)
    }

    @Synchronized
        private fun actionAck(packet: String) {
        var id = -1
        var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(3))
        try {
            id = (infos[0]).toInt()
        } catch (e: Exception) {
            e.printStackTrace()
            return
        }
        if (id == -1)
            return

        var isOk = packet[2] == 'K'
        var GA = actions.get(id)
        if (GA == null) {
            this.interruptedAutopilotMovementActions.remove(id)
            return
        }

        var interruptedAutopilotMovement =
                GA.actionId == 1 && this.interruptedAutopilotMovementActions.remove(id)
        when (GA.actionId) {
            1 -> {
                if (isOk) {
                    if (this.player!!.getFight() == null) {
                        assert(this.player!!.getCurCell() != null)
                        this.player!!.getCurCell()!!.removePlayer(this.player!!)
                        SocketManager.GAME_SEND_BN(this)
                        var path = GA.args
                        //Se toma la casilla cibl?e

                        var nextCell = this.player!!.getCurMap().getCase(World.world.getCryptManager().cellCode_To_ID(path!!.substring(path!!.length - 2)))
                        var targetCell = this.player!!.getCurMap().getCase(World.world.getCryptManager().cellCode_To_ID(GA.packet!!.substring(GA.packet!!.length - 2)))
                        //FIXME: Anti trampa engine speedhack

                        //Se d?acabada la casilla y se añade el personaje sobria la casilla
                        this.player!!.setCurCell(nextCell)
                        this.player!!.set_orientation(World.world.getCryptManager().getIntByHashedValue(path!![path.length - 3]))
                        this.player!!.getCurCell()!!.addPlayer(this.player!!)
                        if (!this.player!!.isGhost())
                            this.player!!.setAway(false)
                        if (!interruptedAutopilotMovement) {
                            this.player!!.getCurMap().onPlayerArriveOnCell(this.player!!, this.player!!.getCurCell()!!.getId())
                            var manualFightStarted = this.player!!.getFight() == null && this.tryStartPendingManualMonsterFight()
                            if (!manualFightStarted)
                                this.clearPendingManualMonsterFightTarget()
                            if (!manualFightStarted && this.player!!.getFight() == null && targetCell!!.getObject() != null) {

                                logger!!.debug("Objeto Interactivo {} en la celda {} tras la acción",
                                        (targetCell!!.getObject()!!.id),(this.player!!.getCurMap().getId()).toString()+";"+targetCell!!.id)
                                InteractiveObject.getActionIO(this.player!!, targetCell!!, targetCell!!.getObject()!!.id)
                                InteractiveObject.getSignIO(this.player!!, targetCell!!.getId(), targetCell!!.getObject()!!.id)
                            }
                        }

                        if (GA!!.tp) {
                            GA.tp = false
                            this.player!!.teleport((9864).toShort(), 265)
                            return
                        }
                    } else {
                        var controlled = getControlledInvocationForCurrentTurn()
                        if(controlled != null) {
                            this.player!!.getFight().onGK(controlled.getPlayer()!!)
                            if (!controlled.isInvocation()) removeAction(GA)
                        }
                        else{
                            this.player!!.getFight().onGK(this.player!!)
                        }
                        return
                    }
                } else {
                    /*final Party party = this.player.getParty()
                    if(party != null && this.player.getFight() == null && party.getMaster() != null && party.getMaster().getName().equals(this.player.getName())) {
                        TimerWaiter.addNext({ party.getPlayers().stream() }
                                .filter({ follower1 -> party.isWithTheMaster(follower1, false) })
                                .forEach { follower -> follower.getGameClient().actionAck(packet) }, 10, TimeUnit.MILLISECONDS)
                    }*/
                    //Si el jugador se para sobria una casilla
                    var newCellID = -1
                    try {
                        newCellID = (infos[1]).toInt()
                    } catch (e: Exception) {
                        e.printStackTrace()
                        return
                    }
                    if (newCellID == -1)
                        return

                    var path = GA!!.args
                    this.player!!.getCurCell()!!.removePlayer(this!!.player!!)
                    this.player!!.setCurCell(this.player!!.getCurMap().getCase(newCellID))
                    this.player!!.set_orientation(World.world.getCryptManager().getIntByHashedValue(path!![path.length - 3]))
                    this.player!!.getCurCell()!!.addPlayer(this.player!!)
                    SocketManager.GAME_SEND_BN(this)
                    if (GA!!.tp) {
                        GA.tp = false
                        this.player!!.teleport((9864).toShort(), 265)
                        return
                    }
                }

                AutopilotManager.onNativeMovementAck(this.player, GA.id, isOk)
            }
            500 -> run {
                var harvest = this.player!!.getCurJobAction()
                if (harvest != null && harvest.finishHarvest(this.player!!, GA, isOk)) {
                    this.player!!.setGameAction(null)
                    return@run
                }
                this.player!!.finishActionOnCell(GA)
                this.player!!.setGameAction(null)
            }
        }
        removeAction(GA)
    }

    private fun setPlayerPosition(packet: String) {
        if (this.player!!.getFight() == null)
            return
        try {
            var cell = (packet.substring(2)).toInt()
            this.player!!.getFight().exchangePlace(this.player!!, cell)
        } catch (e: NumberFormatException) {
            e.printStackTrace()
        }
    }

    private fun leaveFight(packet: String) {
        var id = -1
        if (!packet.substring(2).isEmpty()) {
            try {
                id = (packet.substring(2)).toInt()
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }

        var fight = this.player!!.getFight()
        if (fight == null)
            return

        if (id > 0) {
            var target = World.world.getPlayer(id)
            //No se sucio un jugador que : es null, no combate, no es de ?a equipo.
            if (target == null || target!!.getFight() == null)
                return
            if(target.getFight().getTeamId(target.getId()) != this.player!!.getFight().getTeamId(this.player!!.getId()))
                return

            if ((fight.getInit0() != null && target == fight.getInit0().getPlayer()) || (fight.getInit1() != null && target == fight.getInit1().getPlayer()) || target == this.player)
                return

            /*if(fight.getFighterByOrdreJeu() != fight.getFighterByPerso(this.player) ){ A REFAIRE SI LE MAITRE BUG ENCORE EN SORTIE DE COMBAT LORS ABANDON
                if(this.player.PlayerList1.isEmpty()){
                    if(this.player.controleinvo){
                        this.player.sendMessage("No puedes abandonar el combate fuera de tu turno si tienes el control de invocación activado ")
                    }
                    else{
                        fight.leftFight(this.player, target)
                        SocketManager.send(target, "FC")
                    }
                }
                else{
                     if(this.player.oneWindows){
                         this.player.sendMessage("No puedes abandonar el combate fuera de tu turno si eres el maestro con el OneWindows activado")
                     }
                     else{
                         if(this.player.controleinvo){
                             this.player.sendMessage("No puedes abandonar el combate fuera de tu turno si tienes el control de invocación activado ")
                         }
                         else{
                             fight.leftFight(this.player, target)
                             SocketManager.send(target, "FC")
                         }
                     }
                }
            }
            else{
                fight.leftFight(this.player, target)
                SocketManager.send(target, "FC")
            }*/
            fight.leftFight(this.player!!, target)
            SocketManager.send(target, "FC")
        } else {
            fight.leftFight(this.player!!, null)
        }
    }

    private fun readyFight(packet: String) {
        if (this.player!!.getFight() == null)
            return
        if (this.player!!.getFight().getState() != Constant.FIGHT_STATE_PLACE)
            return

        this!!.readyDup = System.currentTimeMillis()
        this.player!!.setReady(packet.substring(2).equals("1", ignoreCase = true))
        if ( this.player!!.getSlaves() != null) {
            if ( this.player!!.getSlaves().size > 0) {

                var ok = false
                ok = true
                if (ok) {
                    for (slave in this.player!!.PlayerList1) {
                        //Si el esclavo es null
                        if (slave == null) {
                            continue
                        }
                        //Si el esclavo no es sobria nuestro mapa
                        if (slave.getCurMap() !=  this.player!!.getCurMap()) {
                            continue
                        }

                        //Verification recursives
                        if (slave.getAccount() != null) {
                            if (slave.getAccount().gameClient != null) {
                                //Se dupliqueF la game acción del maestro para los slaves
                                // slave.getAccount().getGameClient().gameParseDeplacementPacket(GA)
                                try{
                                    slave.setReady(packet.substring(2).equals("1", ignoreCase = true))
                                    //SocketManager.GAME_SEND_FIGHT_PLAYER_READY_TO_FIGHT(slave.getFight(), 3, slave.getId(), packet.substring(2).equals("1", ignoreCase = true))
                                }
                                catch (e: Exception){
                                    e.printStackTrace()
                                    println(e.message)
                                }
                            }
                        }
                    }
                }
            }
        }
        this.player!!.getFight().verifIfAllReady()
        SocketManager.GAME_SEND_FIGHT_PLAYER_READY_TO_FIGHT(this.player!!.getFight(), 3, this.player!!.getId(), packet.substring(2).equals("1", ignoreCase = true))
    }

    /** Fin Game Paquete **/
    /**
     * Gremio Paquete *
     */
    private fun parseGuildPacket(packet: String) {
        when (packet[1]) {
            'B' -> {
                boostCaracteristique(packet)
            }
            'b' -> {
                boostSpellGuild(packet)
            }
            'C' -> {
                createGuild(packet)
            }
            'f' -> {
                teleportToGuildFarm(packet.substring(2))
            }
            'F' -> {
                removeTaxCollector(packet.substring(2))
            }
            'E' -> {
                editGuildText(packet.substring(2))
            }
            'h' -> {
                teleportToGuildHouse(packet.substring(2))
            }
            'H' -> {
                placeTaxCollector()
            }
            'I' -> {
                getInfos(packet[2])
            }
            'J' -> {
                invitationGuild(packet.substring(2))
            }
            'K' -> {
                banToGuild(packet.substring(2))
            }
            'P' -> {
                changeMemberProfil(packet.substring(2))
            }
            'T' -> {
                joinOrLeaveTaxCollector(packet.substring(2))
            }
            'V' -> {
                leavePanelGuildCreate()
            }
        }
    }

    private fun boostCaracteristique(packet: String) {
        if (this.player!!.getGuild() == null)
            return
        var G = this.player!!.getGuild()
        if (!this.player!!.getGuildMember()!!.canDo(Constant.G_BOOST))
            return
        when (packet[2]) {
            'p' -> {
                if (G!!.capital < 1)
                    return
                if (G.getStats(176) >= 500)
                    return
                G.capital = G.capital - 1
                G.upgradeStats(176, 1)
            }
            'x' -> {
                if (G!!.capital < 1)
                    return
                if (G.getStats(124) >= 400)
                    return
                G.capital = G.capital - 1
                G.upgradeStats(124, 1)
            }
            'o' -> {
                if (G!!.capital < 1)
                    return
                if (G.getStats(158) >= 5000)
                    return
                G.capital = G.capital - 1
                G.upgradeStats(158, 20)
            }
            'k' -> {
                if (G!!.capital < 10)
                    return
                if (G!!.nbCollectors >= 50)
                    return
                G!!.capital = G!!.capital - 10
                G!!.nbCollectors = G!!.nbCollectors + 1
            }
        }
        Database.getStatics().guildData!!.update((G)!!)
        SocketManager.GAME_SEND_gIB_PACKET(this.player!!, this.player!!.getGuild()!!.parseCollectorToGuild())
    }

    private fun boostSpellGuild(packet: String) {
        if (this.player!!.getGuild() == null)
            return
        var G2 = this.player!!.getGuild()
        if (!this.player!!.getGuildMember()!!.canDo(Constant.G_BOOST))
            return
        var spellID = (packet.substring(2)).toInt()
        if (G2!!.spells.containsKey(spellID)) {
            if (G2!!.capital < 5)
                return
            G2.capital = G2.capital - 5
            G2!!.boostSpell(spellID)
            Database.getStatics().guildData!!.update(G2)
            SocketManager.GAME_SEND_gIB_PACKET(this.player!!, this.player!!.getGuild()!!.parseCollectorToGuild())
        } else {
            GameServer.a("El gremio no tiene el hechizo "+ spellID)
        }
    }

    private fun createGuild(packet: String) {
        if (this.player == null)
            return
        if (this.player!!.getGuild() != null || this.player!!.getGuildMember() != null) {
            SocketManager.GAME_SEND_gC_PACKET(this.player!!, "Ea")
            return
        }
        if (this.player!!.getFight() != null || this.player!!.isAway())
            return
        try {
            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
            //base 10 => 36
            var bgID = java.lang.Integer.toString((infos[0]).toInt(), 36)
            var bgCol = java.lang.Integer.toString((infos[1]).toInt(), 36)
            var embID = java.lang.Integer.toString((infos[2]).toInt(), 36)
            var embCol = java.lang.Integer.toString((infos[3]).toInt(), 36)
            var name = infos[4]
            if (World.world.guildNameIsUsed(name)) {
                SocketManager.GAME_SEND_gC_PACKET(this.player!!, "Ean")
                return
            }

            //Validación del nombre de la gremio
            var tempName = name.lowercase()
            var isValid = true
            //V?rifie primero si él contiene de termes d?acaba
            if (tempName.length > 20 || tempName.contains("mj") || tempName.contains("modo") || tempName.contains("fuck") || tempName.contains("admin")) {
                isValid = false
            }
            //Si el nombre pasada el prueba, se v?rifie que los caract?re entr? su correcto.
            if (isValid) {
                var tiretCount = 0
                for (curLetter in tempName.toCharArray()) {
                    if (!((curLetter >= 'a' && curLetter <= 'z') || curLetter >= 'A' && curLetter <= 'Z' || curLetter == '-')) {
                        if(curLetter == '\'') continue
                        isValid = false
                        break
                    }
                    if (curLetter == '-') {
                        if (tiretCount >= 2) {
                            isValid = false
                            break
                        } else {
                            tiretCount++
                        }
                    }
                    if (curLetter == ' ') {
                        if (tiretCount >= 2) {
                            isValid = false
                            break
                        } else {
                            tiretCount++
                        }
                    }
                }
            }
            //Si el nombre es inválido
            if (!isValid) {
                SocketManager.GAME_SEND_gC_PACKET(this.player!!, "Ean")
                return
            }
            //FIN de la validación
            var emblem = bgID + "," + bgCol + "," + embID + "," + embCol //9,6o5nc,2c,0;
            if (World.world.guildEmblemIsUsed(emblem)) {
                SocketManager.GAME_SEND_gC_PACKET(this.player!!, "Eae")
                return
            }
            if (this.player!!.getCurMap().getId().toInt() == 2196)//Templo de cr?ation de gremio
            {
                if (!this.player!!.hasItemTemplate(1575, 1))//Guildalogemme
                {
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "14")
                    return
                }
                this.player!!.removeByTemplateID(1575, 1)
            }
            var G = Guild(name, emblem)
            var gm = G.addNewMember(this.player!!)
            gm.setAllRights(1, (0).toByte(), 1, this.player!!) //1 => Meneur (Todos derechos)
            this.player!!.setGuildMember(gm) //Se ajthise el meneur
            World.world.addGuild(G, true)
            Database.getDynamics().guildMemberData!!.update(this.player!!)
            //Paquetes
            SocketManager.GAME_SEND_gS_PACKET(this.player!!, gm)
            SocketManager.GAME_SEND_gC_PACKET(this.player!!, "K")
            SocketManager.GAME_SEND_gV_PACKET(this.player!!)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    private fun teleportToGuildFarm(packet: String){
        if (this.player!!.getGuild() == null) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "1135")
            return
        }
        if (this.player!!.getFight() != null || this.player!!.isAway())
            return
        var MapID = (packet)!!.toShort()
        var MP = (World.world.getMap(MapID)!!.getMountPark())!!
        if (MP.guild!!.id != this.player!!.getGuild()!!.id) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "1135")
            return
        }
        var CellID = (World.world.getEncloCellIdByMapId(MapID))!!
        if (this.player!!.hasItemTemplate(9035, 1)) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "022;1~9035")
            this.player!!.removeByTemplateID(9035, 1)
            this.player!!.teleport(MapID, CellID)
        } else {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "1159")
        }
    }

    private fun removeTaxCollector(packet: String) {
        if (this.player!!.getGuild() == null || this.player!!.getFight() != null || this.player!!.isAway())
            return
        if (!this.player!!.getGuildMember()!!.canDo(Constant.G_POSPERCO))
            return //Se puede el quitar si se a el derecho de el colocar
        var idCollector = (packet).toInt()
        var collector = World.world.getCollector(idCollector)
        if (collector == null || collector.inFight > 0)
            return
        collector.reloadTimer()
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.player!!.getCurMap(), (idCollector).toLong())
        Database!!.getDynamics()!!.collectorData!!.delete(collector.id)
        collector.delCollector(collector.id)
        for (z in this.player!!.getGuild()!!.getPlayers()) {
            if (z.isOnline()) {
                SocketManager.GAME_SEND_gITM_PACKET(z, entity.Collector.parseToGuild(z.getGuild()!!.id))
                var str = ""
                str += "R" + collector!!.getFullName() + "|"
                str +=(collector.map).toString()+ "|"
                str +=(World.world.getMap(collector.map)!!.getX()).toString()+ "|" + World.world.getMap(collector.map)!!.getY() + "|" + this.player!!.getName()
                SocketManager.GAME_SEND_gT_PACKET(z, str)
            }
        }
    }

    private fun teleportToGuildHouse(packet: String){
        if (this.player!!.getGuild() == null) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "1135")
            return
        }

        if (this.player!!.getFight() != null || this.player!!.isAway())
            return
        var HouseID = (packet).toInt()
        var h = World.world.getHouses().get(HouseID)
        if (h == null)
            return
        if (this.player!!.getGuild()!!.id != h.guildId) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "1135")
            return
        }
        if (!h.canDo(Constant.H_GTELE)) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "1136")
            return
        }
        if (this.player!!.hasItemTemplate(8883, 1)) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "022;1~8883")
            this.player!!.removeByTemplateID(8883, 1)
            this.player!!.teleport((h.houseMapId).toShort(), h.houseCellId)
        } else {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "1137")
        }
    }

    private fun placeTaxCollector() {
        var guild = this.player!!.getGuild()
        var map = this.player!!.getCurMap()
        if (guild == null || this.player!!.getFight() != null || this.player!!.isAway() || !this.player!!.getGuildMember()!!.canDo(Constant.G_POSPERCO) || !guild.haveTenMembers())
            return
        if (this.player!!.isInAreaNotSubscribe()) {
            SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this.player!!.getGameClient(), 'S')
            return
        }
        if(this.player!!.getCurMap().isArena() || this.player!!.getCurMap().mapNoCollector())
        {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "113")
            return
        }

        var price = ((1000).toShort() + 10 * guild.lvl) //Cálculo del precio del Recaudador

        if (this.player!!.getKamas() < price) {//Kamas insuficientes
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "182")
            return
        }
        if (Collector.getCollectorByGuildId((map.getId()).toInt()) > 0) {//El mapa poss?de un Recaudador
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "1168;1")
            return
        }
        if (map.getPlaces().length < 5 || SoulStone.isInArenaMap((map.getId()).toInt()) || map.mapNoCollector()) {//El mapa  poss?de no de "posiciones"
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "113")
            return
        }

        if (Collector.countCollectorGuild(guild.id) >= guild.nbCollectors)
            return

        if (guild.delayCollectors.get(map.getId()) != null) {
            var time = guild.delayCollectors.get(map.getId())
            // TODO : Si jamais on veut repasse en valeur offi : (10 * guild.lvl) * 60) * 1000) pour le moment c'est un nombre de minute = au lvl de la guilde
            if ((System.currentTimeMillis() - (time)!!) < (((1 * guild.lvl) * 60) * 1000)) {
                this.player!!.send("Im1167;" + ((((((1 * guild.lvl) * 60) * 1000) - (System.currentTimeMillis() - (time)!!)) / 1000) / 60))
                return
            }
            guild.delayCollectors.remove(map.getId())
        }

        if(map.getSubArea() != null) {
            var quit = byteArrayOf(0)
            World.world.getCollectors().values.stream().filter { collector -> collector != null && collector.guildId == guild.id }.forEach { collector -> 
                var curMap = World.world.getMap(collector.map)
                if (curMap!!.getSubArea() != null && curMap!!.getSubArea()!!.id == map.getSubArea()!!.id) {
                    this.player!!.send("Im1168;1")
                    quit[0] = 1
                }
             }
            if(quit[0].toInt() == 1) return
        }

        guild!!.delayCollectors.put(map.getId(), System.currentTimeMillis())
        this.player!!.setKamas(this.player!!.getKamas() - price)
        if (this.player!!.getKamas() <= 0)
            this.player!!.setKamas(0)
        var n1 = (Formulas.getRandomValue(1, 129)).toShort()
        var n2 = (Formulas.getRandomValue(1, 227))!!.toShort()
        var id = Database.getDynamics().collectorData!!.getId()
        var collector = Collector(id, map.getId(), this.player!!.getCurCell()!!.getId(), (3).toByte(), guild.id, n1, n2, this.player, System.currentTimeMillis(), "", 0, 0)
        World.world.addCollector(collector)
        SocketManager!!.GAME_SEND_ADD_PERCO_TO_MAP(map)
        SocketManager.GAME_SEND_STATS_PACKET(this.player!!)
        Database.getDynamics().collectorData!!.add(id, (map.getId()).toInt(), guild.id, this.player!!.getId(), System.currentTimeMillis(), this.player!!.getCurCell()!!.getId(), 3, n1, n2)
        for (player in guild.getPlayers()) {
            if (player != null && player!!.isOnline()) {
                SocketManager.GAME_SEND_gITM_PACKET(player, entity.Collector.parseToGuild(player!!.getGuild()!!.id))
                var str = ""
                str += "S" + collector!!.getFullName() + "|"
                str +=(collector.map).toString()+ "|"
                str +=(World.world.getMap(collector.map)!!.getX()).toString()+ "|" + World.world.getMap(collector.map)!!.getY() + "|" + this.player!!.getName()
                SocketManager.GAME_SEND_gT_PACKET(player, str)
            }
        }
    }

    private fun editGuildText(packet: String) {
        var guild = this.player!!.getGuild()
        var member = this.player!!.getGuildMember()
        if (guild == null || member == null || packet == null || packet.length < 1)
            return

        var type = packet[0]
        var text = if (packet.length > 1) packet.substring(1) else ""
        text = text.replace('\u0000', ' ').replace('|', ' ').trim()
        if (text.length > 2048)
            text = text.substring(0, 2048)
        var now = System.currentTimeMillis()
        if (type == 'N') {
            if (!member.canDo(Constant!!.G_EDIT_NOTES))
                return
            guild.setNote(text, this.player!!.getName(), now)
        } else if (type == 'I') {
            if (!member.canDo(Constant!!.G_EDIT_INFOS))
                return
            guild.setAnnounce(text, this.player!!.getName(), now)
        } else {
            return
        }

        Database.getStatics().guildData!!.update(guild)
        for (guildPlayer in guild.getPlayers()) {
            if (guildPlayer == null || !guildPlayer.isOnline())
                continue
            SocketManager.GAME_SEND_gIG_PACKET(guildPlayer, guild)
            if (type == 'I')
                SocketManager.GAME_SEND_gII_PACKET(guildPlayer, guild)
        }
    }

    private fun getInfos(c: Char) {
        try {
            when (c) {
                'B' -> {
                    SocketManager.GAME_SEND_gIB_PACKET((this.player)!!, this.player!!.getGuild()!!.parseCollectorToGuild())
                }
                'F' -> {
                    SocketManager.GAME_SEND_gIF_PACKET((this.player)!!, World.world.parseMPtoGuild(this.player!!.getGuild()!!.id))
                }
                'G' -> {
                    SocketManager.GAME_SEND_gIG_PACKET((this.player)!!, (this.player!!.getGuild())!!)
                }
                'H' -> {
                    SocketManager.GAME_SEND_gIH_PACKET((this.player)!!, World.world.getHouseManager().parseHouseToGuild((this.player)!!))
                }
                'I' -> {
                    SocketManager.GAME_SEND_gII_PACKET((this.player)!!, (this.player!!.getGuild())!!)
                }
                'M' -> {
                    SocketManager.GAME_SEND_gIM_PACKET((this.player)!!, (this.player!!.getGuild())!!, '+')
                }
                'T' -> {
                    SocketManager.GAME_SEND_gITM_PACKET((this!!.player)!!, Collector.parseToGuild(this.player!!.getGuild()!!.id))
                    Collector.parseAttaque(this.player!!, this.player!!.getGuild()!!.id)
                    Collector.parseDefense(this.player!!, this.player!!.getGuild()!!.id)
                }
            }
        }
        catch (e: Exception){
            println(e.message)
            e.printStackTrace()
            return
        }
    }

    private fun invitationGuild(packet: String) {
        when (packet[0]) {
            'R' -> {
                var P: Player? = World.world.getPlayerByName(packet.substring(1))
                if (P == null || P.getId() == this.player!!.getId() || this.player!!.getGuild() == null) {
                    SocketManager.GAME_SEND_gJ_PACKET((this.player)!!, "Eu")
                    return
                }
                if (!P.isOnline()) {
                    SocketManager.GAME_SEND_gJ_PACKET(this.player!!, "Eu")
                    return
                }
                if (P.isAway()) {
                    SocketManager.GAME_SEND_gJ_PACKET(this.player!!, "Eo")
                    return
                }
                if (P.getGuild() != null) {
                    SocketManager.GAME_SEND_gJ_PACKET(this.player!!, "Ea")
                    return
                }
                if (!this.player!!.getGuildMember()!!.canDo(Constant.G_INVITE)) {
                    SocketManager.GAME_SEND_gJ_PACKET(this.player!!, "Ed")
                    return
                }
                if ((this.player!!.getGuild()!!.getPlayers().size)!! >= (40 + this.player!!.getGuild()!!.lvl))//Límite miembros máx
                {
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "155;" + (40 + this.player!!.getGuild()!!.lvl))
                    return
                }
                this.player!!.setInvitation(P.getId())
                P.setInvitation(this.player!!.getId())
                SocketManager.GAME_SEND_gJ_PACKET(this.player!!, "R" + packet.substring(1))
                SocketManager.GAME_SEND_gJ_PACKET(P, "r" + this.player!!.getId() + "|" + this.player!!.getName() + "|" + this.player!!.getGuild()!!.name)
            }
            'E' -> {
                if (packet.substring(1).equals((this.player!!.getInvitation()).toString()+ "", ignoreCase = true)) {
                    var p = World.world.getPlayer(this.player!!.getInvitation())
                    if (p == null)
                        return //No cens? llegar
                    SocketManager.GAME_SEND_gJ_PACKET(p, "Ec")
                }
            }
            'K' -> {
                if (packet.substring(1).equals((this.player!!.getInvitation()).toString()+ "", ignoreCase = true)) {
                    var p = World.world.getPlayer(this.player!!.getInvitation())
                    if (p == null)
                        return //Pas cens? arriver!!
                    var G = p.getGuild()
                    var GM = G!!.addNewMember(this.player!!)
                    Database!!.getDynamics().guildMemberData!!.update(this.player!!)
                    this.player!!.setGuildMember(GM)
                    this!!.player!!.setInvitation(-1)
                    p!!.setInvitation(-1)
                    if (G.id == 1)
                        this.player!!.modifAlignement(3)
                    //Packet!!
                    SocketManager.GAME_SEND_gJ_PACKET(p, "Ka" + this.player!!.getName())
                    SocketManager.GAME_SEND_gS_PACKET(this.player!!, GM)
                    SocketManager.GAME_SEND_gJ_PACKET(this.player!!, "Kj")
                }
            }
        }
    }

    private fun banToGuild(name: String) {
        if (this.player!!.getGuild() == null)
            return
        var P = World.world.getPlayerByName(name)
        var guid = -1
        var guildId = -1
        var toRemGuild: Guild? = null
        var toRemMember: GuildMember? = null
        if (P == null) {
            var infos = Database.getDynamics().guildMemberData!!.isPersoInGuild(name)
            guid = infos[0]
            guildId = infos[1]
            if (guildId < 0 || guid < 0)
                return
            toRemGuild = World.world.getGuild(guildId)
            toRemMember = toRemGuild.getMember(guid)
        } else {
            toRemGuild = P.getGuild()
            if (toRemGuild == null)//La guilde du this!!.playernnage n'est pas charger ?
            {
                toRemGuild = World.world.getGuild(this.player!!.getGuild()!!.id) //On prend la guilde du this.player qui l'?jecte
            }
            toRemMember = toRemGuild.getMember(P.getId())
            if (toRemMember == null)
                return //Si el miembro no es en la gremio.
            if (toRemMember.guild.id != this.player!!.getGuild()!!.id)
                return //Si gremio diff?rente
        }
        //si pas la meme guilde!!
        if (toRemGuild.id != this.player!!.getGuild()!!.id) {
            SocketManager.GAME_SEND_gK_PACKET(this.player!!, "Ea")
            return
        }
        //S'il n'a pas le droit de kick, et que!! ce n'est pas lui m?me la cible
        if (!this.player!!.getGuildMember()!!.canDo(Constant.G_BAN) && this.player!!.getGuildMember()!!.getPlayerId() != toRemMember!!.getPlayerId()) {
            SocketManager.GAME_SEND_gK_PACKET(this.player!!, "Ed")
            return
        }
        //Si diff?rent : Expulsa
        if (this.player!!.getGuildMember()!!.getPlayerId() != toRemMember!!.getPlayerId()) {
            if (toRemMember.rank == 1) //Si quiere expulsar el meneur
                return

            toRemGuild.removeMember(toRemMember.player)
            if (P != null)
                P.setGuildMember(null)
            if (toRemGuild!!.id == 1)
                toRemMember.player.modifAlignement(0)
            SocketManager.GAME_SEND_gK_PACKET(this.player!!, "K" + this!!.player!!.getName() + "|" + name)
            if (P != null)
                SocketManager.GAME_SEND_gK_PACKET(P, "K" + this.player!!.getName())
        } else
        //si salir
        {
            var G = this.player!!.getGuild()!!
            if ((this.player!!.getGuildMember()!!.rank)== 1 && G.getPlayers().size > 1) //Si el meneur quiere salir la gremio pero que queda de otro jugadores
            {
                SocketManager.GAME_SEND_MESSAGE(this.player!!, "¡Debes poner otro líder para poder abandonar el gremio!")
                return
            }
            G!!.removeMember(this.player!!)
            this.player!!.setGuildMember(null)
            if (G.id == 1)
                this.player!!.modifAlignement(0)
            //S'il n'y a plus this!!.playernne
            if (G.getPlayers().isEmpty())
                World.world.removeGuild(G.id)
            SocketManager.GAME_SEND_gK_PACKET(this.player!!, "K" + name + "|" + name)
        }
    }

    private fun changeMemberProfil(packet: String) {
        if (this.player!!.getGuild() == null)
            return //Si le this.playernnage envoyeur n'a m?me pas de guilde

        var infos = java.util.regex.Pattern.compile("\\|").split(packet)
        var guid = (infos[0]).toInt() // ID del personaje
        var rank = (infos[1]).toInt() // Rango de gremio a poner
        var xpGive = (infos[2]).toByte() // % de xp
        var right = (infos[3]).toInt() // Los derechos

        var canDo = false
        var p = World.world!!.getPlayer(guid) //Busca el personaje a que el se cambio los derechos en la memoria

        var lanceur = this.player!!.getGuildMember()
        //Recuperación del personaje a cambiar, y verification de algunos condiciones de base
        if (p == null) // Si el jugador no existe no se hace nada
            return

        if (p.getGuild() == null) { // Si el jugador no ha de gremio
            SocketManager.GAME_SEND_gK_PACKET(this.player!!, "Ea")
            return
        }
        var toChange = p.getGuildMember()
        if (this.player!!.getGuild()!!.id != p.getGuild()!!.id) //Si ellos no su de la mismo gremio
        {
            SocketManager.GAME_SEND_gK_PACKET(this.player!!, "Ea")
            return
        }

        if (lanceur!!.rank == 1) //Si es el meneur
        {
            if (rank == 1 && toChange != lanceur) //Si il met!! un autre membre "Meneur"
            {
                lanceur!!.setAllRights(2, (-1).toByte(), 29694, this.player!!) //Pone el meneur "Brazo derecho"
            }
            canDo = true
        }
        else  //Si no, es un miembro normal
        {
            if(toChange!!.rank == 1){
                canDo= false // El gars no es meneur y quiere poner algún un meneur ? Él es fou
            }
            else{
                // Entonces la se va verificación este que se cambio y si se puede el hacer
                if(toChange!!.rank != rank && lanceur!!.canDo(Constant.G_RANK)) {
                    canDo = true
                }

                // Entonces la se va verificación este que se cambio y si se puede el hacer
                if(toChange!!.rights != right && lanceur!!.canDo(Constant.G_RIGHT)) {
                    canDo= true
                }

                // Entonces la se va verificación este que se cambio y si se puede el hacer
                if(toChange != lanceur) {
                    if (toChange!!.getXpGive() != xpGive.toInt() && lanceur!!.canDo(Constant.G_ALLXP)) {
                        canDo = true
                    }
                }
                else{
                    if (toChange!!.getXpGive() != xpGive.toInt() && lanceur!!.canDo(Constant.G_HISXP)) {
                        canDo = true
                    }
                }
            }
        }

        if(canDo) {
            toChange!!.setAllRights(rank, xpGive, right, p)
            SocketManager.GAME_SEND_gS_PACKET(this.player!!, this.player!!.getGuildMember()!!)
            if (p != null && p.getId() != this.player!!.getId())
                SocketManager.GAME_SEND_gS_PACKET(p, p.getGuildMember()!!)
        }
        else{
            this.player!!.sendMessage("No tienes los derechos necesarios para realizar esta acción")
            return
        }
    }

    private fun joinOrLeaveTaxCollector(packet: String) {
        var id = -1
        var CollectorID = java.lang.Integer.toString((packet.substring(1)).toInt(), 36)
        try {
            id = (CollectorID).toInt()
        } catch (e: Exception) {
            e.printStackTrace()
            return
        }

        var collector = World.world.getCollector(id)
        var fail = this.player!!.isDead().toInt() == 1 || collector == null || collector.inFight <= 0
        if(collector != null) {
            when (packet[0]) {
                'J' -> {
                    fail = collector.addDefenseFight(this.player!!)
                    if(fail) {
                        World.world.getGuild(collector.guildId).getPlayers().stream().filter { player -> player != null && player!!.isOnline() }.forEach { player -> 
                            Collector.parseDefense(player, collector.guildId) }
                    }
                }
                'V' -> {
                    fail = collector.delDefenseFight(this.player!!)
                    if(fail) {
                        World.world.getGuild(collector.guildId).getPlayers().stream().filter { player -> player != null && player!!.isOnline() }.forEach { player -> 
                            player!!.send("gITP-" + collector.id + "|" + java.lang.Integer.toString(player!!.getId(), 36)) }
                    }
                }
            }
        }
        if (!fail) {
            SocketManager.GAME_SEND_BN(this.player!!)
        }
    }

    private fun leavePanelGuildCreate() {
        SocketManager.GAME_SEND_gV_PACKET((this.player)!!)
    }

    /** Fin Gremio Paquete **/
    /**
     * Housse Paquete *
     */
    private fun parseHousePacket(packet: String) {
        var packet = packet
        when (packet[1]) {
            'B' -> {
                packet = packet.substring(2)
                World.world.getHouseManager().buy((this.player)!!)
            }
            'G' -> {
                val hg: String? = packet.substring(2).ifEmpty { null } // HG vacío = null, como el Java
                World.world.getHouseManager().parseHG((this.player)!!, hg)
            }
            'Q' -> {
                packet = packet.substring(2)
                World.world.getHouseManager().leave((this.player)!!, packet)
            }
            'S' -> {
                packet = packet.substring(2)
                World.world.getHouseManager().sell((this.player)!!, packet)
            }
            'V' -> {
                World.world.getHouseManager().closeBuy((this.player)!!)
            }
        }
    }

    /** Fin Housse Paquete **/
    /**
     * Enemigo Paquete *
     */
    private fun parseEnemyPacket(packet: String) {
        when (packet[1]) {
            'A' -> {
                addEnemy(packet)
            }
            'D' -> {
                removeEnemy(packet)
            }
            'L' -> {
                SocketManager.GAME_SEND_ENEMY_LIST((this.player)!!)
            }
        }
    }

    private fun addEnemy(packet: String) {
        var packet = packet
        if (this.player == null)
            return
        var guid = -1
        when (packet[2]) {
            '%' -> {
                packet = packet.substring(3)
                var P = World.world.getPlayerByName(packet)
                if (P == null) {
                    SocketManager.GAME_SEND_FD_PACKET(this.player!!, "Ef")
                    return
                }
                guid = P.getAccID()
                }
            '*' -> {
                packet = packet.substring(3)
                var C = World.world.getAccountByPseudo(packet)
                if (C == null) {
                    SocketManager.GAME_SEND_FD_PACKET(this.player!!, "Ef")
                    return
                }
                guid = C.id
                }
            else -> {
                packet = packet.substring(2)
                var Pr = World.world.getPlayerByName(packet)
                if (Pr == null || !Pr.isOnline()) {
                    SocketManager.GAME_SEND_FD_PACKET(this.player!!, "Ef")
                    return
                }
                guid = Pr.getAccount().id
            }
        }
        if (guid == -1 || guid == this.account!!.id) {
            SocketManager.GAME_SEND_FD_PACKET(this.player!!, "Ef")
            return
        }
        account!!.addEnemy(packet, guid)
    }

    private fun removeEnemy(packet: String) {
        var packet = packet
        if (this.player == null)
            return
        var guid = -1
        when (packet[2]) {
            '%' -> {
                packet = packet.substring(3)
                var P = World.world.getPlayerByName(packet)
                if (P == null) {
                    SocketManager.GAME_SEND_FD_PACKET(this.player!!, "Ef")
                    return
                }
                guid = P.getAccID()
                }
            '*' -> {
                packet = packet.substring(3)
                var C = World.world.getAccountByPseudo(packet)
                if (C == null) {
                    SocketManager.GAME_SEND_FD_PACKET(this.player!!, "Ef")
                    return
                }
                guid = C.id
                }
            else -> {
                packet = packet.substring(2)
                var Pr = World.world.getPlayerByName(packet)
                if (Pr == null || !Pr.isOnline()) {
                    SocketManager.GAME_SEND_FD_PACKET(this.player!!, "Ef")
                    return
                }
                guid = Pr.getAccount().id
            }
        }
        if (guid == -1 || !account!!.isEnemyWith(guid)) {
            SocketManager.GAME_SEND_FD_PACKET(this.player!!, "Ef")
            return
        }
        account!!.removeEnemy(guid)
    }

    /** Enemigo Paquete **/
    /**
     * JobOption Paquete *
     */
    private fun parseJobOption(packet: String) {
        when (packet[1]) {
            'O' -> {
                var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
                var pos = (infos[0]).toInt()
                var option = (infos[1]).toInt()
                var slots = (infos[2]).toInt()
                var SM = this.player!!.getJobByClientIndex(pos)
                if (SM == null)
                    return
                SM.setOptBinValue(option)
                SM.slotsPublic = slots
                SocketManager.GAME_SEND_JO_PACKET(this.player!!, SM)
            }
        }
    }

    /** Fin JobOption Paquete **/
    /**
     * House Código Paquete *
     */
    private fun parseHouseKodePacket(packet: String) {
        when (packet[1]) {
            'V' -> {
                World.world.getHouseManager().closeCode((this.player)!!)
            }
            'K' -> {
                sendKey(packet)
            }
        }
    }

    private fun sendKey(packet: String) {
        var packet = packet
        when (packet[2]) {
            '0' -> {
                packet = packet.substring(4)
                if (this.player!!.get_savestat() > 0) {
                    try {
                        var code = 0
                        code = (packet)!!.toInt()
                        if (code < 0)
                            return
                        if (this.player!!.get_capital() < code)
                            code = this.player!!.get_capital()
                        this.player!!.boostStatFixedCount(this.player!!.get_savestat(), code)
                    } catch (e: Exception) {
                        e.printStackTrace()
                    } finally {
                        this.player!!.set_savestat(0)
                        SocketManager.GAME_SEND_KODE(this.player!!, "V")
                    }
                } else if (this.player!!.getExchangeAction() != null && this.player!!.getExchangeAction().type == ExchangeAction.IN_TRUNK) {
                    Trunk.open(this.player!!, packet, false)
                } else {
                    if (this.player!!.getInHouse() != null)
                        this!!.player!!.getInHouse()!!.open(this!!.player!!, packet, false)
                }
            }
            '1' -> {
                if (this.player!!.getExchangeAction() != null && this.player!!.getExchangeAction().type == ExchangeAction.IN_TRUNK)
                    Trunk.lock(this.player!!, packet.substring(4))
                else
                    World.world.getHouseManager().lockIt(this.player!!, packet.substring(4))
            }
        }
    }

    /** Fin Housse Código Paquete **/
    /**
     * Objeto Paquete *
     */
    private fun parseObjectPacket(packet: String) {
        when (packet[1]) {
            'd' -> {
                destroyObject(packet)
            }
            'D' -> {
                dropObject(packet)
            }
            'M' -> {
                movementObject(packet)
            }
            'm' -> {
                MorphItemDiscard(packet, this.player)
            }
            'l' -> {
                LinkItem(packet, this.player)
            }
            'U' -> {
                useObject(packet)
            }
            'S' -> {
                quickSendObject(packet)
            }
            'x' -> {
                dissociateObvi(packet)
            }
            'f' -> {
                feedObvi(packet)
            }
            's' -> {
                setSkinObvi(packet)
            }
            'r' -> {
                // 1.43.7 : inventory shortcut bar (OrA<pos>;<objId>, OrM<oldPos>;<newPos>, OrR<pos>).
                inventoryShortcut(packet)
            }
        }
    }

    private fun inventoryShortcut(packet: String) {
        if (player == null || packet.length < 3 || packet.length > 80) return
        var sub = packet[2]
        var data = packet.substring(3)
        try {
            when (sub) {
                'A' -> {
                    // Client envoie OrA<position>;<objectGUID> (le GUID dans l'inventaire du joueur).
                    // L'echo doit être OrA<position>;<templateID>;<compressedEffects> car le client construit
                    // un InventoryShortcutItem(nGenericID=templateID, nPosition, sEffects=compressedEffects).
                    var parts = java.util.regex.Pattern.compile(";").split(data)
                    if (parts.size < 2) return
                    var position = (parts[0]).toInt()
                    var objectGuid = (parts[1]).toLong()
                    if (position < 1 || position > 30) return
                    if (objectGuid >= -10 && objectGuid <= -1) {
                        var setSlot = (-objectGuid - 1)
                        if (World.world.getSetByPersoIDandNB(player!!.getId(), (setSlot).toInt()) == null) return
                        player!!.getInventoryShortcuts().put(position, objectGuid)
                        Database.getStatics().playerData!!.updateInventoryShortcuts(player!!)
                        this.send("OrA" + position + ";" + objectGuid + ";QS")
                        return
                    }
                    var obj = this.player!!.getItems().get(objectGuid)
                    if (obj == null) return
                    var templateId = obj.getTemplate().getId()
                    var effects = obj.parseStatsString()
                    this.player!!.getInventoryShortcuts().put(position, objectGuid)
                    Database.getStatics().playerData!!.updateInventoryShortcuts(this.player!!)
                    this.send("OrA" + position + ";" + templateId + ";" + effects)
                }
                'M' -> {
                    // OrM<oldPos>;<newPos> → remove old, add new avec même objet
                    var parts = java.util.regex.Pattern.compile(";").split(data)
                    if (parts.size < 2) return
                    var oldPos = (parts[0]).toInt()
                    var newPos = (parts[1]).toInt()
                    if (oldPos < 1 || oldPos > 30 || newPos < 1 || newPos > 30 || oldPos == newPos) return
                    var objectGuid = this.player!!.getInventoryShortcuts().remove(oldPos)
                    if (objectGuid == null) return
                    this.player!!.getInventoryShortcuts().put(newPos, objectGuid)
                    Database.getStatics().playerData!!.updateInventoryShortcuts(this.player!!)
                    this.send("OrR" + oldPos)
                    if (objectGuid >= -10 && objectGuid <= -1) {
                        this.send("OrA" + newPos + ";" + objectGuid + ";QS")
                        return
                    }
                    var obj = this.player!!.getItems().get(objectGuid)
                    if (obj != null) {
                        this.send("OrA" + newPos + ";" + obj.getTemplate().getId() + ";" + obj.parseStatsString())
                    }
                }
                'R' -> {
                    // OrR<posición> → confirm with OrR<posición>
                    var position = (data).toInt()
                    if (position < 1 || position > 30) return
                    this.player!!.getInventoryShortcuts().remove(position)
                    Database.getStatics().playerData!!.updateInventoryShortcuts(this.player!!)
                    this.send("OrR" + position)
                }
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    private fun destroyObject(packet: String) {
        if(feature.frigost.quests.QuestPersonalItems.blockedPacket(this.player,packet)){this.player!!.sendMessage("Este objeto de Frigost es personal : se queda en tu mochila.");return;}

        var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
        try {
            var guid = (infos[0]).toLong()
            var qua = 1
            try {
                qua = (infos[1])!!.toInt()
            } catch (e: Exception) {
                e.printStackTrace()
            }
            var obj = this.player!!.getItems()[guid]
            if (obj == null || !this.player!!.hasItemGuid(guid) || qua <= 0 || this.player!!.getFight() != null || this.player!!.isAway()) {
                //SocketManager.GAME_SEND_DELETE_OBJECT_FAILED_PACKET(this)
                return
            }
            if (obj.getPosition() != Constant.ITEM_POS_NO_EQUIPED)
                return
            if (qua > obj!!.getQuantity())
                qua = obj.getQuantity()
            var newQua = obj.getQuantity() - qua
            if (newQua <= 0) {
                this.player!!.removeItem(guid)
                World.world.removeGameObject(guid)
                Database.getStatics().objectData!!.delete(guid)
                SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player!!, guid)
            } else {
                obj.setQuantity(newQua)
                SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player!!, obj)
            }
            SocketManager.GAME_SEND_STATS_PACKET(this.player!!)
            SocketManager.GAME_SEND_Ow_PACKET(this.player!!)
        } catch (e: Exception) {
            e.printStackTrace()
            SocketManager.GAME_SEND_DELETE_OBJECT_FAILED_PACKET(this)
        }
    
    }

    private fun dropObject(packet: String) {
        if(feature.frigost.quests.QuestPersonalItems.blockedPacket(this.player,packet)){this.player!!.sendMessage("Este objeto de Frigost es personal : se queda en tu mochila.");return;}

        if (this.player!!.getExchangeAction() != null) return
        var guid: Long = -1
        var qua = -1
        try {
            guid = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[0].toLong()
            qua = java.util.regex.Pattern.compile("\\|").split(packet)[1].toInt()
        } catch (e: Exception) {
            e!!.printStackTrace()
        }
        if (guid == -1.toLong() || qua <= 0 || (!this.player!!.hasItemGuid(guid))|| this.player!!.getFight() != null || this.player!!.isAway())
            return
        var obj = (this.player!!.getItems()[guid])!!
        if(obj.isAttach()) return
        var cellPosition = Constant.getNearestCellIdUnused(this.player!!)
        if (cellPosition < 0) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "1145")
            return
        }
        if (obj.getPosition() != Constant!!.ITEM_POS_NO_EQUIPED) {
            obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            SocketManager.GAME_SEND_OBJET_MOVE_PACKET(this.player!!, obj)
            if (obj!!.getPosition() == Constant.ITEM_POS_ARME || obj.getPosition() == Constant.ITEM_POS_COIFFE || obj.getPosition() == Constant.ITEM_POS_FAMILIER || obj.getPosition() == Constant.ITEM_POS_CAPE || obj.getPosition() == Constant.ITEM_POS_BOUCLIER || obj.getPosition() == Constant.ITEM_POS_NO_EQUIPED)
                SocketManager.GAME_SEND_ON_EQUIP_ITEM(this.player!!.getCurMap(), this.player!!)
        }
        if (qua >= obj.getQuantity()) {
            this.player!!.removeItem(guid)
            this.player!!.getCurMap().getCase(cellPosition)!!.addDroppedItem(obj)
            obj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player!!, guid)
        } else {
            obj.setQuantity(obj.getQuantity() - qua)
            var obj2 = GameObject.getCloneObjet(obj, qua)
            obj2.setPosition(Constant.ITEM_POS_NO_EQUIPED)
            this.player!!.getCurMap().getCase(cellPosition)!!.addDroppedItem(obj2)
            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player!!, obj)
        }
        if (Logging.USE_LOG)
            Logging.getInstance().write("Object", "Dropping : " + this.player!!.getName() + " ha tirado [" + obj.getTemplate().getId() + "@" + obj.getGuid() + ";" + qua + "]")
        SocketManager.GAME_SEND_Ow_PACKET(this.player!!)
        SocketManager.GAME_SEND_GDO_PACKET_TO_MAP(this.player!!.getCurMap(), '+', this.player!!.getCurMap().getCase(cellPosition)!!.getId(), obj.getTemplate().getId(), 0)
        SocketManager.GAME_SEND_STATS_PACKET(this.player!!)
    }

    @Synchronized
        private fun movementObject(packet: String) {
        if(feature.frigost.quests.QuestFollowers.blocksMovement(this.player,packet)){this.player!!.sendMessage("Este compañero te acompaña hasta el final de su escolta.");return;}

        var frigostTitleBefore = feature.frigost.quests.QuestEquipment.displayedTitle(this.player)
        try {

        if(feature.frigost.quests.QuestCosmetics.blocksMovement(this.player,packet))return
        if(Constant.isInGladiatorDonjon((player!!.getCurMap().getId()).toInt()) || player!!.getCurMap().getId().toInt() == 12277){
            player!!.sendMessage("Imposible modificar tu equipo en el Gladiatrool")
            return
        }

        var infos = java.util.regex.Pattern.compile("\\|").split(java.util.regex.Pattern.compile("" + (0x0A).toChar()).split(packet.substring(2))[0])
        try {
            var quantity = 1
            var position = (infos[1]).toInt()
            var id = (infos[0]).toLong()
            try {
                quantity = (infos[2]).toInt()
            } catch (ignored: Exception) {}

            var `object` = World.world.getGameObject(id)
            if (!this.player!!.hasItemGuid(id) || `object` == null)
                return
            if (this!!.player!!.getFight() != null)
                if (this.player!!.getFight().getState() > Constant.FIGHT_STATE_ACTIVE)
                    return

            if(this.player!!.deathMatch != null && this.player!!.getEquippedObjects().size == 1) {
                var bool = false
                for (clone in this.player!!.getEquippedObjects())
                    if(`object`.getGuid() == clone.getGuid())
                        bool = true
                if(bool) {
                    this.player!!.sendMessage("No puedes quitarte este objeto buscando un deathmatch.")
                    return
                }
            }

            /* Mascota subscribe **/
            if (position == Constant.ITEM_POS_FAMILIER && !this.player!!.isSubscribe()) {
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this, 'S')
                return
            }
            /* Fin mascota subscribe **/

            /* Feed mount **/
            if ((position == Constant.ITEM_POS_DRAGODINDE) && (this.player!!.getMount() != null)) {
                if (`object`.getTemplate().getType() == 41) {
                    if (`object`.getQuantity() > 0) {
                        if (quantity > `object`.getQuantity())
                            quantity = `object`.getQuantity()
                        if (`object`.getQuantity() - quantity > 0) {
                            var newQua = `object`.getQuantity() - quantity
                            `object`.setQuantity(newQua)
                            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player!!, `object`)
                        } else {
                            this.player!!.deleteItem(id)
                            World.world.removeGameObject(id)
                            SocketManager!!.SEND_OR_DELETE_ITEM(this, id)
                        }
                    }
                    this.player!!.getMount()!!.aumEnergy(5000 * quantity)
                    SocketManager.GAME_SEND_Re_PACKET(this.player!!, "+", this.player!!.getMount()!!)
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "0105")
                    return
                }
                SocketManager.GAME_SEND_Im_PACKET(this.player!!, "190")
                return
            }
            /* Fin feed mount **/

            /* Feed mascota **/
            if (position == Constant.ITEM_POS_FAMILIER && `object`.getTemplate().getType() != Constant.ITEM_TYPE_FAMILIER && this.player!!.getObjetByPos(position) != null) {
                var pets = this.player!!.getObjetByPos(position)
                var p = World.world.getPets(pets!!.getTemplate().getId())
                if (p == null)
                    return
                if (p.epo == `object`.getTemplate().getId()) {
                    var pet = World.world.getPetsEntry(pets.getGuid())
                    if (pet != null && p.epo == `object`.getTemplate().getId())
                        pet.giveEpo(this.player!!)
                    return
                }
                if (`object`.getTemplate().getId() != 2239 && !p.canEat(`object`.getTemplate().getId(), `object`.getTemplate().getType(), -1)) {
                    SocketManager.GAME_SEND_Im_PACKET(this.player!!, "153")
                    return
                }

                var min = 0
                var max = 0
                try {
                    min = java.util.regex.Pattern.compile(",").split(p.gap)[0].toInt()
                    max = java.util.regex.Pattern.compile(",").split(p.gap)[1].toInt()
                } catch (e: Exception) {
                    // ok
                }

                var MyPets = World.world.getPetsEntry(pets.getGuid())
                if (MyPets == null)
                    return
                if (p.type == 2 || p.type == 3 || `object`.getTemplate().getId() == 2239) {
                    if (`object`.getQuantity() - 1 > 0) {//Si queda
                        `object`!!.setQuantity(`object`.getQuantity() - 1)
                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player!!, `object`)
                    } else {
                        World.world.removeGameObject(`object`.getGuid())
                        this.player!!.removeItem(`object`.getGuid())
                        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player!!, `object`.getGuid())
                    }

                    if (`object`.getTemplate().getId() == 2239)
                        MyPets.restoreLife(this.player!!)
                    else
                        MyPets.eat(this.player!!, min, max, p!!.statsIdByEat(`object`.getTemplate().getId(), `object`.getTemplate().getType(), -1), `object`)
                    SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(this.player!!, pets)
                    SocketManager!!.GAME_SEND_Ow_PACKET(this.player!!)
                    this.player!!.refreshStats()
                    SocketManager.GAME_SEND_ON_EQUIP_ITEM(this.player!!.getCurMap(), this.player!!)
                    SocketManager.GAME_SEND_STATS_PACKET(this.player!!)
                    if (this.player!!.getParty() != null)
                        SocketManager.GAME_SEND_PM_MOD_PACKET_TO_GROUP(this.player!!.getParty()!!, this.player!!)
                }
                return
                /* Fin feed mascota **/
            } else {
                var template = `object`.getTemplate()
                var set = template.getPanoId()
                // TODO : demasiado raro la de poner en duro los verifs de stats itemsClasse
                if (set >= 81 && set <= 92 && position != Constant.ITEM_POS_NO_EQUIPED) {
                    var stats = java.util.regex.Pattern.compile(",").split(template.getStrTemplate())
                    for (stat in stats) {
                        var split = java.util.regex.Pattern.compile("#").split(stat)
                        var effect = split[0].toInt(16)
                        var spell = (split[1].toInt(16))!!
                        var value = split[3].toInt(16)
                        if(effect == 289 || effect == 282 || effect == 288)
                            value = 1
                        SocketManager.SEND_SB_SPELL_BOOST(this.player!!,(effect).toString()+ ";" + spell + ";" + value)
                        this.player!!.addObjectClassSpell(spell, effect, value)
                    }

                }
                // TODO : demasiado raro la de poner en duro los verifs de stats itemsClasse
                if((template.getId() == 8992 || template.getId() == 8993) && position != Constant.ITEM_POS_NO_EQUIPED) {
                    var stats = java.util.regex.Pattern.compile(",").split(template.getStrTemplate())
                    for (stat in stats) {
                        var split = java.util.regex.Pattern.compile("#").split(stat)
                        var effect = (split[0].toInt(16))!!
                        var spell = split[1].toInt(16)
                        var value = split[3].toInt(16)
                        if (effect == 285) {
                            SocketManager.SEND_SB_SPELL_BOOST(this.player!!,(effect).toString()+ ";" + spell + ";" + value)
                            this.player!!.addObjectClassSpell(spell, effect, value)
                        }
                    }
                }
                // TODO : demasiado raro la de poner en duro los verifs de stats itemsClasse
                if (set >= 81 && set <= 92 && position == Constant.ITEM_POS_NO_EQUIPED) {
                    var stats = java.util.regex.Pattern.compile(",").split(template.getStrTemplate())
                    for (stat in stats) {
                        var split = java.util.regex.Pattern.compile("#").split(stat)
                        var effect = split[0].toInt(16)
                        var spell = split[1].toInt(16)
                        SocketManager.SEND_SB_SPELL_BOOST(this.player!!,(effect).toString()+ ";" + spell + ";0")
                        this.player!!.removeObjectClassSpell(split[1].toInt(16))
                    }
                }

                // TODO : Inútil je piensa a terme
                if (!Constant.isValidPlaceForItem(`object`!!.getTemplate(), position) && position != Constant.ITEM_POS_NO_EQUIPED && `object`.getTemplate().getType() != 113)
                    return

                if (!`object`.getTemplate().getConditions()!!.equals("", ignoreCase = true) && !common.ConditionParser.validConditions(this.player, `object`!!.getTemplate().getConditions())) {
                    SocketManager!!.GAME_SEND_Im_PACKET(this.player!!, "119|44;"+ `object`.getTemplate().getId()) // si le this.player ne v?rifie pas les conditions diverses
                    return
                }
                if ((position == Constant.ITEM_POS_BOUCLIER && this.player!!.getObjetByPos(Constant.ITEM_POS_ARME) != null) || (position == Constant.ITEM_POS_ARME && this.player!!.getObjetByPos(Constant.ITEM_POS_BOUCLIER) != null)) {
                    if (this.player!!.getObjetByPos(Constant.ITEM_POS_ARME) != null) {
                        if (this.player!!.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().isTwoHanded() && !(ArrayUtils.contains(Constant.SHIELD_HANDLING_EXCEPTIONS ,`object`.getTemplate().getId()) ) ) {
                            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "119|44;"+ `object`.getTemplate().getId() ) // si le this.player ne v?rifie pas les conditions diverses
                            this.player!!.sendMessage("No puedes equipar un escudo cuando tienes un 'arma a dos manos' equipada")
                            return
                        }
                    }
                    else {
                        if ( `object`.getTemplate().isTwoHanded() && !(ArrayUtils.contains(Constant.SHIELD_HANDLING_EXCEPTIONS ,this.player!!.getObjetByPos(Constant.ITEM_POS_BOUCLIER)!!.getTemplate().getId()) )) {
                            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "119|44;" + `object`.getTemplate().getId()) // si le this.player ne v?rifie pas les conditions diverses
                            this.player!!.sendMessage("No puedes equipar un 'arma a dos manos' cuando tienes un escudo equipado")
                            return
                        }
                    }

                }

                if (`object`.getTemplate().getLevel() > this.player!!.getLevel()) {// si le this.player n'a pas le level
                    SocketManager!!.GAME_SEND_OAEL_PACKET(this)
                    return
                }

                var exObj = this.player!!.getObjetByPos2(position)
                // Un objeto de panoplia o un Dofus idéntico no puede ser presente sobria un otro emplazamiento.
                // El objeto ya presente sobria el emplazamiento objetivo es no obstante excluido a fin de autorizar su reemplazo atomique.
                if (position != Constant.ITEM_POS_NO_EQUIPED && (`object`.getTemplate().getPanoId() != -1 || `object`.getTemplate().getType() == Constant.ITEM_TYPE_DOFUS) && this.player!!.hasEquipedExcept(`object`.getTemplate().getId(),if (exObj == null) -1L else exObj.getGuid()))
                    return

                // FIN DE VERIFS
                var objGUID = `object`.getTemplate().getId()
                // CÓDIGO OBVI
                if (`object`.getTemplate().getType() == 113) {
                    if (exObj == null) {// si se posición el obvi sobria un emplazamiento vacío
                        SocketManager.send(this.player!!, "Im1161")
                        return
                    }
                    if (exObj.getObvijevanPos() != 0) {// si hay d?j? un obvi
                        SocketManager.GAME_SEND_BN(this.player!!)
                        return
                    }
                    if (exObj.getTxtStat().containsKey(Constant.APPARAT_ITEM))
                    {
                        SocketManager.GAME_SEND_MESSAGE(this.player!!, "No puedes equipar un objeto vivo sobre un item Mimibiotado.")
                        return
                    }
                    exObj.setObvijevanPos(`object`.getObvijevanPos()) // El objeto que ?tait en posición a ahora un obvi
                    Database.getStatics().obvejivanData!!.add(`object`, exObj)
                    this.player!!.removeItem(`object`.getGuid(), 1, false, false) // se enl?ve el existance de el obvi en lui-m?me
                    SocketManager.send(this.player!!, "OR" + `object`.getGuid()) // se el pr?cise al cliente.
                    Database.getStatics().objectData!!.delete(`object`.getGuid())
                    var cibleNewStats = StringBuilder()
                    cibleNewStats.append(`object`.parseStatsStringSansUserObvi()).append(",").append(exObj.parseStatsStringSansUserObvi())
                    cibleNewStats.append(",3ca#").append(java.lang.Integer.toHexString(objGUID)).append("#0#").append(java.lang.Integer.toHexString(objGUID))
                    exObj!!.clearStats()
                    exObj.parseStringToStats(cibleNewStats.toString(), true)
                    //exObj.refreshStatsObjet(`object`.parseStatsStringSansUserObvi() + ",3ca#" + java.lang.Integer.toHexString(objGUID) + "#0#0#0d0+" + objGUID)
                    SocketManager.send(this.player!!, exObj.obvijevanOCO_Packet(position))
                    SocketManager.GAME_SEND_ON_EQUIP_ITEM(this.player!!.getCurMap(), this.player!!) // Si el obvi ?tait capa o cofia : paquete al cliente
                    // Se había varios objetos
                    if (`object`.getQuantity() > 1) {
                        if (quantity > `object`.getQuantity())
                            quantity = `object`.getQuantity()
                        if (`object`!!.getQuantity() - quantity > 0)//Si queda
                        {
                            var newItemQua = `object`.getQuantity() - quantity
                            var newItem = GameObject.getCloneObjet(`object`, newItemQua)
                            this.player!!.addObjet(newItem, false)
                            World.world.addGameObject(newItem, true)
                            `object`.setQuantity(quantity)
                            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player!!, `object`)
                        }
                    } else {
                        World.world.removeGameObject(`object`.getGuid())
                    }
                    Database.getStatics().playerData!!.update(this.player!!)
                    return // se se arr?te l? para el obvi
                } // FIN DEL CÓDIGO OBVI

                if (exObj != null)//Se había d?ja un objeto sobria esta posición se d?s?quipe
                {
                    var obj2: GameObject? = null
                    var exObjTpl = exObj!!.getTemplate()
                    var idSetExObj = (exObj.getTemplate().getPanoId())!!
                    obj2 = this.player!!.getSimilarInventoryItem(exObj, exObj.getGuid(), `object`.getGuid())
                    if (obj2 != null)//Se el poss?de ya
                    {
                        obj2.setQuantity(obj2.getQuantity() + exObj.getQuantity())
                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player!!, obj2)
                        World.world.removeGameObject(exObj.getGuid())
                        this.player!!.removeItem(exObj.getGuid())
                        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player!!, exObj.getGuid())
                    } else
                    //Se  el poss?de no
                    {
                        exObj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                        if ((idSetExObj >= 81 && idSetExObj <= 92) || (idSetExObj >= 201 && idSetExObj <= 212)) {
                            var stats = java.util.regex.Pattern.compile(",").split(exObjTpl.getStrTemplate())
                            for (stat in stats) {
                                var `val` = java.util.regex.Pattern.compile("#").split(stat)
                                var modifi =(`val`[0].toInt(16)).toString()+ ";" + `val`[1].toInt(16) + ";0"
                                SocketManager.SEND_SB_SPELL_BOOST(this.player!!, modifi)
                                this.player!!.removeObjectClassSpell(`val`[1].toInt(16))
                            }

                        }
                        SocketManager.GAME_SEND_OBJET_MOVE_PACKET(this.player!!, exObj)
                    }
                    if ((this.player!!.getObjetByPos(Constant.ITEM_POS_ARME))== null)
                        SocketManager.GAME_SEND_OT_PACKET(this, -1)
                    //Si objeto de panoplia
                    if (exObj.getTemplate().getPanoId() > 0)
                        SocketManager.GAME_SEND_OS_PACKET(this.player!!, exObj.getTemplate().getPanoId())
                }

                // El reemplazo debe terminar la acción demandee en equipant el nouvel objeto
                // apres avoir replace l'ancien dans l'inventaire!!.
                {
                    var obj2: GameObject? = null
                    //Se a un objeto similar
                    if (position == Constant.ITEM_POS_NO_EQUIPED && (this.player!!.getSimilarInventoryItem(`object`, `object`.getGuid()).also { obj2 = it }) != null) {
                        if (quantity > `object`.getQuantity())
                            quantity = `object`.getQuantity()
                        obj2!!.setQuantity(obj2!!.getQuantity() + quantity)
                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player!!, obj2)
                        if (`object`.getQuantity() - quantity > 0)//Si queda
                        {
                            `object`.setQuantity(`object`.getQuantity() - quantity)
                            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player!!, `object`)
                        } else
                        //Sinon on supprime!!
                        {
                            World.world.removeGameObject(`object`.getGuid())
                            this.player!!.removeItem(`object`.getGuid())
                            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player!!, `object`.getGuid())
                        }
                    } else
                    //No de objetos similares
                    {
                        if (`object`.getPosition() > Constant.ITEM_POS_DRAGODINDE) {
                            var oldPos = `object`.getPosition()
                            `object`.setPosition(position)
                            SocketManager.GAME_SEND_OBJET_MOVE_PACKET(this.player!!, `object`)
                            if (`object`.getQuantity() > 1) {
                                if (quantity > `object`.getQuantity())
                                    quantity = `object`.getQuantity()
                                if (`object`.getQuantity() - quantity > 0) {//Si queda
                                    var newItem = GameObject.getCloneObjet(`object`, `object`.getQuantity()
                                            - quantity)
                                    newItem.setPosition(oldPos)
                                    `object`.setQuantity(quantity)
                                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player!!, `object`)
                                    if (this.player!!.addObjet(newItem, false))
                                        World.world.addGameObject(newItem, true)
                                }
                            }
                        } else {
                            `object`.setPosition(position)
                            SocketManager.GAME_SEND_OBJET_MOVE_PACKET(this.player!!, `object`)
                            if (`object`.getQuantity() > 1) {
                                if (quantity > `object`.getQuantity())
                                    quantity = `object`.getQuantity()
                                if (`object`.getQuantity() - quantity > 0) {//Si queda
                                    var newItemQua = `object`.getQuantity() - quantity
                                    var newItem = GameObject.getCloneObjet(`object`, newItemQua)
                                    if (this.player!!.addObjet(newItem, false))
                                        World.world.addGameObject(newItem, true)
                                    `object`.setQuantity(quantity)
                                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(this.player!!, `object`)
                                }
                            }
                        }
                    }
                }
                if (position == Constant.ITEM_POS_ARME) {
                    when (`object`!!.getTemplate().getId())
                    //Incarnation
                    {
                        9544 -> {
                            this.player!!.setFullMorph(1, false, false)
                        }
                        9545 -> {
                            this.player!!.setFullMorph(5, false, false)
                        }
                        9546 -> {
                            this.player!!.setFullMorph(4, false, false)
                        }
                        9547 -> {
                            this.player!!.setFullMorph(3, false, false)
                        }
                        9548 -> {
                            this.player!!.setFullMorph(2, false, false)
                        }
                        10125 -> {
                            this.player!!.setFullMorph(7, false, false)
                        }
                        10126 -> {
                            this.player!!.setFullMorph(6, false, false)
                        }
                        10127 -> {
                            this.player!!.setFullMorph(8, false, false)
                        }
                        10133 -> {
                            this.player!!.setFullMorph(9, false, false)
                        }
                    }
                } else {// Tourmenteur ; on d?morphe
                    if (Constant.isIncarnationWeapon(`object`.getTemplate().getId()))
                        this.player!!.unsetFullMorph()
                }

                if (`object`.getTemplate()!!.getId() == 2157) {
                    if (position == Constant.ITEM_POS_COIFFE){
                        this.player!!.setGfxId(if (this.player!!.getSexe() == 1) 8009 else 8006)
                        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.player!!.getCurMap(), (this.player!!.getId()).toLong())
                        SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(this.player!!.getCurMap(), this!!.player!!)
                        SocketManager.GAME_SEND_MESSAGE(this!!.player!!, "Has sido transformado en mercenario.")
                    } else if (position == Constant.ITEM_POS_NO_EQUIPED){
                        this.player!!.setGfxId(ModernClassRegistry.getPlayerGfxId(this.player!!.getClasse(), this.player!!.getSexe()))
                        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.player!!.getCurMap(), (this.player!!.getId()).toLong())
                        SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(this!!.player!!.getCurMap(), this.player!!)
                        SocketManager.GAME_SEND_MESSAGE(this!!.player!!, "Ya no eres mercenario.")
                    }
                }
                if (`object`.getTemplate().getId() != 2157 && this.player!!.isMorphMercenaire() && position == Constant.ITEM_POS_COIFFE) {
                    this.player!!.setGfxId(ModernClassRegistry.getPlayerGfxId(this.player!!.getClasse(), this.player!!.getSexe()))
                    SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.player!!.getCurMap(), (this.player!!.getId()).toLong())
                    SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(this.player!!.getCurMap(), this.player!!)
                    SocketManager.GAME_SEND_MESSAGE(this.player!!, "Ya no eres mercenario.")
                }

                this.player!!.refreshStats()
                SocketManager.GAME_SEND_STATS_PACKET(this.player!!)
                if (this.player!!.getParty() != null)
                    SocketManager.GAME_SEND_PM_MOD_PACKET_TO_GROUP(this!!.player!!.getParty()!!, this.player!!)
                if (position == Constant.ITEM_POS_ARME || position == Constant.ITEM_POS_COIFFE || position == Constant.ITEM_POS_FAMILIER || position == Constant.ITEM_POS_CAPE || position == Constant.ITEM_POS_BOUCLIER || position == Constant.ITEM_POS_NO_EQUIPED)
                    SocketManager.GAME_SEND_ON_EQUIP_ITEM(this.player!!.getCurMap(), this.player!!)
                //Si mascota
                if (position == Constant.ITEM_POS_FAMILIER && this.player!!.isOnMount())
                    this.player!!.toogleOnMount()
                //Verif para los thisils de m?tier
                if (position == Constant.ITEM_POS_NO_EQUIPED && this.player!!.getObjetByPos(Constant.ITEM_POS_ARME) == null)
                    SocketManager.GAME_SEND_OT_PACKET(this, -1)
                if (position == Constant.ITEM_POS_ARME!! && this.player!!.getObjetByPos(Constant.ITEM_POS_ARME) != null)
                    this.player!!.getMetiers().entries.stream().filter { e -> e.value.template.isValidTool(this.player!!.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().id) }.forEach { e -> SocketManager.GAME_SEND_OT_PACKET(this, e.value.template.id) }
                //Si objet de panoplie!!
                if (`object`.getTemplate().getPanoId() > 0)
                    SocketManager.GAME_SEND_OS_PACKET(this.player!!, `object`.getTemplate().getPanoId())
                if (this.player!!.getFight() != null)
                    SocketManager.GAME_SEND_ON_EQUIP_ITEM_FIGHT(this.player!!, this.player!!.getFight().getFighterByPerso(this.player!!)!!, this.player!!.getFight())
            }

            // Arranque crafteo secure muestra/oculta
            if (position == Constant.ITEM_POS_ARME || (position == Constant.ITEM_POS_NO_EQUIPED && `object`.getTemplate().getPACost() > 0)) {
                this.player!!.refreshCraftSecure(true)
            }
            // Fin crafteo secure muestra/oculta
            if(this.player!!.getFight() != null) {
                var target = (this.player!!.getFight().getFighterByPerso(this.player!!))!!
                this.player!!.getFight().getFighters(7).stream().filter { fighter -> fighter != null && fighter.getPlayer() != null }.forEach { fighter -> fighter.getPlayer()!!.send(this.player!!.getCurMap().getFighterGMPacket(this.player!!)) }
                target.setPdv(this.player!!.getCurPdv())
                target!!.setPdvMax(this.player!!.getMaxPdv())
                SocketManager.GAME_SEND_STATS_PACKET(this.player!!)
            }

            this.player!!.verifEquiped()
            Database.getStatics().playerData!!.update(this.player!!)
        } catch (e: Exception) {
            e.printStackTrace()
            SocketManager.GAME_SEND_DELETE_OBJECT_FAILED_PACKET(this)
        }
    
            } finally {
            if(this.player!=null&&this.player!!.getFight()==null&&this.player!!.getCurMap()!=null&&frigostTitleBefore!=feature.frigost.quests.QuestEquipment.displayedTitle(this.player))
                common.SocketManager.GAME_SEND_ALTER_GM_PACKET(this.player!!.getCurMap(),this.player!!)
        }

    
    }

    fun useFragment(ItemGUID: Int) {
        var Packet = "OU"+ItemGUID+""
        useObject(Packet)
    }

    private fun quickSendObject(packet: String) {
        if(Constant.isInGladiatorDonjon((player!!.getCurMap().getId()).toInt()) || player!!.getCurMap().getId().toInt() == 12277){
            player!!.sendMessage("Imposible transferir un objeto al Gladiatrool")
            return
        }

        if(!player!!.isOnline())
            return

        var guid = -1L
        var targetGuid = -1
        var quantity = 1
        try {
            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
            guid = (infos[0]).toLong()
            try {
                quantity = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }
            try {
                targetGuid = (infos[2]).toInt()
            } catch (e: Exception) {
                // ok
            }


            var toSend = World.world.getGameObject(guid)
            var receiver = World.world.getPlayer(targetGuid)
            if(!this.player!!.getParty()!!.getPlayers().contains(receiver)){
                this!!.player!!.sendMessage(receiver!!.getName()+ " no forma parte de tu grupo")
                return
            }

            if(!player!!.getAccount().currentIp.toString().equals(receiver!!.getAccount().currentIp.toString(), ignoreCase = true)){
                this.player!!.sendMessage(receiver!!.getName()+ " no está conectado con la misma IP")
                return
            }

            if(toSend!=null && toSend.getQuantity() >= quantity && receiver != null && receiver.isOnline()) {
                if(toSend.getPosition() == -1)
                    this.sendObject(toSend,quantity,receiver)
                else
                    return
            }
            else{
                return
            }

            SocketManager.GAME_SEND_Im_PACKET(player!!, "022;" + quantity + "~" + toSend.getTemplate().getId())
            if(receiver != null && receiver.isOnline())
                SocketManager.GAME_SEND_Im_PACKET(receiver, "021;" + quantity + "~" + toSend.getTemplate().getId())
        } catch (e: Exception) {
            e.printStackTrace()
            return
        }
    }

    fun sendObject(`object`: GameObject, Quantity: Int, player: Player) {
        if(`object` == null) return
        if ((`object`.getQuantity() - Quantity) < 1) {
            this.player!!.removeItem(`object`.getGuid())
            var qty = `object`.getQuantity()
            SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(this.player!!, `object`.getGuid())
            if (!player!!.addObjet(`object`, true)) World.world.removeGameObject(`object`.getGuid())
        } else {
            `object`.setQuantity(`object`.getQuantity() - Quantity)
            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET((this.player)!!, `object`)
            var newObj = GameObject.getCloneObjet(`object`, Quantity)
            if (player!!.addObjet(newObj, true)) World.world.addGameObject(newObj, true)
        }
    }

    private fun useObject(packet: String) {
        if(Constant.isInGladiatorDonjon((player!!.getCurMap().getId()).toInt()) || player!!.getCurMap().getId().toInt() == 12277){
            player!!.sendMessage("Imposible usar un objeto en el Gladiatrool")
            return
        }
        var guid = -1L
        var targetGuid = -1
        var cellID = -1
        var target: Player? = null
        var quantity = 1
        try {
            var infos = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))
            guid = (infos[0]).toLong()
            try {
                targetGuid = (infos[1]).toInt()
            } catch (e: Exception) {
                // ok
            }
            try {
                cellID = (infos[2]).toShort().toInt()
            } catch (e: Exception) {
                // ok
            }
            try {
                quantity = if (infos.size > 3) (infos[3]).toInt() else 1
            } catch (e: Exception) {
                // ok
            }
        } catch (e: Exception) {
            e.printStackTrace()
            return
        }
        //Si el jugador no ha el objeto
        if (World.world.getPlayer(targetGuid) != null)
            target = World.world.getPlayer(targetGuid)
        if (!this.player!!.hasItemGuid(guid) || this.player!!.isAway())
            return
        if (target != null && target.isAway())
            return
        var obj = this.player!!.getItems()[guid]
        if (obj == null)
            return
        var T = obj.getTemplate()
        if (T.getLevel() > this.player!!.getLevel() || (!obj.getTemplate().getConditions().equals("", ignoreCase = true) && !common.ConditionParser.validConditions(this.player, obj.getTemplate().getConditions()))) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "119|43")
            return
        }

        if(feature.frigost.quests.FrigostQuestRuntime.useCompanion(this.player!!,obj,target,quantity))return
        if (feature.frigost.quests.QuestCosmetics.use(this.player!!, obj, target, quantity)) return
        if(feature.frigost.quests.QuestBooks.use(this.player,obj,target))return
        if(feature.frigost.quests.QuestFoods.use(this.player,obj,target,cellID,quantity))return
        if(feature.frigost.quests.QuestTravels.use(this.player,obj,target,quantity))return
        T.applyAction(this.player!!, target, guid, (cellID).toShort(),quantity)
        if (T.getType() == Constant.ITEM_TYPE_PAIN || T!!.getType() == Constant!!.ITEM_TYPE_VIANDE_COMESTIBLE) {
            if (target != null)
                SocketManager.GAME_SEND_eUK_PACKET_TO_MAP(target.getCurMap(), (target.getId()).toLong(), 17)
            else
                SocketManager.GAME_SEND_eUK_PACKET_TO_MAP(this.player!!.getCurMap(), (this.player!!.getId()).toLong(), 17)
        } else if (T.getType() == Constant!!.ITEM_TYPE_BIERE) {
            if (target != null)
                SocketManager.GAME_SEND_eUK_PACKET_TO_MAP(target.getCurMap(), (target.getId()).toLong(), 18)
            else
                SocketManager.GAME_SEND_eUK_PACKET_TO_MAP(this.player!!.getCurMap(), (this.player!!.getId()).toLong(), 18)
        }
    }

    private fun dissociateObvi(packet: String) {
        var guid = -1L
        var pos = -1
        try {
            guid = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[0].toLong()
            pos = java.util.regex.Pattern.compile("\\|").split(packet)[1].toInt()
        } catch (e: Exception) {
            e.printStackTrace()
            return
        }
        if ((guid == -1L) || (!this.player!!.hasItemGuid(guid)))
            return
        var obj = this.player!!.getItems()[guid]
        var idOBVI = Database.getStatics().obvejivanData!!.getAndDelete((obj)!!, true)
        if (idOBVI == -1) {
            when ((obj!!.getTemplate().getType()).toInt()) {
                1 -> {
                    idOBVI = 9255
                }
                9 -> {
                    idOBVI = 9256
                }
                16 -> {
                    idOBVI = 9234
                }
                17 -> {
                    idOBVI = 9233
                }
                else -> {
                    SocketManager.GAME_SEND_MESSAGE(this.player!!, "Error de obvijevan número: 4. Avisanos si el problema es grave.", "000000")
                    return
                }
            }
        }
        var t = (World.world.getObjTemplate(idOBVI))!!
        var obV = t.createNewItem(1, true,0)
        var obviStats = obj!!.getObvijevanStatsOnly()
        if (obviStats.equals("")) {
            SocketManager.GAME_SEND_MESSAGE(this.player!!, "Error de obvijevan número: 3. Avisanos si el problema es grave.", "000000")
            return
        }
        obV!!.clearStats()
        obV!!.refreshStatsObjet(obviStats)
        if (this.player!!.addObjet(obV, true))
            World.world.addGameObject(obV, true)
        obj!!.removeAllObvijevanStats()
        SocketManager.send(this.player!!, obj!!.obvijevanOCO_Packet(pos))
        SocketManager.GAME_SEND_ON_EQUIP_ITEM(this.player!!.getCurMap(), this.player!!)
        Database.getStatics().playerData!!.update(this.player!!)
    }

    private fun feedObvi(packet: String) {
        var guid = -1L
        var pos = -1
        var victime = -1L
        try {
            guid = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[0].toLong()
            pos = java.util.regex.Pattern.compile("\\|").split(packet)[1].toInt()
            victime = java.util.regex.Pattern.compile("\\|").split(packet)[2].toLong()
        } catch (e: Exception) {
            e!!.printStackTrace()
            return
        }

        if (guid == -1L || victime == -1L || guid == victime || !this.player!!.hasItemGuid(guid) || !this.player!!.hasItemGuid(victime)) {
            return
        }

        var obj = this.player!!.getItems()[guid]
        var objVictime = this.player!!.getItems().get(victime)
        if (obj == null || objVictime == null) {
            return
        }

        // La nourriture no es consommée que después validación effective de la progression.
        if (!obj.obvijevanNourir(objVictime)) {
            SocketManager.GAME_SEND_MESSAGE(this.player!!, "Este objeto no puede hacer progresar a este objeto vivo.")
            return
        }

        var oldQuantity = objVictime.getQuantity()
        this.player!!.removeItem(objVictime.getGuid(), 1, true, true)
        if (oldQuantity <= 1){
            Database.getStatics().objectData!!.delete(objVictime.getGuid())
        }

        SocketManager.send(this.player!!, obj.obvijevanOCO_Packet(pos))
        Database.getStatics().playerData!!.update(this.player!!)
    }

    private fun setSkinObvi(packet: String) {
        var guid = -1L
        var pos = -1
        var `val` = -1
        try {
            if(packet==null||packet.length>64||!packet.matches(Regex("Os[0-9]{1,19}\\|(?:-1|[0-9]{1,3})\\|[0-9]{1,2}")))return
            var fields =java.util.regex.Pattern.compile("\\|").split(packet.substring(2), -1)
            guid = (fields[0]).toLong()
            pos = (fields[1]).toInt()
            `val` = (fields[2]).toInt()
        } catch (e: NumberFormatException) {
            return
        }
        if (guid <= 0 || this.player == null || !this.player!!.hasItemGuid(guid))
            return
        var obj = World.world.getGameObject(guid)
        if(obj==null||obj.getPosition()!=pos)return
        if ((`val` >= 21) || (`val` <= 0))
            return
        obj.setObvijevanLook(`val`)
        obj.obvijevanChangeStat(972, `val`)
        SocketManager.send(this.player!!, obj.obvijevanOCO_Packet(pos))
        if (pos != -1)
            SocketManager.GAME_SEND_ON_EQUIP_ITEM(this.player!!.getCurMap(), this.player!!)
    }

    /** Fin Objeto Paquete **/
    /**
     * Grupo Paquete *
     */
    private fun parseGroupPacket(packet: String) {
        when (packet[1]) {
            'A' -> {
                acceptInvitation()
            }
            'F' -> {
                followMember(packet)
            }
            'G' -> {
                followAllMember(packet)
            }
            'I' -> {
                inviteParty(packet)
            }
            'R' -> {
                refuseInvitation()
            }
            'V' -> {
                leaveParty(packet)
            }
            'W' -> {
                whereIsParty()
            }
        }
    }

    private fun acceptInvitation() {
        if (this.player == null || this.player!!.getInvitation() == 0)
            return

        var target = World.world.getPlayer(this.player!!.getInvitation())
        if (target == null)
            return

        var party = target.getParty()
        if (party == null) {
            party = Party(target, this.player!!)
            SocketManager.GAME_SEND_GROUP_CREATE(this, party)
            SocketManager.GAME_SEND_PL_PACKET(this, party)
            SocketManager.GAME_SEND_GROUP_CREATE(target.getGameClient(), party)
            SocketManager.GAME_SEND_PL_PACKET(target.getGameClient(), party)
            target.setParty(party)
            SocketManager.GAME_SEND_ALL_PM_ADD_PACKET(target.getGameClient(), party)
        } else {
            SocketManager.GAME_SEND_GROUP_CREATE(this, party)
            SocketManager.GAME_SEND_PL_PACKET(this, party)
            SocketManager.GAME_SEND_PM_ADD_PACKET_TO_GROUP(party, this.player!!)
            party.addPlayer(this.player!!)
        }

        this.player!!.setParty(party)
        SocketManager.GAME_SEND_ALL_PM_ADD_PACKET(this, party)
        SocketManager!!.GAME_SEND_PR_PACKET(target)
    }

    private fun followMember(packet: String) {
        var g = this.player!!.getParty()
        if (g == null)
            return
        var pGuid = -1
        try {
            pGuid = (packet.substring(3)).toInt()
        } catch (e: NumberFormatException) {
            e.printStackTrace()
            return
        }
        if (pGuid == -1)
            return
        var P = World.world.getPlayer(pGuid)
        if (P == null || !P!!.isOnline())
            return
        if (packet[2] == '+')//Suivre!!
        {
            if (this!!.player!!.follow != null)
                this.player!!.follow!!.follower.remove(this.player!!.getId())
            SocketManager!!.GAME_SEND_FLAG_PACKET(this.player!!, P)
            SocketManager.GAME_SEND_PF(this.player!!, "+" + P.getId())
            this.player!!.follow = P
            P.follower.put(this.player!!.getId(), this.player!!)
            P.send("Im052;" + this.player!!.getName())
        } else if (packet[2] == '-')//Ya no e seguir
        {
            SocketManager!!.GAME_SEND_DELETE_FLAG_PACKET(this.player!!)
            SocketManager.GAME_SEND_PF(this.player!!, "-")
            this.player!!.follow = null
            P.follower.remove(this.player!!.getId())
            P.send("Im053;" + this.player!!.getName())
        }
    }

    private fun followAllMember(packet: String) {
        var g2 = this.player!!.getParty()
        if (g2 == null)
            return
        var pGuid2 = -1
        try {
            pGuid2 = (packet.substring(3)).toInt()
        } catch (e: NumberFormatException) {
            e.printStackTrace()
            return
        }

        if (pGuid2 == -1)
            return
        var P2 = World.world.getPlayer(pGuid2)
        if (P2 == null || !P2.isOnline())
            return
        if (packet[2] == '+')//Seguir
        {
            for (T in g2!!.getPlayers()) {
                if (T.getId() == P2.getId())
                    continue
                if (T.follow != null)
                    T.follow!!.follower.remove(this.player!!.getId())
                SocketManager.GAME_SEND_FLAG_PACKET(T, P2)
                SocketManager.GAME_SEND_PF(T, "+" + P2.getId())
                T.follow = P2
                P2.follower.put(T.getId(), T)
                P2.send("Im0178")
            }
        } else if (packet[2] == '-')//Ya no e seguir
        {
            for (T in g2.getPlayers()) {
                if (T.getId() == P2.getId())
                    continue
                SocketManager.GAME_SEND_DELETE_FLAG_PACKET(T)
                SocketManager.GAME_SEND_PF(T, "-")
                T.follow = null
                P2.follower.remove(T.getId())
                P2.send("Im053;" + T.getName())
            }
        }
    }

    private fun inviteParty(packet: String) {
        if (this.player == null)
            return

        var name = packet.substring(2)
        var target = World.world.getPlayerByName(name)
        if (target == null || !target.isOnline() || target.getId() == this.player!!.getId()) {
            SocketManager.GAME_SEND_GROUP_INVITATION_ERROR(this, "n" + name)
            return
        }
        if (target.getParty() != null) {
            SocketManager.GAME_SEND_GROUP_INVITATION_ERROR(this, "a" + name)
            return
        }
        if (target.getGroupe() != null && this.player!!.getGroupe() == null) {
            if (target.getGroupe()?.isPlayer() == false) {
                SocketManager.GAME_SEND_MESSAGE(this.player!!, "No tienes permiso para invitar a este jugador al grupo.")
                return
            }
        }
        if (this.player!!.getParty() != null && this.player!!.getParty()!!.getPlayers().size == 8) {
            SocketManager.GAME_SEND_GROUP_INVITATION_ERROR(this, "f")
            return
        }

        target.setInvitation(this.player!!.getId())
        this.player!!.setInvitation(target.getId())
        SocketManager.GAME_SEND_GROUP_INVITATION(this, this.player!!.getName(), name)
        SocketManager.GAME_SEND_GROUP_INVITATION(target.getGameClient(), this.player!!.getName(), name)
    }

    private fun refuseInvitation() {
        if (this.player == null || this.player!!.getInvitation() == 0)
            return

        var player = World.world.getPlayer(this.player!!.getInvitation())
        if (player != null) {
            player!!.setInvitation(0)
            SocketManager.GAME_SEND_PR_PACKET(player)
        }

        this.player!!.setInvitation(0)
    }

    private fun leaveParty(packet: String) {
        if (this.player == null)
            return
        var g = this.player!!.getParty()
        if (g == null)
            return
        if (packet.length == 2)//Si ningún guid es sp?cifi?, entonces es que el jugador sucio
        {
            g.leave(this.player!!)
            SocketManager.GAME_SEND_PV_PACKET(this, "")
            SocketManager.GAME_SEND_IH_PACKET(this.player!!, "")
        } else if (g.isChief(this.player!!.getId()))//Si no, es que él expulsa un jugador del grupo
        {
            var guid = -1
            try {
                guid = (packet.substring(2)).toInt()
            } catch (e: NumberFormatException) {
                e.printStackTrace()
                return
            }

            if (guid == -1)
                return
            var t = World.world.getPlayer(guid)
            g.leave(t!!)
            SocketManager.GAME_SEND_PV_PACKET(t!!.getGameClient(), "" + this.player!!.getId())
            SocketManager.GAME_SEND_IH_PACKET(t, "")
        }
    }

    private fun whereIsParty() {
        if (this.player == null)
            return
        var g = this.player!!.getParty()
        if (g == null)
            return
        var str = ""
        var isFirst = true
        for (GroupP in this.player!!.getParty()!!.getPlayers()) {
            if (!isFirst)
                str += "|"
            str +=(GroupP.getCurMap().getX()).toString()+ ";" + GroupP.getCurMap().getY() + ";" + GroupP.getCurMap().getId() + ";2;" + GroupP.getId() + ";" + GroupP.getName()
            isFirst = false
        }
        SocketManager.GAME_SEND_IH_PACKET(this.player!!, str)
    }

    /** Fin Grupo Paquete **/
    /**
     * MountPark Paquete *
     */
    private fun parseMountPacket(packet: String) {
        when (packet[1]) {
            'b' -> {
                buyMountPark(packet)
            }
            'd' -> {
                dataMount(packet, true)
            }
            'p' -> {
                dataMount(packet, false)
            }
            'f' -> {
                killMount(packet)
            }
            'n' -> {
                renameMount(packet.substring(2))
            }
            'r' -> {
                rideMount()
            }
            's' -> {
                sellMountPark(packet)
            }
            'v' -> {
                SocketManager.GAME_SEND_R_PACKET((this.player)!!, "v")
            }
            'x' -> {
                setXpMount(packet)
            }
            'c' -> {
                castrateMount()
            }
            'o' -> {
                removeObjectInMountPark(packet)
            }
        }
    }

    private fun buyMountPark(packet: String) {
        SocketManager.GAME_SEND_R_PACKET((this.player)!!, "v") //Fermeture del panel
        var MP = this.player!!.getCurMap().getMountPark()
        var Seller = World.world.getPlayer(MP!!.owner)
        if (MP!!.owner == -1) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "196")
            return
        }
        if (MP!!.price == 0) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "197")
            return
        }
        if (this.player!!.getGuild() == null) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "1135")
            return
        }
        if (this.player!!.getGuildMember()!!.rank != 1) {
            SocketManager.GAME_SEND_Im_PACKET(this!!.player!!, "198")
            return
        }

        var enclosMax = (java.lang.Math.floor(this.player!!.getGuild()!!.lvl.toDouble()) / 10).toInt()
        var TotalEncloGuild = World.world.totalMPGuild(this.player!!.getGuild()!!.id)
        if (TotalEncloGuild >= enclosMax) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "1103")
            return
        }
        if ((this.player!!.getKamas())!! < MP!!.price) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "182")
            return
        }
        synchronized(this.player!!){synchronized(if (Seller == null) this.player!!.getAccount() else Seller.getAccount()) {
        if(Seller!=null)feature.hdv.HdvSaleRuntime.requireBankAvailable(Seller.getAccount())
        if(this.player!!.getKamas()<MP.price)return
        var NewKamas = this.player!!.getKamas() - MP.price
        this.player!!.setKamas(NewKamas)
        if (Seller != null) {
            Seller.getAccount().addBankKamas((MP.price).toLong())
            if (Seller.isOnline()) {
                SocketManager!!.GAME_SEND_MESSAGE(this.player!!, "¡Acabas de vender tu cercado! " + MP.price + ".")
            }
        }
        MP.price = 0 //Se vacío el precio
        MP.owner = this.player!!.getId()
        MP.guild = this!!.player!!.getGuild()
        Database.getDynamics().mountParkData!!.update(MP)
        Database.getStatics().playerData!!.update(this.player!!)
        //Se refresca el enclo
        for (z in this.player!!.getCurMap().getPlayers()) {
            SocketManager.GAME_SEND_Rp_PACKET(z, MP)
        }
        }}
    }

    private fun dataMount(packet: String, b: Boolean) {
        var id = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[0].toInt()
        if (id != 0) {
            var mount = World.world.getMountById((if (b) -1 else 1) * id)
            if (mount != null) SocketManager.GAME_SEND_MOUNT_DESCRIPTION_PACKET((this.player)!!, mount)
        }
    }

    private fun killMount(packet: String) {
        if (this.player!!.getMount()!!.getObjects().size != 0) {
            SocketManager.GAME_SEND_Im_PACKET(this!!.player!!, "1106")
            return
        }

        if (this.player!!.getMount() != null && this.player!!.isOnMount())
            this!!.player!!.toogleOnMount()
        SocketManager.GAME_SEND_Re_PACKET(this.player!!, "-", this.player!!.getMount()!!)
        Database.getStatics().mountData!!.delete(this.player!!.getMount()!!.getId())
        World.world.removeMount((this.player!!.getMount()!!.getId()).toLong())
        this.player!!.setMount(null)
    }

    private fun renameMount(name: String) {
        if (this.player!!.getMount() == null)
            return
        this.player!!.getMount()!!.setName(name)
        Database.getStatics().mountData!!.update(this.player!!.getMount()!!)
        SocketManager!!.GAME_SEND_Rn_PACKET(this.player!!, name)
    }

    private fun rideMount() {
        if (!this.player!!.isSubscribe()) {
            SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this, 'S')
            return
        }

        if (Constant.isInGladiatorDonjon((this.player!!.getCurMap().getId()).toInt()) || this.player!!.getCurMap().getId().toInt() == 12277 ) {
            this!!.player!!.sendMessage("Imposible modificar tu equipo en el Gladiatrool")
            return
        }

        this.player!!.toogleOnMount()
    }

    private fun sellMountPark(packet: String) {
        SocketManager.GAME_SEND_R_PACKET((this.player)!!, "v") //Fermeture del panel
        var price = (packet.substring(2)).toInt()
        var MP1 = this.player!!.getCurMap().getMountPark()
        if (!MP1!!.etable.isEmpty() || !MP1!!.getListOfRaising().isEmpty()) {
            SocketManager.GAME_SEND_MESSAGE(this.player!!, "Imposible vender un cercado lleno.")
            return
        }
        if (MP1!!.owner == -1) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "194")
            return
        }
        if (MP1.owner != this.player!!.getId()) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "195")
            return
        }
        MP1!!.price = price
        Database.getDynamics().mountParkData!!.update(MP1)
        Database.getStatics().playerData!!.update(this.player!!)
        //Se refresca el enclo
        for (z in this.player!!.getCurMap().getPlayers()) {
            SocketManager.GAME_SEND_Rp_PACKET(z, MP1)
        }
    }

    private fun setXpMount(packet: String) {
        try {
            var xp = (packet.substring(2)).toInt()
            if (xp < 0)
                xp = 0
            if (xp > 90)
                xp = 90
            this.player!!.setMountGiveXp(xp)
            SocketManager.GAME_SEND_Rx_PACKET(this.player!!)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    private fun castrateMount() {
        if (this!!.player!!.getMount() == null) {
            SocketManager.GAME_SEND_Re_PACKET(this!!.player!!, "Er", null)
            return
        }
        this.player!!.getMount()!!.setCastrated()
        SocketManager.GAME_SEND_Re_PACKET(this.player!!, "+", this.player!!.getMount()!!)
    }

    private fun removeObjectInMountPark(packet: String) {
        var cell = (packet.substring(2)).toInt()
        var map = this!!.player!!.getCurMap()
        if (map.getMountPark() == null)
            return
        var MP = map.getMountPark()
        if (this.player!!.getGuild() == null) {
            SocketManager.GAME_SEND_BN(this)
            return
        }
        if (!this.player!!.getGuildMember()!!.canDo(8192)) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "193")
            return
        }

        var item = MP!!.cellAndObject.get(cell)
        var t = World.world.getObjTemplate((item)!!)
        var obj = t!!.createNewItem(1, false,0) // creation de el objeto al stats incorrecta

        var statNew = 0 // se ve buscar la valor de la resistance de el objeto
        for (entry in MP!!.objDurab.entries) {
            if (entry.key.equals(cell)) {
                for (entry2 in entry.value.entries)
                    statNew = entry2.value
            }
        }
        obj!!.getTxtStat().remove(812) //se quita los stats "32c"
        obj!!.addTxtStat(812, java.lang.Integer.toHexString(statNew)) // se ajthis los bonnes stats

        if (this.player!!.addObjet(obj, true))//Si el jugador no tenía de objeto similar
            World.world.addGameObject(obj, true)
        if (MP!!.delObject(cell))
            SocketManager.SEND_GDO_PUT_OBJECT_MOUNT(map,(cell).toString()+ ";0;0") // se quita el objeto del mapa
    }

    /** Fin MountPark Paquete **/
    /**
     * Misión Paquete *
     */
    private fun parseQuestData(packet: String) {
        when (packet[1]) {
            'L' -> {
                SocketManager.QuestList(this, (this.player)!!)
            }
            'S' -> {
                try {
                    var QuestID = (packet.substring(2)).toInt()
                    var quest = Quest.getQuestById(QuestID)
                    if (quest == null) return
                    SocketManager.QuestGep(this, quest, (this.player)!!)
                } catch (e: NumberFormatException) {
                    return
                }
            }
        }
    }

    /** Fin Misión Paquete **/
    /**
     * Hechizo Paquete *
     */
    private fun parseSpellPacket(packet: String) {
        when (packet[1]) {
            'B' -> {
                boostSpell(packet)
            }
            'F' -> {
                forgetSpell(packet)
            }
            'D' -> {
                downgradeSpell(packet)
            }
            'M' -> {
                moveToUsed(packet)
            }
            'R' -> {
                removeFromUsed(packet)
            }
        }
    }

    private fun boostSpell(packet: String) {
        try {
            var id = (packet.substring(2)).toInt()
            if (this.player!!.boostSpell(id)) {
                SocketManager.GAME_SEND_SPELL_UPGRADE_SUCCED(this, id, this.player!!.getSortStatBySortIfHas(id)!!.level)
                SocketManager.GAME_SEND_STATS_PACKET(this.player!!)
            } else {
                SocketManager.GAME_SEND_SPELL_UPGRADE_FAILED(this)
            }
        } catch (e: NumberFormatException) {
            e.printStackTrace()
            SocketManager.GAME_SEND_SPELL_UPGRADE_FAILED(this)
        }
    }

    private fun downgradeSpell(packet: String) {
        if (this.player == null || this.player!!.getFight() != null || this.player!!.isAway()) {
            SocketManager.GAME_SEND_SPELL_UPGRADE_FAILED(this)
            return
        }
        try {
            var id = (packet.substring(2)).toInt()
            if (!this.player!!.downgradeSpell(id)) {
                SocketManager.GAME_SEND_SPELL_UPGRADE_FAILED(this)
                return
            }
            var grade = this.player!!.getSortStatBySortIfHas(id)
            SocketManager.GAME_SEND_SPELL_UPGRADE_SUCCED(this, id, grade!!.level)
            SocketManager.GAME_SEND_SPELL_LIST(this.player!!)
            SocketManager.GAME_SEND_STATS_PACKET(this.player!!)
        } catch (e: RuntimeException) {
            SocketManager.GAME_SEND_SPELL_UPGRADE_FAILED(this)
        }
    }

    private fun forgetSpell(packet: String) {
        if (this.player!!.getExchangeAction() == null || this.player!!.getExchangeAction().type != ExchangeAction.FORGETTING_SPELL)
            return
        var id = (packet.substring(2))!!.toInt()
        if (id == -1)
            this.player!!.setExchangeAction(null)
        if (this.player!!.forgetSpell(id)) {
            SocketManager.GAME_SEND_SPELL_UPGRADE_SUCCED(this, id, this.player!!.getSortStatBySortIfHas(id)!!.level)
            SocketManager.GAME_SEND_STATS_PACKET(this.player!!)
            this.player!!.setExchangeAction(null)
        }
    }

    private fun moveToUsed(packet: String) {
        try {
            var SpellID = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[0].toInt()
            var Position = java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[1].toInt()
            var Spell = this.player!!.getSortStatBySortIfHas(SpellID)
            if (Spell != null) {
                this.player!!.set_SpellPlace(SpellID, World.world.getCryptManager().getHashedValueByInt(Position))
                // El paquete SM aplica el déplacement immédiatement. La lista completa
                // sincroniza luego el modelo cliente y borra el antiguo emplazamiento visuel.
                this.send("SM" + SpellID + "|" + Position)
                SocketManager.GAME_SEND_SPELL_LIST(this.player!!)
            } else {
                SocketManager.GAME_SEND_BN(this)
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    private fun removeFromUsed(packet: String) {
        try {
            var position = (packet.substring(2)).toInt()
            if (position < 1 || position > 31) {
                SocketManager.GAME_SEND_BN(this)
                return
            }

            var place = World.world.getCryptManager().getHashedValueByInt(position)
            this.player!!.remove_SpellPlace(place)
            // SR borra immédiatement la casilla pedida. SL garantiza que la barra
            // y la collection de hechizos repartent del mismo estado persistant.
            this.send("SR" + position)
            SocketManager.GAME_SEND_SPELL_LIST(this.player!!)
        } catch (e: Exception) {
            e.printStackTrace()
            SocketManager.GAME_SEND_BN(this)
        }
    }

    /** Fin Hechizo Paquete **/
    /**
     * Waypoint Paquete *
     */
    private fun parseWaypointPacket(packet: String) {
        when (packet[1]) {
            'U' -> {
                waypointUse(packet)
            }
            'u' -> {
                zaapiUse(packet)
            }
            'p' -> {
                prismUse(packet)
            }
            'V' -> {
                waypointLeave()
            }
            'v' -> {
                zaapiLeave()
            }
            'w' -> {
                prismLeave()
            }
        }
    }

    private fun waypointUse(packet: String) {
        try {
            var id = (packet.substring(2).toShort())
            /*final Party party = this.player.getParty()
            if(party != null && this.player.getFight() == null && party.getMaster() != null && party.getMaster().getName().equals(this.player.getName())) {
                party.getPlayers().stream().filter({ follower1 -> party.isWithTheMaster(follower1, false) && follower1.getExchangeAction() == null }).forEach { follower -> 
                    follower.setExchangeAction(ExchangeAction(ExchangeAction.IN_ZAAPING, null))
                    follower.useZaap(id) }
            }*/

            this.player!!.useZaap(id)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    private fun zaapiUse(packet: String) {
        if (this.player!!.getDeshonor() >= 2) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "183")
            return
        }
        /*final Party party = this.player.getParty()
        if(party != null && this.player.getFight() == null && party.getMaster() != null && party.getMaster().getName().equals(this.player.getName())) {
            party.getPlayers().stream().filter({ follower1 -> party.isWithTheMaster(follower1, false) && follower1.getExchangeAction() == null }).forEach { follower -> 
                follower.setExchangeAction(ExchangeAction(ExchangeAction.IN_ZAPPI, null))
                follower.getGameClient().zaapiUse(packet) }
        }*/

        this.player!!.Zaapi_use(packet)
    }

    private fun prismUse(packet: String) {
        if (this!!.player!!.getDeshonor() >= 2) {
            SocketManager.GAME_SEND_Im_PACKET(this.player!!, "183")
            return
        }
        this.player!!.usePrisme(packet)
    }

    private fun waypointLeave() {
        this.player!!.stopZaaping()
    }

    private fun zaapiLeave() {
        this.player!!.Zaapi_close()
    }

    private fun prismLeave() {
        this.player!!.Prisme_close()
    }

    /** Fin Waypoint Paquete **/
    /**
     * Other *
     */
    private fun parseFoireTroll(packet: String) {
        if(this!!.player!!.getExchangeAction() == null || this.player!!.getExchangeAction().type != ExchangeAction.IN_TUTORIAL)
            return
        var param = java.util.regex.Pattern.compile("\\|").split(packet)
        var tutorial = (this.player!!.getExchangeAction()!!.value as Tutorial)
        this.player!!.setExchangeAction(null)
        when (packet.getOrElse(1) { '\u0000' }) {
            'V' -> {
                if (packet.length > 2 && packet[2] != '0' && packet[2] != '4')
                    try {
                        var index = (packet[2] + "").toInt() - 1
                        tutorial.getReward().get(index)!!.apply(this.player!!, null, -1, (-1).toShort().toInt())
                    } catch (e: Exception) {
                        e.printStackTrace()
                    }
                try {
                    var end = tutorial.getEnd()
                    if (end != null && this.player != null)
                        end!!.apply(this.player!!, null, -1, (-1).toShort().toInt())
                } catch (e: Exception) {
                    e!!.printStackTrace()
                }
                this.player!!.setAway(false)
                try {
                    if (param.size > 2)
                        this.player!!.set_orientation(((param[2]).toByte()).toInt())
                    if (param.size > 1)
                        this.player!!.setCurCell(this.player!!.getCurMap().getCase((param[1]).toInt()))
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }
        }
    }

    /**
     * Fin Other *
     */
    fun kick() {
        if(this.session!!.isConnected())
            this.session!!.closeNow()
        if (this.account != null && this.player != null)
            this.account!!.disconnect(this.player!!)
    }

    /*public void disconnect() {
        if (this.account != null && this.player != null)
            this.account.disconnect(this.player);
    }*/
    fun addAction(GA: GameAction) {
        actions.put(GA.id, GA)
        if (GA.actionId == 1)
            walk = true
        //logger.debug("Game > Create action id : " + GA.id)
        //logger.debug("Game > Packet : " + GA.packet)
    }

    @Synchronized
        fun removeAction(GA: GameAction) {
        if (GA.actionId == 1)
            walk = false
        //logger.info("Game >  Delete action id : " + GA.id)
        actions.remove(GA.id)
        if (actions!!.get(-1) != null && GA!!.actionId == 1)//Si la cola no es vacío
        {
            //y el actionID elimina = Deplacement
            //int cellID = -1
            var packet = actions.get(-1)!!.packet!!.substring(5)
            var cell = java.util.regex.Pattern.compile(";").split(packet)[0].toInt()
            var list: ArrayList<Int>? = null
            try {
                list = PathFinding.getAllCaseIdAllDirrection(cell, this.player!!.getCurMap())
                //cellID = Pathfinding.getNearestCellAroundGA(this.player.getCurMap(), cell, this.player.getCurCell().getId(), null)
            } catch (e: Exception) {
                e!!.printStackTrace()
            }

            //cellID == this.player.getCurCell().getId()
            if ((list != null && list.contains(this.player!!.getCurCell()!!.getId())) || distPecheur())// y se verrifie si el jugador = cellI
                this.player!!.getGameClient().gameAction((actions.get(-1))!!) // Se renvois como pide
            //Risqu? pero bueno no el elección si no se quiere ?tre emmerder con los bl?s. Parser el bueno tipo ?
            //this.player.getGameClient().gameAction(actions.getWaitingAccount(-1)) // On renvois comme demande
            actions.remove(-1)
        }
    }

    private fun distPecheur(): Boolean {
        try {
            var packet = actions.get(-1)!!.packet!!.substring(5)
            var SM = this.player!!.getMetierBySkill(java.util.regex.Pattern.compile(";").split(packet)[1].toInt())
            if (SM == null)
                return false
            if (SM!!.template == null)
                return false
            if (SM.template.id != 36)
                return false
            var dis = PathFinding.getDistanceBetween(this.player!!.getCurMap(), java.util.regex.Pattern.compile(";").split(packet)[0].toInt(), this.player!!.getCurCell()!!.getId())
            var dist = JobConstant.getDistCanne(this.player!!.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().getId())
            if (dis <= dist)
                return true
        } catch (e: Exception) {
            e.printStackTrace()
        }
        return false
    }

    fun changeName(packet: String) {
        if(!this.player!!.hasItemTemplate(10860, 1)) {
            this.player!!.send("AlEr")
            this.player!!.sendMessage("Lo siento, no tienes la poción.")
            return
        }

        var name = packet
        var isValid = true
        if (name.length > 20 || name.length < 3 || name.contains("modo") || name.contains("admin") || name.contains("putain") || name.contains("administrateur") || name.contains("puta") || name.contains("demonis") || name.contains("modera") )
            isValid = false
        if (isValid) {
            var tiretCount = 0
            var exLetterA = ' '
            var exLetterB = ' '
            for (curLetter in name.toCharArray()) {
                if (!(((curLetter >= 'a' && curLetter <= 'z') || (curLetter >= 'A' && curLetter <= 'Z')) || curLetter == '-')) {
                    isValid = false
                    break
                }
                if (curLetter == exLetterA && curLetter == exLetterB) {
                    isValid = false
                    break
                }
                if (curLetter >= 'a' && curLetter <= 'z') {
                    exLetterA = exLetterB
                    exLetterB = curLetter
                }
                if (curLetter == '-') {
                    if (tiretCount >= 1) {
                        isValid = false
                        break
                    } else {
                        tiretCount++
                    }
                }
            }
        }

        if(Database.getStatics().playerData!!.exist(name) || !isValid) {
            this!!.player!!.send("AlEs")
            return
        }

        this.player!!.setName(name)
        this.player!!.send("AlEr")
        this.player!!.removeByTemplateID(10860, 1)
        SocketManager.GAME_SEND_ALTER_GM_PACKET(this.player!!.getCurMap(), this.player!!)
    }

    private fun fightCell() {
        this.player!!.showFightCells()
    }

    private fun fightCellcancel() {
        this.player!!.cancelFightCells()
    }

    fun send(packet: String) {
        var packet = packet
        if (feature.maging.ModernFmRuntime.buffer(this, packet)) return
        try {
            if (this.getSession() == null || this.getSession().isClosing() || !this.getSession().isConnected()) {
                return
            }
            if (Config.INSTANCE.ENCRYPT_PACKET && this.preparedKeys != null)
                packet = World.world.getCryptManager().cryptMessage(packet, this.preparedKeys!!)
            this.getSession().write(packet)
        } catch (e: Exception) {
            if (Logging.USE_LOG)
                Logging.getInstance().write("Error", "Send fail : " + packet + " " + e.message )
            e.printStackTrace()
        }
    }

    fun onMovementItemClass(`object`: GameObject, position: Int) {
        var objTemplate = `object`.getTemplate()
        if(`object`.getSortStats().isEmpty()) return
        if (position != Constant.ITEM_POS_NO_EQUIPED) {
            for (stat in `object`.getSortStats()) {
                var `val` = java.util.regex.Pattern.compile("#").split(stat)
                var effect = `val`[0].toInt(16)
                var spell = `val`[1].toInt(16)
                var modif = `val`[3].toInt(16)
                var modifi =(effect).toString()+ ";" + spell + ";" + modif
                SocketManager.SEND_SB_SPELL_BOOST((this.player)!!, modifi)
                this.player!!.addItemClasseSpell(spell, effect, modif)
            }
        }
        else{
            for (stat in `object`.getSortStats()) {
                var `val` = java.util.regex.Pattern.compile("#").split(stat)
                var modifi =(`val`[0].toInt(16)).toString()+ ";" + `val`[1].toInt(16) + ";0"
                SocketManager.SEND_SB_SPELL_BOOST((this.player)!!, modifi)
                this.player!!.removeItemClasseSpell(`val`[1].toInt(16))
            }
        }
    }

    // Kotlin propiedad bridges for .x syntax se Java-style accessors
    val queuePosition: Any?
        @JvmName("getQueuePosition\$bridge")
        get() = getQueuePosition()

    val characters: Any?
        @JvmName("getCharacters\$bridge")
        get() = getCharacters()

    val date: Any?
        @JvmName("getDate\$bridge")
        get() = getDate()

    val alignedBonus: Any?
        @JvmName("getAlignedBonus\$bridge")
        get() = getAlignedBonus()

    val controlledInvocationForCurrentTurn: Fighter?
        @JvmName("getControlledInvocationForCurrentTurn\$bridge")
        get() = getControlledInvocationForCurrentTurn()

    val nextGameActionId: Int
        @JvmName("getNextGameActionId\$bridge")
        get() = getNextGameActionId()

    val extraInformations: Any?
        @JvmName("getExtraInformations\$bridge")
        get() = getExtraInformations()
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

