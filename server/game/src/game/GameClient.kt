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
import java.text.DecimalFormat
import java.text.NumberFormat
import java.util.*
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference
import client.toogleOnMount
import client.refreshCraftSecure
import client.Prisme_close
import client.isInAreaNotSubscribe
import client.addItemClasseSpell
import client.addObjectClassSpell
import client.removeItemClasseSpell
import client.removeObjectClassSpell
import client.setFullMorph
import client.unsetFullMorph
import client.addObjet
import client.deleteItem
import client.getEquippedObjects
import client.getObjetByPos
import client.getObjetByPos2
import client.getObjetByPos3
import client.getSimilarInventoryItem
import client.hasEquipedExcept
import client.hasItemTemplate
import client.removeByTemplateID
import client.removeItem
import client.verifEquiped
import client.boostStat
import client.boostStatFixedCount
import client.refreshStats

private val log = LoggerFactory.getLogger("game.GameClient")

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
    // Upstream 1.8.102 (GameClient.java:2645-2655).
    @JvmStatic
    fun getDirectTeleportCandidates(mapX: Int, mapY: Int, origin: GameMap?): MutableList<GameMap> {
        // BaM transports coordinates, not a world ID. Resolve them in the
        // player's current world; never silently fall back to another atlas.
        val area = origin?.getSubArea()?.area ?: return ArrayList()
        val superArea = area.superArea
        val candidates = getDirectTeleportCandidates(mapX, mapY)
        candidates.removeIf { map -> map.getSubArea()?.area == null || map.getSubArea()?.area?.superArea != superArea }
        return candidates
    }

    // Coordinate-only helper retained for the existing isolated policy tests.
    // Runtime teleportation must use the world-scoped overload above.
    @JvmStatic
    fun getDirectTeleportCandidates(mapX: Int, mapY: Int): MutableList<GameMap> {
        val candidates: LinkedHashMap<Short, GameMap> = LinkedHashMap()
        val exact = World.world.getMapByPosInArray(mapX, mapY)
        if (exact != null)
            for (map in exact)
                if (map != null)
                    candidates.put(map.getId(), map)
        val ordered: ArrayList<GameMap> = ArrayList(candidates.values)
        ordered.sortWith(Comparator { left, right ->
            val leftPriority = if (left.getOutDoor() == 1) 0 else 1
            val rightPriority = if (right.getOutDoor() == 1) 0 else 1
            if (leftPriority != rightPriority) java.lang.Integer.compare(leftPriority, rightPriority)
            else {
                // Upstream 1.8.102 (GameClient.java:2673-2676).
                val leftModern = if (feature.frigost.FrigostSurfaceIndex.isPrimary(left.getId().toInt())) 0 else 1
                val rightModern = if (feature.frigost.FrigostSurfaceIndex.isPrimary(right.getId().toInt())) 0 else 1
                if (leftModern != rightModern) java.lang.Integer.compare(leftModern, rightModern)
                else java.lang.Short.compare(left.getId(), right.getId())
            }
        })
        return ordered
    }

    @JvmStatic
    fun leaveExchange(player: Player) {
        val exchangeAction = player.getExchangeAction()
        if (exchangeAction == null)
            return

        when (exchangeAction.type) {
            ExchangeAction.TRADING_WITH_PLAYER -> {
                if(exchangeAction.value is Int) {
                    val target = World.world.getPlayer((exchangeAction.value as Int))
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
                if(exchangeAction.value is Int) {
                    val target = World.world.getPlayer((exchangeAction.value as Int))
                    if(target != null && target.getExchangeAction() != null && target.getExchangeAction().type == ExchangeAction.CRAFTING_SECURE_WITH) {
                        target.send("EV")
                        target.setExchangeAction(null)
                    }
                } else {
                    ((exchangeAction.value as CraftSecure)).cancel()
                }
            }
            // Upstream 1.8.102 (GameClient.java:5980-5986).
            ExchangeAction.RUNE_SHIELD_FEEDING -> {
                (exchangeAction.value as? feature.runeshield.RuneShieldFeedingSession)?.close()
                // A runic session reserves only RAM selection. Its acknowledged
                // transaction owns persistence; EV must not rewrite a full
                // player/inventory snapshot (especially after uncertain COMMIT).
                return
            }
            ExchangeAction.CRAFTING -> {
                player.setDoAction(false)
                ((exchangeAction.value as JobAction)).resetCraft()
                // The native workshop sets away se entrada. Release only its own
                // busy state on EV; transactional persistence fences are untouched.
                player.setCurJobAction(null)
                player.setAway(false)
                player.send("EV")
                player.send("EV")
            }
            ExchangeAction.BREAKING_OBJECTS -> {
                ((exchangeAction.value as BreakingObject)).isStop = true
                player.send("EV")
            }
            ExchangeAction.TRADING_WITH_BOUTIQUE, ExchangeAction.TRADING_WITH_NPC, ExchangeAction.IN_MOUNT -> {
                player.send("EV")
            }
            ExchangeAction.IN_MOUNTPARK -> {
                player.send("EV")
                val objects: ArrayList<GameObject> = ArrayList()
                for (`object` in player.getItems().values) {
                    val mount = World.world.getMountById(- `object`.getStats().getEffect(995))
                    if(mount == null && `object`.getTemplate().getType() == Constant.ITEM_TYPE_CERTIF_MONTURE)
                        objects.add(`object`)
                }
                for (`object` in objects)
                    player.removeItem(`object`.getGuid(), `object`.getQuantity(), true, true)
            }
            ExchangeAction.IN_TRUNK -> {
                ((exchangeAction.value as Trunk)).player = null
                player.send("EV")
            }
            ExchangeAction.TRADING_WITH_COLLECTOR -> {
                val collector = World.world.getCollector((exchangeAction.value as Int))
                if (collector == null) return
                for (loc in World.world.getGuild(collector.guildId).getPlayers()) {
                    if (loc != null && loc.isOnline()) {
                        SocketManager.GAME_SEND_gITM_PACKET(loc, entity.Collector.parseToGuild(loc.getGuild()!!.id))
                        var str = ""
                        str += "G" + collector.getFullName()
                        str += "|.|" + World.world.getMap(collector.map)!!.getX() + "|" + World.world.getMap(collector.map)!!.getY() + "|"
                        str += player.getName() + "|" + (collector.xp)
                        if (!collector.getLogObjects().equals("")) str += collector.getLogObjects()
                        SocketManager.GAME_SEND_gT_PACKET(loc, str)
                    }
                }
                player.getGuildMember()!!.giveXpToGuild(collector.xp)
                player.getCurMap().RemoveNpc(collector.id)
                SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(player.getCurMap(), (collector.id).toLong())
                collector.reloadTimer()
                collector.delCollector(collector.id)
                player.send("EV")
                Database.getDynamics().collectorData.delete(collector.id)
            }
            else -> {
                player.setLivreArtisant(false)
                player.send("EV")
            }
        }


        player.setExchangeAction(null)
        Database.getStatics().playerData.update(player)
    }
    }

    @JvmField var session: IoSession? = null
    @JvmField var account: Account? = null
    @JvmField var player: Player? = null
    @JvmField var walk = false
    @JvmField var logger: org.slf4j.Logger? = null
    @JvmField val actions: MutableMap<Int, GameAction> = HashMap()
    @JvmField val interruptedAutopilotMovementActions: MutableSet<Int> = HashSet()
    @JvmField var pendingManualMonsterGroupId = Int.MIN_VALUE
    @JvmField var pendingManualMonsterMapId = Int.MIN_VALUE
    @JvmField var pendingManualMonsterTargetAt = 0L
    @JvmField var currentDialogQuestionId = -1
    @JvmField var heroQuestClient = false
    // Upstream 1.8.102 (GameClient.java:120): el cliente anunció la casilla de piedra de alma (YSS1).
    @JvmField var soulStoneClient = false
    @JvmField var timeLastTaverne = 0L
    @JvmField var lastPacketTime = 0L
    @JvmField var action = 0L
    @JvmField var depla = 0L
    @JvmField var readyDup = 0L
    @JvmField var language = Lang.ENGLISH
    @JvmField var preparedKeys: String? = null

    // Manejadores por familia de paquetes (sprint S05): parsePacket reparte por la primera letra.
    @JvmField val mountPackets = game.handler.MountPackets(this)
    @JvmField val channelPackets = game.handler.ChannelPackets(this)
    @JvmField val questPackets = game.handler.QuestPackets(this)
    @JvmField val documentPackets = game.handler.DocumentPackets(this)
    @JvmField val waypointPackets = game.handler.WaypointPackets(this)
    @JvmField val jobPackets = game.handler.JobPackets(this)
    @JvmField val enemyPackets = game.handler.EnemyPackets(this)
    @JvmField val environmentPackets = game.handler.EnvironmentPackets(this)
    @JvmField val spellPackets = game.handler.SpellPackets(this)
    @JvmField val trollFairPackets = game.handler.TrollFairPackets(this)
    @JvmField val fightPackets = game.handler.FightPackets(this)
    @JvmField val housePackets = game.handler.HousePackets(this)
    @JvmField val conquestPackets = game.handler.ConquestPackets(this)
    @JvmField val friendPackets = game.handler.FriendPackets(this)
    @JvmField val partyPackets = game.handler.PartyPackets(this)
    @JvmField val accountPackets = game.handler.AccountPackets(this)
    @JvmField val dialogPackets = game.handler.DialogPackets(this)
    @JvmField val guildPackets = game.handler.GuildPackets(this)
    @JvmField val panelPackets = game.handler.PanelPackets(this)
    @JvmField val mapPackets = game.handler.MapPackets(this)
    @JvmField val demonisPackets = game.handler.DemonisPackets(this)
    @JvmField val rapidStuffPackets = game.handler.RapidStuffPackets(this)
    @JvmField val objectPackets = game.handler.ObjectPackets(this)
    @JvmField val gamePackets = game.handler.GamePackets(this)
    @JvmField val basicsPackets = game.handler.BasicsPackets(this)
    @JvmField val exchangePackets = game.handler.ExchangePackets(this)

    constructor(session: IoSession) {
        this.session = session
        this.session!!.write(POLICY_FILE)
        this.session!!.write("HG")
        // Sprint 41: el logger ya no se llama como la IP; cuenta y personaje van en el MDC.
        logger = LoggerFactory.getLogger("game.client")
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
            val session = this.session!!
            session.write(POLICY_FILE)
            session.closeOnFlush()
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
            val manager = EventManager.getInstance()
            if(manager.state == EventManager.State.STARTED) {
                val event = manager.getCurrentEvent()
                try {
                    if (event != null && event.onReceivePacket(manager, this.player!!, packet)) {
                        return
                    }
                } catch (e: Exception) {
                    log.error("Error en parsePacket", e)
                    player!!.sendMessage("Se ha producido un error durante una acción relacionada con el evento.")
                }
            }
        }

        when (packet[0]) {
            'A' -> {
                accountPackets.parseAccountPacket(packet)
            }
            'B' -> {
                basicsPackets.parseBasicsPacket(packet)
            }
            'C' -> {
                conquestPackets.parseConquestPacket(packet)
            }
            'c' -> {
                channelPackets.parseChanelPacket(packet)
            }
            'D' -> {
                dialogPackets.parseDialogPacket(packet)
            }
            'd' -> {
                documentPackets.parseDocumentPacket(packet)
            }
            'E' -> {
                exchangePackets.parseExchangePacket(packet)
            }
            'e' -> {
                environmentPackets.parseEnvironementPacket(packet)
            }
            'F' -> {
                friendPackets.parseFrienDDacket(packet)
            }
            'f' -> {
                fightPackets.parseFightPacket(packet)
            }
            'G' -> {
                gamePackets.parseGamePacket(packet)
            }
            'g' -> {
                guildPackets.parseGuildPacket(packet)
            }
            'h' -> {
                housePackets.parseHousePacket(packet)
            }
            'i' -> {
                enemyPackets.parseEnemyPacket(packet)
            }
            'J' -> {
                jobPackets.parseJobOption(packet)
            }
            'K' -> {
                housePackets.parseHouseKodePacket(packet)
            }
            'O' -> {
                objectPackets.parseObjectPacket(packet)
            }
            'P' -> {
                partyPackets.parseGroupPacket(packet)
            }
            'R' -> {
                mountPackets.parseMountPacket(packet)
            }
            'Q' -> {
                questPackets.parseQuestData(packet)
            }
            'S' -> {
                spellPackets.parseSpellPacket(packet)
            }
            'T' -> {
                trollFairPackets.parseFoireTroll(packet)
            }
            'W' -> {
                waypointPackets.parseWaypointPacket(packet)
            }
            'Y' -> {
                demonisPackets.parseDemonisClientPacket(packet)
            }
            'w' -> {
                panelPackets.parsePanel(packet)
            }
            'X', 'Z' -> {
                try{
                    mapPackets.parseMapPacket(packet)
                }
                catch (e: Exception)  {
                    log.error("Error en parsePacket", e)
                    log.info("ERROR : " + this.player!!.getName() + " : " + packet + " " + e.toString())
                }
            }
            'x' -> {
                rapidStuffPackets.parseNativeRapidStuff(packet)
            }
            'k' -> {
                parseKolizeumPacket(packet)
            }
            'z' -> {
                parseZonePacket(packet)
            }
            // GameClient.java:310-311: `case 'I': break;` va aparte del 'H' (antes `'I', 'H'` ejecutaba el cambio de personaje con "IS...")
            'I' -> {}
            'H' -> {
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
    fun clearPendingManualMonsterFightTarget() {
        this.pendingManualMonsterGroupId = Int.MIN_VALUE
        this.pendingManualMonsterMapId = Int.MIN_VALUE
        this.pendingManualMonsterTargetAt = 0L
    }


    fun tryStartPendingManualMonsterFight(): Boolean {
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

        val groupId = this.pendingManualMonsterGroupId
        if (!this.player!!.getCurMap().tryStartManualFightVersusMonsterGroup(this.player, groupId))
            return false
        this.clearPendingManualMonsterFightTarget()
        return true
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
        val account = this.account ?: return
        if (this.account == null) {
            this.kick()
            return
        }
        val ticket = "SW" + account.id + "_" + System.currentTimeMillis() + "_" + java.util.UUID.randomUUID().toString().replace("-", "")
        try {
            exchange.ExchangeClient.INSTANCE!!.send("WS" + account.id + ";" + ticket + "#")
        } catch (e: Exception) {
            log.error("Error en handleCharacterSwitch", e)
        }
        // IMPORTANTE : limpieza lado servidor antes del escribe, luego closeOnFlush
        // para garantizar que "HS<ticket>" es bien enviado al cliente antes de la fermeture.
        if (this.player != null) {
            account.disconnect(this.player!!)
        }
        val session = this.session!!
        session.write("HS" + ticket)
        session.closeOnFlush()
    }





    fun MorphItemDiscard(packet: String, player: Player?) {
        if(player == null)return
        val `object` = World.world.getGameObject((packet.substring(2)).toLong())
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
        val templateTorestore = `object`.getMimibiote()
        val id = Database.getStatics().objectData.getNextId()
        val Stat: MutableMap<Int, String> = HashMap()
        val item = GameObject(id, templateTorestore, `object`.getQuantity(), Constant.ITEM_POS_NO_EQUIPED, Stats(false, null) , ArrayList<Effect>(), HashMap<Int, Int>(), Stat, 0,1, -1)
        if (player.addObjet(item, true)) {
            World.world.addGameObject(item, true)
        }

        // MIMIBIONTE A RESTAURAR
        val object1 = World.world.getObjTemplate(4)!!.createNewItem(`object`.getQuantity(), false,0)
        if (player.addObjet((object1)!!, true)) {
            World.world.addGameObject((object1), true)
        }
        object1.setModification()
        // OBJETOS DEMIMIBIOTE
        if(`object`.getMimibiote() != -1) {`object`.setMimibiote(-1);}
        `object`.setModification()
        Database.getStatics().objectData.update(`object`)
        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, `object`)
        SocketManager.GAME_SEND_OCK_ACTUALISED_OBJECT(player, `object`)
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.player!!.getCurMap(), (this.player!!.getId()).toLong())
        SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(this.player!!.getCurMap(), this.player!!)
        SocketManager.GAME_SEND_Ow_PACKET(player)
        //SocketManager.GAME_SEND_ASK(player.getAccount().getGameClient(), player)
        SocketManager.GAME_SEND_MESSAGE(player, "¡Tu objeto ha recuperado bien su apariencia!",Constant.COULEUR_INFO)
    }

    fun MorphitemChange(packet: String, player: Player?) {
        if (player == null)return
        val verif = packet.substring(5)
        if (!verif.contains("|")){
            SocketManager.GAME_SEND_MESSAGE(player, "¡Se ha producido un error!",Constant.COULEUR_ECHEC)
            return
        }
        val infos = java.util.regex.Pattern.compile("\\|").split(verif)
        val objectID = if ((infos.size >= 1)) (infos[0]).toLong() else 0
        val ApparatID = if ((infos.size >= 2)) (infos[1]).toLong() else 0
        if (objectID == ApparatID){
            SocketManager.GAME_SEND_MESSAGE(player, "¡Debes coger dos objetos diferentes!",Constant.COULEUR_ECHEC)
            return
        }
        val objToChange = player.getItems().get(objectID)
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

        val T = player.getItems().get(ApparatID)!!.getTemplate()
        if (T == null || objToChange.getTemplate().getType() != T.getType() || !Constant.MimibioteItem(T.getType()) || !Constant.MimibioteItem(objToChange.getTemplate().getType())){
            SocketManager.GAME_SEND_MESSAGE(player, "¡Los dos objetos no pueden estar vinculados!",Constant.COULEUR_ECHEC)
            return
        }

        var pet: PetEntry? = null
        val obj = World.world.getGameObject(objectID)
        if(obj!!.getTemplate().getType() == Constant.ITEM_TYPE_FAMILIER){
            pet = World.world.getPetsEntry(objectID)
            if(pet != null) {
                World.world.removePetsEntry(objectID)
                Database.getStatics().petData.delete(objectID)
            }
            else{
                SocketManager.GAME_SEND_MESSAGE(player, "Tu mascota no es válida porque ya ha sido usada en mimibiote",Constant.COULEUR_ECHEC)
                return
            }
            //World.world.addPetsEntry(PetEntry(id, getId(), pet.getLastEatDate(), 0, 10, 0, false))
            //Database.getStatics().petData!!.add(id, time, getId())
        }


        val mimi2 = player.getItems()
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
            player.removeItem(mimi.getGuid(), 1, true, true)
        }
        else{
            SocketManager.GAME_SEND_MESSAGE(player, "No se ha encontrado ningún Miminote en tu personaje",Constant.COULEUR_ECHEC)
            return
        }

        // Se elimina un de objetos de aparato usado
        player.removeItem(ApparatID,1,true,true)
        // Se elimina el objeto usado sobria l
        player.removeItem(objectID,1,true,true)
        SocketManager.GAME_SEND_Ow_PACKET(player)
        val stats = objToChange.getStats()
        val effetArme = objToChange.getEffects()
        val effetText = objToChange.CopyTxtStat()
        effetText.put(Constant.APPARAT_ITEM, (T.getId()).toString()+"")
        val rarity = objToChange.getRarity()
        // Se crea un nouvel objeto en añadiendo los infos de aparato
        val newObj = GameObject(-1, objToChange.getTemplate().getId(), 1, Constant.ITEM_POS_NO_EQUIPED, stats, effetArme, HashMap<Int, Int>(), effetText, 0, rarity,T.getId())
        // obj.attachToPlayer(player)
        if (newObj != null) {
            //target.sendMessage("Nouvel Item "+newObj.getTemplate().getName() + " " + newObj.getRarity() + " " + newObj.getQuantity() )
            if (player.addObjet(newObj, true)){
                World.world.addGameObject(newObj, true)
                if(newObj.getTemplate().getType() == Constant.ITEM_TYPE_FAMILIER) {
                    World.world.addPetsEntry(PetEntry(newObj.getGuid(), pet!!.template, pet.lastEatDate, pet.quaEat, pet.pdv, pet.corpulence, pet.isEupeoh))
                    Database.getStatics().petData.add(newObj.getGuid(), pet.lastEatDate, pet.template)
                }
            }

        }

        //SocketManager.GAME_SEND_ASK(this, this.player)
        //SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, `object`)
        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET((this.player)!!, obj)
        SocketManager.GAME_SEND_OCK_ACTUALISED_OBJECT((this.player)!!, obj)
        SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET((this.player)!!, newObj)
        SocketManager.GAME_SEND_OCK_ACTUALISED_OBJECT((this.player)!!, newObj)
        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(this.player!!.getCurMap(), (this.player!!.getId()).toLong())
        SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(this.player!!.getCurMap(), this.player!!)
        SocketManager.GAME_SEND_Ow_PACKET(player)
        SocketManager.GAME_SEND_MESSAGE(player, "¡Tu objeto ha sido bien transformado!",Constant.COULEUR_INFO)
    }






    fun UnsetItem(exObj: GameObject) {
        movementObject("OM" + exObj.getGuid() + "|-1")
    }

    private fun VerifToSet(itemtoEquip: MutableMap<Int, Long>, itemsEquipe: MutableList<GameObject>, pos: Int) {
        val player = this.player ?: return
        val Objold = player.getObjetByPos3(pos,itemsEquipe)

        // Upstream 1.8.102 (GameClient.java:1227-1230).
        if (pos == Constant.ITEM_POS_PIERRE_AME) {
            if (!itemtoEquip.containsKey(pos)) return
            if (itemtoEquip.get(pos) == 0L) {
                if (Objold != null) UnsetItem(Objold)
                return
            }
        }

        if (itemtoEquip.get(pos) != null) {
            val ToEquipGUID = itemtoEquip.get(pos)
            if (player.getItems().get(itemtoEquip.get(pos)) != null) {
                if (Objold != null) {
                    if (ToEquipGUID != Objold.getGuid() || pos == Constant.ITEM_POS_ARME) {
                        if (pos == Constant.ITEM_POS_ARME) {
                            val bouclier = player.getObjetByPos3(Constant.ITEM_POS_BOUCLIER, itemsEquipe)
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
                        val bouclier = player.getObjetByPos3(Constant.ITEM_POS_BOUCLIER, itemsEquipe)
                        if (bouclier != null) {
                            UnsetItem(bouclier)
                        }
                    }
                    movementObject("OM" + itemtoEquip.get(pos) + "|" + pos)
                }
            } else {
                val obj = itemtoEquip.get(pos)?.let { World.world.getGameObject(it) }
                if (obj != null) {
                    val Name = obj.getTemplate().getName()
                    player.sendMessage("[AVISO] Tu equipo " + Constant.GetNameByPos(pos) + " : '" + Name + "' no ha sido encontrado")
                } else {
                    player.sendMessage("[ERROR] Tu equipo '" + itemtoEquip.get(pos) + "' no ha sido encontrado en el mundo")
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
        val heroPlayer = checkNotNull(player) { "Héros sans personnage" }
        if(!soulStoneClient)return feature.heroes.HeroTeamActions.result(heroPlayer,"refused","Hay que actualizar el cliente Demonis; no se ha cambiado el equipo")
        val problem =feature.heroes.HeroTeamActions.unavailable(player)
        if(!heroQuestClient||problem!=null)return feature.heroes.HeroTeamActions.result((player)!!,"refused",if (problem==null) "Sesión Héroe requerida" else problem)
        val candidates: MutableList<QuickSets> = ArrayList();for (s in World.world.getSetsByPlayer(player!!.getId()))if(s.nb==number)candidates.add(s)
        if(candidates.size!=1)return feature.heroes.HeroTeamActions.result(player!!,"refused","Conjunto inexistente o ambiguo")
        val set =candidates.get(0)
        if(!feature.heroes.HeroTeamActions.fingerprint(set).equals(expectedFingerprint))return feature.heroes.HeroTeamActions.result(player!!,"refused","Conjunto modificado desde el resumen")
        val positions = intArrayOf(Constant.ITEM_POS_AMULETTE,Constant.ITEM_POS_ANNEAU1,Constant.ITEM_POS_ANNEAU2,Constant.ITEM_POS_CEINTURE,Constant.ITEM_POS_BOTTES,Constant.ITEM_POS_COIFFE,Constant.ITEM_POS_CAPE,Constant.ITEM_POS_ARME,Constant.ITEM_POS_FAMILIER,Constant.ITEM_POS_DRAGODINDE,Constant.ITEM_POS_DOFUS1,Constant.ITEM_POS_DOFUS2,Constant.ITEM_POS_DOFUS3,Constant.ITEM_POS_DOFUS4,Constant.ITEM_POS_DOFUS5,Constant.ITEM_POS_DOFUS6,Constant.ITEM_POS_BOUCLIER,Constant.ITEM_POS_PIERRE_AME)
        var expected: MutableMap<Int, Long> = HashMap()
        // Upstream 1.8.102 (GameClient.java:1284): el conjunto se valida con SoulStoneSlot.readSet.
        try{
            expected=feature.inventory.SoulStoneSlot.readSet(heroPlayer,set.objects)
            if(expected.get(Constant.ITEM_POS_PIERRE_AME)==0L)expected.remove(Constant.ITEM_POS_PIERRE_AME)
        }
        catch (error: RuntimeException){return feature.heroes.HeroTeamActions.result(player!!,"refused","Definición nativa del conjunto inválida");}
        for (id in expected.values)if(!player!!.getItems().containsKey(id))return feature.heroes.HeroTeamActions.result(player!!,"refused","Objeto del conjunto ausente del saco ; ningún equipo modificado")
        if(HashSet(expected.values).size!=expected.size)return feature.heroes.HeroTeamActions.result(player!!,"refused","Mismo objeto referenciado varias veces ; ningún equipo modificado")
        // Do not let a malformed set enter native feeding/obvijevan-use ramas.
        for (entry in expected.entries) {
            val `object` =player!!.getItems()[entry.value]
            if(`object`!!.getTemplate().getType()==113||!Constant.isValidPlaceForItem(`object`.getTemplate(),entry.key))return feature.heroes.HeroTeamActions.result(player!!,"refused","Objeto incompatible con la ubicación registrada ; ningún equipo modificado")
        }
        if (Constant.isInGladiatorDonjon((player!!.getCurMap().getId()).toInt()) || player!!.getCurMap().getId().toInt() == 12277) return feature.heroes.HeroTeamActions.result(player!!,"refused","Equipo prohibido en el Gladiatrool")
                    var already =true
            for (pos in positions) {
                val actual = player!!.getObjetByPos(pos)
                if(!java.util.Objects.equals(expected[pos],if (actual==null) null else (actual.getGuid())))already=false
            }
        if(!already){
            try{setSets(java.lang.String.valueOf(number));}
            finally{rapidStuffPackets.refreshHeroQuickSetSpellBonuses();}
        }
        val slots: MutableList<MutableMap<String, Any?>> = ArrayList()
        var complete =true
        for (pos in positions) {
            val actual = player!!.getObjetByPos(pos)
            val wanted = expected[pos]
            val found = if (actual==null) null else actual.getGuid()
            val matches = java.util.Objects.equals(wanted,found)
            complete = complete && matches
            val detail = LinkedHashMap<String, Any?>()
            detail["position"]=pos
            detail["expected"]= if (wanted==null) null else java.lang.String.valueOf(wanted)
            detail["actual"]= if (found==null) null else java.lang.String.valueOf(found)
            detail["confirmed"]=matches
            slots.add(detail)
        }
        val response = feature.heroes.HeroTeamActions.result(player!!, if (complete) (if (already) "already" else "confirmed") else "partial", if (complete) "Equipo verificado ubicación por ubicación" else "Aplicación parcial : objetos o condiciones incompatibles ; ver los emplazamientos")
        response["slots"]=slots
        return response
    }


    /** Only explicitly audited, simple self-restoration; never an arbitrary item-use RPC. */
    fun useHeroConsumable(id: Long, quantity: Int ): MutableMap<String, Any?> {
        val problem =feature.heroes.HeroTeamActions.unavailable(player);
    val player = this.player!!
    val item =player.getItems().get(id)
        if(!heroQuestClient||problem!=null||quantity<1||quantity>100||!feature.heroes.HeroTeamActions.consumable(item))return feature.heroes.HeroTeamActions.result(player,"refused",if (problem==null) "Consumible o cantidad no autorizada" else problem)
        if(item!!.getQuantity()<quantity)return feature.heroes.HeroTeamActions.result(player,"refused","Cantidad insuficiente")
        val before = item.getQuantity()
        val hp = player.getCurPdv()
        val energy = player.getEnergy()
        if(item.getTemplate().getId()==468&&hp>=player.getMaxPdv()||item.getTemplate().getId()==580&&energy>=10000)return feature.heroes.HeroTeamActions.result(player,"already","Medidor ya lleno ; ningún objeto consumido")
        objectPackets.useObject("OU"+id+"|-1|-1|"+quantity)
        val after =player.getItems().get(id);
        val spent = before - (if (after == null) 0 else after.getQuantity())
        val incoherent = spent < 0 || spent > quantity || spent == 0 && (player.getCurPdv() != hp || player.getEnergy() != energy)
        val response = feature.heroes.HeroTeamActions.result(player, if (incoherent) "uncertain" else if (spent == quantity) "confirmed" else if (spent > 0) "partial" else "refused", if (incoherent) "Débito y valores incoherentes ; verificar antes de cualquier nuevo uso" else if (spent > 0) (spent).toString() + " objeto(s) consumido(s), valores releídos" else "Ningún consumo autorizado por las reglas nativas")
        response.put("consumed",spent);response.put("hp",player.getCurPdv());response.put("energy",player.getEnergy());return response
    }

    fun setSets(packet: String) {
        try {
            if(Constant.isInGladiatorDonjon((player!!.getCurMap().getId()).toInt()) || player!!.getCurMap().getId().toInt() == 12277 ){
                this.player!!.sendMessage("Imposible modificar tu equipo en el Gladiatrool")
                return
            }

            val nb = (packet).toInt()
            val player = this.player!!
            val playerId = player.getId()
            val set = World.world.getSetByPersoIDandNB(playerId, nb)
            if(set != null){
                val itemsEquipe = player.getEquippedObjects()
                // Upstream 1.8.102 (GameClient.java:1339-1340).
                if (!soulStoneClient) { player.sendMessage("Hay que actualizar el cliente Demonis antes de equipar este conjunto."); return }
                val itemtoEquip: MutableMap<Int, Long> = feature.inventory.SoulStoneSlot.readSet(player,set.objects)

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

                VerifToSet(itemtoEquip,itemsEquipe,Constant.ITEM_POS_PIERRE_AME)
                player.sendMessage("Tu equipo rápido '" + set.name + "' ha sido equipado")
            }
            else{
                player.sendMessage("[ERROR] Tu equipo rápido n°" + nb + " no ha sido encontrado")
            }
        }
        catch (e: Exception){
            log.error("Error en setSets", e)
            log.info("ERROR en la carga del set : " + e)
        }
    }












    private fun boost(packet: String) {
        try {
            var stat = -1
            val player = this.player ?: return
            if (player.getMorphMode()) {
                player.sendMessage("¡Estás encarnado, no puedes añadirte puntos de característica!")
                return
            }

            if (packet.substring(2).contains(";")) {
                stat = java.util.regex.Pattern.compile(";").split(packet.substring(2))[0].toInt()
                if (stat > 0) {
                    var code = 0
                    code = java.util.regex.Pattern.compile(";").split(packet.substring(2))[1].toInt()
                    if (code < 0)
                        return
                    if (player.get_capital() < code)
                        code = player.get_capital()
                    player.boostStatFixedCount(stat, code)
                }
            } else {
                stat = java.util.regex.Pattern.compile("/u000A").split(packet.substring(2))[0].toInt()
                player.boostStat(stat, true)
            }
        } catch (e: NumberFormatException) {
            log.error("Error en boost", e)
        }
    }














    fun getDate() {
        val calendar = GregorianCalendar()
        calendar.setTime(Date())
        this.send("BD" + calendar.get(Calendar.YEAR) + "|" + calendar.get(Calendar.MONTH) + "|" + calendar.get(Calendar.DAY_OF_MONTH))
        this.send("BT" + (calendar.getTime().getTime() + 3600000))
        //"BT" + (Date().getTime() + 3600000 * 2)
        //send(out, packet)
        //SocketManager.GAME_SEND_SERVER_HOUR(this)
    }















    /** Replay a server-issued misión receipt through this personaje's native diálogo rules. */
    fun replayHeroQuest(npcId: Int, packet: String) {
        val player = this.player ?: return
        if (this.player == null || player.getFight()!=null || player.getExchangeAction()!=null || player.isInAreaNotSubscribe()) return
        val npc =player.getCurMap().getNpc(npcId);if(npc==null)return
        try {
            if(packet.startsWith("DC")) { dialogPackets.create("DC"+npcId); return; }
            if(!packet.matches(Regex("DR[0-9]+\\|[0-9]+")))return
            val question =java.util.regex.Pattern.compile("\\|").split(packet.substring(2))[0].toInt()
            player.setExchangeAction(ExchangeAction<Int>(ExchangeAction.TALKING_WITH,(npcId)))
            val initial =npc.template.getInitQuestionId(player.getCurMap().getId().toInt())
            if(!heroQuestQuestionReachable(initial,question,mutableSetOf<Int>()))return
            this.currentDialogQuestionId=question
            dialogPackets.response(packet) // Rechecks the offered answer && all native/Frigost prerequisites.
        } finally {
            if(player.getExchangeAction()!=null && player.getExchangeAction().type==ExchangeAction.TALKING_WITH)player.setExchangeAction(null)
            clearDialogQuestion();SocketManager.GAME_SEND_END_DIALOG_PACKET(this)
        }
    }

    private fun heroQuestQuestionReachable(questionId: Int, goal: Int, seen: MutableSet<Int>): Boolean {
        if (seen.size >= 64 || !seen.add(questionId)) return false
        val question =World.world.getNPCQuestion(questionId);if(question==null)return false
        val rendered =question.parse((this.player)!!);
    val actual =NpcDialogueProtocol.getQuestionId(rendered)
        if(actual!=questionId)return heroQuestQuestionReachable(actual,goal,seen)
        if(actual==goal)return true
        for (id in java.util.regex.Pattern.compile(";").split(question.anwsers)) {
            if(!id.matches(Regex("[0-9]+")))continue
            val answerId =(id).toInt();if(!NpcDialogueProtocol.hasResponse(rendered,answerId))continue
            val answer =World.world.getNpcAnswer(answerId);if(answer==null || answer.actions.size!=1)continue
            val action =answer.actions.get(0)
            // Only traverse pure dialogue links; never simulate rewards, combat || item consumption.
            if(action.id!=1 || !action.args!!.matches(Regex("[0-9]+")))continue
            val condition =action.cond
            if(condition!=null && !condition.isEmpty() && !condition.equals("-1") && !common.ConditionParser.validConditions(this.player,condition))continue
            if(heroQuestQuestionReachable((action.args)!!.toInt(),goal,seen))return true
        }
        return false
    }



    fun leave() {
        val player = this.player ?: return
        player.setAway(false)
        this.walk = false
        if (player.getExchangeAction() != null && player.getExchangeAction().type == ExchangeAction.TALKING_WITH)
            player.setExchangeAction(null)
        SocketManager.GAME_SEND_END_DIALOG_PACKET(this)
    }































    @Synchronized
        fun startAutopilotMovement(path: String): Int {
        if (this.player == null || this.player!!.getFight() != null || this.player!!.getCurMap() == null || this.player!!.getCurCell() == null || path == null || path.isEmpty() || this.walk) {
            return -1
        }

        val gameActionId = gamePackets.getNextGameActionId()
        val action = GameAction(gameActionId, 1, "GA001" + path)
        action.args = path
        this.depla = System.currentTimeMillis()
        val visualPath = "a" + World.world.getCryptManager().cellID_To_Code(this.player!!.getCurCell()!!.getId()) + path
        val player = this.player!!
        SocketManager.GAME_SEND_GA_PACKET_TO_MAP(
                player.getCurMap(),
                java.lang.String.valueOf(gameActionId),
                1,
                java.lang.String.valueOf(player.getId()),
                visualPath
        )
        this.addAction(action)
        player.setSitted(false)
        player.setAway(true)
        return gameActionId
    }


















    @Synchronized
        fun cancelHarvest() {
        val player = this.player ?: return
        if (player == null || player.getCurJobAction() == null) return
        val cancelled = player.getCurJobAction()!!.cancelHarvest(player)
        if (cancelled == null) return
        actions.remove(cancelled.id, cancelled)
        if (player.getGameAction() == cancelled) player.setGameAction(null)
    }































    @Synchronized
        fun movementObject(packet: String) {
        if(feature.frigost.quests.QuestFollowers.blocksMovement(this.player,packet)){this.player!!.sendMessage("Este compañero te acompaña hasta el final de su escolta.");return;}

        val frigostTitleBefore = feature.frigost.quests.QuestEquipment.displayedTitle(this.player)
        try {

        if(feature.frigost.quests.QuestCosmetics.blocksMovement(this.player,packet))return
        if(Constant.isInGladiatorDonjon((player!!.getCurMap().getId()).toInt()) || player!!.getCurMap().getId().toInt() == 12277){
            player!!.sendMessage("Imposible modificar tu equipo en el Gladiatrool")
            return
        }

        val infos = java.util.regex.Pattern.compile("\\|").split(java.util.regex.Pattern.compile("" + (0x0A).toChar()).split(packet.substring(2))[0])
        try {
            var quantity = 1
            val position = (infos[1]).toInt()
            val id = (infos[0]).toLong()
            try {
                quantity = (infos[2]).toInt()
            } catch (ignored: Exception) {}

            val `object` = World.world.getGameObject(id)
            val player = this.player!!
            if (!player.hasItemGuid(id) || `object` == null)
                return
            // Upstream 1.8.102 (GameClient.java:8776-8781).
            if (position == Constant.ITEM_POS_PIERRE_AME && !soulStoneClient
                    || position == Constant.ITEM_POS_ARME && feature.inventory.SoulStoneSlot.emptyStone(`object`)
                    || position == Constant.ITEM_POS_PIERRE_AME && !feature.inventory.SoulStoneSlot.emptyStone(`object`)) {
                player.sendMessage("Casilla incompatible: usa la casilla de Piedra de alma del cliente Demonis actualizado.")
                return
            }
            if (player.getFight() != null)
                if (player.getFight().getState() > Constant.FIGHT_STATE_ACTIVE)
                    return

            if(player.deathMatch != null && player.getEquippedObjects().size == 1) {
                var bool = false
                for (clone in player.getEquippedObjects())
                    if(`object`.getGuid() == clone.getGuid())
                        bool = true
                if(bool) {
                    player.sendMessage("No puedes quitarte este objeto buscando un deathmatch.")
                    return
                }
            }

            /* Mascota subscribe **/
            if (position == Constant.ITEM_POS_FAMILIER && !player.isSubscribe()) {
                SocketManager.GAME_SEND_EXCHANGE_REQUEST_ERROR(this, 'S')
                return
            }
            /* Fin mascota subscribe **/

            /* Feed mount **/
            if ((position == Constant.ITEM_POS_DRAGODINDE) && (player.getMount() != null)) {
                if (`object`.getTemplate().getType() == 41) {
                    if (`object`.getQuantity() > 0) {
                        if (quantity > `object`.getQuantity())
                            quantity = `object`.getQuantity()
                        if (`object`.getQuantity() - quantity > 0) {
                            val newQua = `object`.getQuantity() - quantity
                            `object`.setQuantity(newQua)
                            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(player, `object`)
                        } else {
                            player.deleteItem(id)
                            World.world.removeGameObject(id)
                            SocketManager.SEND_OR_DELETE_ITEM(this, id)
                        }
                    }
                    player.getMount()!!.aumEnergy(5000 * quantity)
                    SocketManager.GAME_SEND_Re_PACKET(player, "+", player.getMount()!!)
                    SocketManager.GAME_SEND_Im_PACKET(player, "0105")
                    return
                }
                SocketManager.GAME_SEND_Im_PACKET(player, "190")
                return
            }
            /* Fin feed mount **/

            /* Feed mascota **/
            if (position == Constant.ITEM_POS_FAMILIER && `object`.getTemplate().getType() != Constant.ITEM_TYPE_FAMILIER && player.getObjetByPos(position) != null) {
                val pets = player.getObjetByPos(position)
                val p = World.world.getPets(pets!!.getTemplate().getId())
                if (p == null)
                    return
                if (p.epo == `object`.getTemplate().getId()) {
                    val pet = World.world.getPetsEntry(pets.getGuid())
                    if (pet != null && p.epo == `object`.getTemplate().getId())
                        pet.giveEpo(player)
                    return
                }
                if (`object`.getTemplate().getId() != 2239 && !p.canEat(`object`.getTemplate().getId(), `object`.getTemplate().getType(), -1)) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "153")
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

                val MyPets = World.world.getPetsEntry(pets.getGuid())
                if (MyPets == null)
                    return
                if (p.type == 2 || p.type == 3 || `object`.getTemplate().getId() == 2239) {
                    if (`object`.getQuantity() - 1 > 0) {//Si queda
                        `object`.setQuantity(`object`.getQuantity() - 1)
                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(player, `object`)
                    } else {
                        World.world.removeGameObject(`object`.getGuid())
                        player.removeItem(`object`.getGuid())
                        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(player, `object`.getGuid())
                    }

                    if (`object`.getTemplate().getId() == 2239)
                        MyPets.restoreLife(player)
                    else
                        MyPets.eat(player, min, max, p.statsIdByEat(`object`.getTemplate().getId(), `object`.getTemplate().getType(), -1), `object`)
                    SocketManager.GAME_SEND_UPDATE_OBJECT_DISPLAY_PACKET(player, pets)
                    SocketManager.GAME_SEND_Ow_PACKET(player)
                    player.refreshStats()
                    SocketManager.GAME_SEND_ON_EQUIP_ITEM(player.getCurMap(), player)
                    SocketManager.GAME_SEND_STATS_PACKET(player)
                    if (player.getParty() != null)
                        SocketManager.GAME_SEND_PM_MOD_PACKET_TO_GROUP(player.getParty()!!, player)
                }
                return
                /* Fin feed mascota **/
            } else {
                val template = `object`.getTemplate()
                val set = template.getPanoId()
                // TODO : demasiado raro la de poner en duro los verifs de stats itemsClasse
                if (set >= 81 && set <= 92 && position != Constant.ITEM_POS_NO_EQUIPED) {
                    val stats = java.util.regex.Pattern.compile(",").split(template.getStrTemplate())
                    for (stat in stats) {
                        val split = java.util.regex.Pattern.compile("#").split(stat)
                        val effect = split[0].toInt(16)
                        val spell = (split[1].toInt(16))
                        var value = split[3].toInt(16)
                        if(effect == 289 || effect == 282 || effect == 288)
                            value = 1
                        SocketManager.SEND_SB_SPELL_BOOST(player,(effect).toString()+ ";" + spell + ";" + value)
                        player.addObjectClassSpell(spell, effect, value)
                    }

                }
                // TODO : demasiado raro la de poner en duro los verifs de stats itemsClasse
                if((template.getId() == 8992 || template.getId() == 8993) && position != Constant.ITEM_POS_NO_EQUIPED) {
                    val stats = java.util.regex.Pattern.compile(",").split(template.getStrTemplate())
                    for (stat in stats) {
                        val split = java.util.regex.Pattern.compile("#").split(stat)
                        val effect = (split[0].toInt(16))
                        val spell = split[1].toInt(16)
                        val value = split[3].toInt(16)
                        if (effect == 285) {
                            SocketManager.SEND_SB_SPELL_BOOST(player,(effect).toString()+ ";" + spell + ";" + value)
                            player.addObjectClassSpell(spell, effect, value)
                        }
                    }
                }
                // TODO : demasiado raro la de poner en duro los verifs de stats itemsClasse
                if (set >= 81 && set <= 92 && position == Constant.ITEM_POS_NO_EQUIPED) {
                    val stats = java.util.regex.Pattern.compile(",").split(template.getStrTemplate())
                    for (stat in stats) {
                        val split = java.util.regex.Pattern.compile("#").split(stat)
                        val effect = split[0].toInt(16)
                        val spell = split[1].toInt(16)
                        SocketManager.SEND_SB_SPELL_BOOST(player,(effect).toString()+ ";" + spell + ";0")
                        player.removeObjectClassSpell(split[1].toInt(16))
                    }
                }

                // TODO : Inútil je piensa a terme
                if (!Constant.isValidPlaceForItem(`object`.getTemplate(), position) && position != Constant.ITEM_POS_NO_EQUIPED && `object`.getTemplate().getType() != 113)
                    return

                if (!`object`.getTemplate().getConditions().equals("", ignoreCase = true) && !common.ConditionParser.validConditions(this.player, `object`.getTemplate().getConditions())) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "119|44;"+ `object`.getTemplate().getId()) // si le this.player ne v?rifie pas les conditions diverses
                    return
                }
                // Upstream 1.8.102 (GameClient.java:8936-8945): el bouclier runique admite armas a dos manos.
                val equippedWeapon = player.getObjetByPos(Constant.ITEM_POS_ARME)
                if (position == Constant.ITEM_POS_BOUCLIER && equippedWeapon != null
                        && equippedWeapon.getTemplate().isTwoHanded()
                        && !feature.runeshield.RuneShieldSystem.permitsTwoHanded(`object`.getTemplate().getId())) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "119|44;" + `object`.getTemplate().getId()); return
                }
                val equippedShield = player.getObjetByPos(Constant.ITEM_POS_BOUCLIER)
                if (position == Constant.ITEM_POS_ARME && `object`.getTemplate().isTwoHanded()
                        && equippedShield != null
                        && !feature.runeshield.RuneShieldSystem.permitsTwoHanded(equippedShield.getTemplate().getId())) {
                    SocketManager.GAME_SEND_Im_PACKET(player, "119|44;" + `object`.getTemplate().getId()); return
                }

                if (`object`.getTemplate().getLevel() > player.getLevel()) {// si le this.player n'a pas le level
                    SocketManager.GAME_SEND_OAEL_PACKET(this)
                    return
                }

                val exObj = player.getObjetByPos2(position)
                // Un objeto de panoplia o un Dofus idéntico no puede ser presente sobria un otro emplazamiento.
                // El objeto ya presente sobria el emplazamiento objetivo es no obstante excluido a fin de autorizar su reemplazo atomique.
                if (position != Constant.ITEM_POS_NO_EQUIPED && (`object`.getTemplate().getPanoId() != -1 || `object`.getTemplate().getType() == Constant.ITEM_TYPE_DOFUS) && player.hasEquipedExcept(`object`.getTemplate().getId(),if (exObj == null) -1L else exObj.getGuid()))
                    return

                // FIN DE VERIFS
                val objGUID = `object`.getTemplate().getId()
                // CÓDIGO OBVI
                if (`object`.getTemplate().getType() == 113) {
                    if (exObj == null) {// si se posición el obvi sobria un emplazamiento vacío
                        SocketManager.send(player, "Im1161")
                        return
                    }
                    if (exObj.getObvijevanPos() != 0) {// si hay d?j? un obvi
                        SocketManager.GAME_SEND_BN(player)
                        return
                    }
                    if (exObj.getTxtStat().containsKey(Constant.APPARAT_ITEM))
                    {
                        SocketManager.GAME_SEND_MESSAGE(player, "No puedes equipar un objeto vivo sobre un item Mimibiotado.")
                        return
                    }
                    exObj.setObvijevanPos(`object`.getObvijevanPos()) // El objeto que ?tait en posición a ahora un obvi
                    Database.getStatics().obvejivanData.add(`object`, exObj)
                    player.removeItem(`object`.getGuid(), 1, false, false) // se enl?ve el existance de el obvi en lui-m?me
                    SocketManager.send(player, "OR" + `object`.getGuid()) // se el pr?cise al cliente.
                    Database.getStatics().objectData.delete(`object`.getGuid())
                    val cibleNewStats = StringBuilder()
                    cibleNewStats.append(`object`.parseStatsStringSansUserObvi()).append(",").append(exObj.parseStatsStringSansUserObvi())
                    cibleNewStats.append(",3ca#").append(java.lang.Integer.toHexString(objGUID)).append("#0#").append(java.lang.Integer.toHexString(objGUID))
                    exObj.clearStats()
                    exObj.parseStringToStats(cibleNewStats.toString(), true)
                    //exObj.refreshStatsObjet(`object`.parseStatsStringSansUserObvi() + ",3ca#" + java.lang.Integer.toHexString(objGUID) + "#0#0#0d0+" + objGUID)
                    SocketManager.send(player, exObj.obvijevanOCO_Packet(position))
                    SocketManager.GAME_SEND_ON_EQUIP_ITEM(player.getCurMap(), player) // Si el obvi ?tait capa o cofia : paquete al cliente
                    // Se había varios objetos
                    if (`object`.getQuantity() > 1) {
                        if (quantity > `object`.getQuantity())
                            quantity = `object`.getQuantity()
                        if (`object`.getQuantity() - quantity > 0)//Si queda
                        {
                            val newItemQua = `object`.getQuantity() - quantity
                            val newItem = GameObject.getCloneObjet(`object`, newItemQua)
                            player.addObjet(newItem, false)
                            World.world.addGameObject(newItem, true)
                            `object`.setQuantity(quantity)
                            SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(player, `object`)
                        }
                    } else {
                        World.world.removeGameObject(`object`.getGuid())
                    }
                    Database.getStatics().playerData.update(player)
                    return // se se arr?te l? para el obvi
                } // FIN DEL CÓDIGO OBVI

                if (exObj != null)//Se había d?ja un objeto sobria esta posición se d?s?quipe
                {
                    var obj2: GameObject? = null
                    val exObjTpl = exObj.getTemplate()
                    val idSetExObj = (exObj.getTemplate().getPanoId())
                    obj2 = player.getSimilarInventoryItem(exObj, exObj.getGuid(), `object`.getGuid())
                    if (obj2 != null)//Se el poss?de ya
                    {
                        obj2.setQuantity(obj2.getQuantity() + exObj.getQuantity())
                        SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(player, obj2)
                        World.world.removeGameObject(exObj.getGuid())
                        player.removeItem(exObj.getGuid())
                        SocketManager.GAME_SEND_REMOVE_ITEM_PACKET(player, exObj.getGuid())
                    } else
                    //Se  el poss?de no
                    {
                        exObj.setPosition(Constant.ITEM_POS_NO_EQUIPED)
                        if ((idSetExObj >= 81 && idSetExObj <= 92) || (idSetExObj >= 201 && idSetExObj <= 212)) {
                            val stats = java.util.regex.Pattern.compile(",").split(exObjTpl.getStrTemplate())
                            for (stat in stats) {
                                val `val` = java.util.regex.Pattern.compile("#").split(stat)
                                val modifi =(`val`[0].toInt(16)).toString()+ ";" + `val`[1].toInt(16) + ";0"
                                SocketManager.SEND_SB_SPELL_BOOST(player, modifi)
                                player.removeObjectClassSpell(`val`[1].toInt(16))
                            }

                        }
                        SocketManager.GAME_SEND_OBJET_MOVE_PACKET(player, exObj)
                    }
                    if ((player.getObjetByPos(Constant.ITEM_POS_ARME))== null)
                        SocketManager.GAME_SEND_OT_PACKET(this, -1)
                    //Si objeto de panoplia
                    if (exObj.getTemplate().getPanoId() > 0)
                        SocketManager.GAME_SEND_OS_PACKET(player, exObj.getTemplate().getPanoId())
                }

                // El reemplazo debe terminar la acción demandee en equipant el nouvel objeto
                // apres avoir replace l'ancien dans l'inventaire!!.
                // Bloque anónimo del Java (GameClient.java:9057); sin `run` sería una lambda que no se ejecuta.
                run {
                    var obj2: GameObject? = null
                    //Se a un objeto similar
                    if (position == Constant.ITEM_POS_NO_EQUIPED && (player.getSimilarInventoryItem(`object`, `object`.getGuid()).also { obj2 = it }) != null) {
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
                            val oldPos = `object`.getPosition()
                            `object`.setPosition(position)
                            SocketManager.GAME_SEND_OBJET_MOVE_PACKET(player, `object`)
                            if (`object`.getQuantity() > 1) {
                                if (quantity > `object`.getQuantity())
                                    quantity = `object`.getQuantity()
                                if (`object`.getQuantity() - quantity > 0) {//Si queda
                                    val newItem = GameObject.getCloneObjet(`object`, `object`.getQuantity()
                                            - quantity)
                                    newItem.setPosition(oldPos)
                                    `object`.setQuantity(quantity)
                                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(player, `object`)
                                    if (player.addObjet(newItem, false))
                                        World.world.addGameObject(newItem, true)
                                }
                            }
                        } else {
                            `object`.setPosition(position)
                            SocketManager.GAME_SEND_OBJET_MOVE_PACKET(player, `object`)
                            if (`object`.getQuantity() > 1) {
                                if (quantity > `object`.getQuantity())
                                    quantity = `object`.getQuantity()
                                if (`object`.getQuantity() - quantity > 0) {//Si queda
                                    val newItemQua = `object`.getQuantity() - quantity
                                    val newItem = GameObject.getCloneObjet(`object`, newItemQua)
                                    if (player.addObjet(newItem, false))
                                        World.world.addGameObject(newItem, true)
                                    `object`.setQuantity(quantity)
                                    SocketManager.GAME_SEND_OBJECT_QUANTITY_PACKET(player, `object`)
                                }
                            }
                        }
                    }
                }
                if (position == Constant.ITEM_POS_ARME) {
                    when (`object`.getTemplate().getId())
                    //Incarnation
                    {
                        9544 -> {
                            player.setFullMorph(1, false, false)
                        }
                        9545 -> {
                            player.setFullMorph(5, false, false)
                        }
                        9546 -> {
                            player.setFullMorph(4, false, false)
                        }
                        9547 -> {
                            player.setFullMorph(3, false, false)
                        }
                        9548 -> {
                            player.setFullMorph(2, false, false)
                        }
                        10125 -> {
                            player.setFullMorph(7, false, false)
                        }
                        10126 -> {
                            player.setFullMorph(6, false, false)
                        }
                        10127 -> {
                            player.setFullMorph(8, false, false)
                        }
                        10133 -> {
                            player.setFullMorph(9, false, false)
                        }
                    }
                } else {// Tourmenteur ; on d?morphe
                    if (Constant.isIncarnationWeapon(`object`.getTemplate().getId()))
                        player.unsetFullMorph()
                }

                if (`object`.getTemplate().getId() == 2157) {
                    if (position == Constant.ITEM_POS_COIFFE){
                        player.setGfxId(if (player.getSexe() == 1) 8009 else 8006)
                        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(player.getCurMap(), (player.getId()).toLong())
                        SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(player.getCurMap(), player)
                        SocketManager.GAME_SEND_MESSAGE(player, "Has sido transformado en mercenario.")
                    } else if (position == Constant.ITEM_POS_NO_EQUIPED){
                        player.setGfxId(ModernClassRegistry.getPlayerGfxId(player.getClasse(), player.getSexe()))
                        SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(player.getCurMap(), (player.getId()).toLong())
                        SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(player.getCurMap(), player)
                        SocketManager.GAME_SEND_MESSAGE(player, "Ya no eres mercenario.")
                    }
                }
                if (`object`.getTemplate().getId() != 2157 && player.isMorphMercenaire() && position == Constant.ITEM_POS_COIFFE) {
                    player.setGfxId(ModernClassRegistry.getPlayerGfxId(player.getClasse(), player.getSexe()))
                    SocketManager.GAME_SEND_ERASE_ON_MAP_TO_MAP(player.getCurMap(), (player.getId()).toLong())
                    SocketManager.GAME_SEND_ADD_PLAYER_TO_MAP(player.getCurMap(), player)
                    SocketManager.GAME_SEND_MESSAGE(player, "Ya no eres mercenario.")
                }

                player.refreshStats()
                SocketManager.GAME_SEND_STATS_PACKET(player)
                if (player.getParty() != null)
                    SocketManager.GAME_SEND_PM_MOD_PACKET_TO_GROUP(player.getParty()!!, player)
                if (position == Constant.ITEM_POS_ARME || position == Constant.ITEM_POS_COIFFE || position == Constant.ITEM_POS_FAMILIER || position == Constant.ITEM_POS_CAPE || position == Constant.ITEM_POS_BOUCLIER || position == Constant.ITEM_POS_NO_EQUIPED)
                    SocketManager.GAME_SEND_ON_EQUIP_ITEM(player.getCurMap(), player)
                //Si mascota
                if (position == Constant.ITEM_POS_FAMILIER && player.isOnMount())
                    player.toogleOnMount()
                //Verif para los thisils de m?tier
                if (position == Constant.ITEM_POS_NO_EQUIPED && player.getObjetByPos(Constant.ITEM_POS_ARME) == null)
                    SocketManager.GAME_SEND_OT_PACKET(this, -1)
                if (position == Constant.ITEM_POS_ARME && player.getObjetByPos(Constant.ITEM_POS_ARME) != null)
                    player.getMetiers().entries.stream().filter { e -> e.value.template.isValidTool(this.player!!.getObjetByPos(Constant.ITEM_POS_ARME)!!.getTemplate().id) }.forEach { e -> SocketManager.GAME_SEND_OT_PACKET(this, e.value.template.id) }
                //Si objet de panoplie!!
                if (`object`.getTemplate().getPanoId() > 0)
                    SocketManager.GAME_SEND_OS_PACKET(player, `object`.getTemplate().getPanoId())
                if (player.getFight() != null)
                    SocketManager.GAME_SEND_ON_EQUIP_ITEM_FIGHT(player, player.getFight().getFighterByPerso(player)!!, player.getFight())
            }

            // Arranque crafteo secure muestra/oculta
            if (position == Constant.ITEM_POS_ARME || (position == Constant.ITEM_POS_NO_EQUIPED && `object`.getTemplate().getPACost() > 0)) {
                player.refreshCraftSecure(true)
            }
            // Fin crafteo secure muestra/oculta
            if(player.getFight() != null) {
                val target = (player.getFight().getFighterByPerso(player))!!
                player.getFight().getFighters(7).stream().filter { fighter -> fighter != null && fighter.getPlayer() != null }.forEach { fighter -> fighter.getPlayer()!!.send(this.player!!.getCurMap().getFighterGMPacket(this.player!!)) }
                target.setPdv(player.getCurPdv())
                target.setPdvMax(player.getMaxPdv())
                SocketManager.GAME_SEND_STATS_PACKET(player)
            }

            player.verifEquiped()
            Database.getStatics().playerData.update(player)
        } catch (e: Exception) {
            log.error("Error en movementObject", e)
            SocketManager.GAME_SEND_DELETE_OBJECT_FAILED_PACKET(this)
        }
    
            } finally {
            if(this.player!=null&&this.player!!.getFight()==null&&this.player!!.getCurMap()!=null&&frigostTitleBefore!=feature.frigost.quests.QuestEquipment.displayedTitle(this.player))
                common.SocketManager.GAME_SEND_ALTER_GM_PACKET(this.player!!.getCurMap(),this.player!!)
        }

    
    }

    fun useFragment(ItemGUID: Int) {
        val Packet = "OU"+ItemGUID+""
        objectPackets.useObject(Packet)
    }






































    fun prismLeave() {
        val player = this.player ?: return
        player.Prisme_close()
    }


    /**
     * Fin Other *
     */
    fun kick() {
        val session = this.session ?: return
        if(session.isConnected())
            session.closeNow()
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
        if (actions.get(-1) != null && GA.actionId == 1)//Si la cola no es vacío
        {
            //y el actionID elimina = Deplacement
            //int cellID = -1
            val packet = actions.get(-1)!!.packet!!.substring(5)
            val cell = java.util.regex.Pattern.compile(";").split(packet)[0].toInt()
            var list: ArrayList<Int>? = null
            try {
                list = PathFinding.getAllCaseIdAllDirrection(cell, this.player!!.getCurMap())
                //cellID = Pathfinding.getNearestCellAroundGA(this.player.getCurMap(), cell, this.player.getCurCell().getId(), null)
            } catch (e: Exception) {
                log.error("Error en removeAction", e)
            }

            //cellID == this.player.getCurCell().getId()
            if ((list != null && list.contains(this.player!!.getCurCell()!!.getId())) || gamePackets.distPecheur())// y se verrifie si el jugador = cellI
                this.player!!.getGameClient().gamePackets.gameAction((actions.get(-1))!!) // Se renvois como pide
            //Risqu? pero bueno no el elección si no se quiere ?tre emmerder con los bl?s. Parser el bueno tipo ?
            //this.player.getGameClient().gamePackets.gameAction(actions.getWaitingAccount(-1)) // On renvois comme demande
            actions.remove(-1)
        }
    }


    fun changeName(packet: String) {
        val player = this.player ?: return
        if(!player.hasItemTemplate(10860, 1)) {
            player.send("AlEr")
            player.sendMessage("Lo siento, no tienes la poción.")
            return
        }

        val name = packet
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

        if(Database.getStatics().playerData.exist(name) || !isValid) {
            player.send("AlEs")
            return
        }

        player.setName(name)
        player.send("AlEr")
        player.removeByTemplateID(10860, 1)
        SocketManager.GAME_SEND_ALTER_GM_PACKET(player.getCurMap(), player)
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
            log.error("Error en send", e)
        }
    }

    fun onMovementItemClass(`object`: GameObject, position: Int) {
        var objTemplate = `object`.getTemplate()
        if(`object`.getSortStats().isEmpty()) return
        if (position != Constant.ITEM_POS_NO_EQUIPED) {
            for (stat in `object`.getSortStats()) {
                val `val` = java.util.regex.Pattern.compile("#").split(stat)
                val effect = `val`[0].toInt(16)
                val spell = `val`[1].toInt(16)
                val modif = `val`[3].toInt(16)
                val modifi =(effect).toString()+ ";" + spell + ";" + modif
                val player = this.player!!
                SocketManager.SEND_SB_SPELL_BOOST(player, modifi)
                player.addItemClasseSpell(spell, effect, modif)
            }
        }
        else{
            for (stat in `object`.getSortStats()) {
                val `val` = java.util.regex.Pattern.compile("#").split(stat)
                val modifi =(`val`[0].toInt(16)).toString()+ ";" + `val`[1].toInt(16) + ";0"
                val player = this.player!!
                SocketManager.SEND_SB_SPELL_BOOST(player, modifi)
                player.removeItemClasseSpell(`val`[1].toInt(16))
            }
        }
    }

    // Kotlin propiedad bridges for .x syntax se Java-style accessors
    val queuePosition: Any?
        @JvmName("getQueuePosition\$bridge")
        get() = accountPackets.getQueuePosition()

    val characters: Any?
        @JvmName("getCharacters\$bridge")
        get() = accountPackets.getCharacters()

    val date: Any?
        @JvmName("getDate\$bridge")
        get() = getDate()

    val alignedBonus: Any?
        @JvmName("getAlignedBonus\$bridge")
        get() = conquestPackets.getAlignedBonus()

    val controlledInvocationForCurrentTurn: Fighter?
        @JvmName("getControlledInvocationForCurrentTurn\$bridge")
        get() = gamePackets.getControlledInvocationForCurrentTurn()

    val nextGameActionId: Int
        @JvmName("getNextGameActionId\$bridge")
        get() = gamePackets.getNextGameActionId()

    val extraInformations: Any?
        @JvmName("getExtraInformations\$bridge")
        get() = gamePackets.getExtraInformations()
}

