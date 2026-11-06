package game.handler

import client.Player
import common.SocketManager
import feature.dualclass.DualClassManager
import feature.modernclass.ModernClassRegistry
import feature.navigation.AutopilotManager
import feature.navigation.WorldNavigation
import game.GameClient
import game.action.GameAction
import java.util.*
import kernel.Config

/** Paquetes trasladados de `GameClient` en el sprint S05 (cuerpos sin cambios, ver `tools/audit/s05`). */
class DemonisPackets(private val client: GameClient) {
    private var action: Long get() = client.action; set(v) { client.action = v }
    private val actions: MutableMap<Int, GameAction> get() = client.actions
    private var heroQuestClient: Boolean get() = client.heroQuestClient; set(v) { client.heroQuestClient = v }
    private val interruptedAutopilotMovementActions: MutableSet<Int> get() = client.interruptedAutopilotMovementActions
    private var pendingManualMonsterGroupId: Int get() = client.pendingManualMonsterGroupId; set(v) { client.pendingManualMonsterGroupId = v }
    private var pendingManualMonsterMapId: Int get() = client.pendingManualMonsterMapId; set(v) { client.pendingManualMonsterMapId = v }
    private var pendingManualMonsterTargetAt: Long get() = client.pendingManualMonsterTargetAt; set(v) { client.pendingManualMonsterTargetAt = v }
    private var player: Player? get() = client.player; set(v) { client.player = v }

    private fun hasPendingWorldMovementAction(): Boolean {
        if (this.player == null || this.player!!.getFight() != null)
            return false
        for (action in this.actions.values) {
            if (action != null && action.actionId == 1)
                return true
        }
        return false
    }

    @Synchronized
        fun parseDemonisClientPacket(packet: String) {
        if (packet == null || this.player == null) {
            return
        }

        if (packet.startsWith("YFM|")) { feature.maging.ModernFmRuntime.receive(this.player, packet); return; }
        if (packet.startsWith("YCF|")) { feature.craft.BankCraftRuntime.receive(this.player, packet); return; } // Upstream 1.8.102 (GameClient.java:388).
        if (packet.startsWith("YPR|")) { feature.prestige.PrestigeRuntime.receive(this.player, packet); return; }
        if (packet.startsWith("YGA|")) { feature.gladiatrool.GladiaProtocol.receive(this.player, packet); return; }
        if (packet.startsWith("YKZ|")) { this.player?.let { feature.league.League.receive(it, packet) }; return; } // Sprints 44 y 45.
        if (packet.startsWith("YHV|")) { feature.hdv.HdvHistoryProtocol.receive(this.player, packet); return; }
        if (packet.startsWith("YHM|")) { feature.hdv.HdvMarketProtocol.receive(this.player, packet); return; }
        if (packet.startsWith("YIS|")) { `object`.ItemSetPreview.receive(this.player, packet); return; }
        // Upstream 1.8.102 (GameClient.java:394).
        if (packet.startsWith("YPV|")) { fight.preview.CombatPreview.receive(this.player, packet); return; }
        if (packet.startsWith("YMP|")) { feature.navigation.MapPrefetch.receive(this.player, packet); return; } // Upstream 1.8.102 (GameClient.java:395).
        // Upstream 1.8.102 (GameClient.java:396-405).
        if ("YSS1".equals(packet)) {
            val stoneOwner = this.player ?: return
            try {
                if (feature.inventory.SoulStoneSlot.migrate(stoneOwner)) client.soulStoneClient=true
                else stoneOwner.sendMessage("Migración de la piedra sin confirmar. Vuelve a conectarte antes de jugar.")
            } catch(uncertain: IllegalStateException) {
                stoneOwner.sendMessage("Migración incierta: no lo reintentes. Hace falta reiniciar limpiamente el Game.")
                client.kick()
            }
            return
        }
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
                val action = entry.value
                if (action != null && action.actionId == 1) {
                    this.interruptedAutopilotMovementActions.add(entry.key)
                }
            }
            return
        }

        if (packet.startsWith("YAM|")) {
            try {
                val groupId = (packet.substring(4)).toInt()
                val player = this.player!!
                val map = player.getCurMap()
                if (map == null || player.getFight() != null || !map.getMobGroups().containsKey(groupId)) {
                    client.clearPendingManualMonsterFightTarget()
                    return
                }

                this.pendingManualMonsterGroupId = groupId
                this.pendingManualMonsterMapId = map.getId().toInt()
                this.pendingManualMonsterTargetAt = System.currentTimeMillis()
                // Cuando el cliente no a produce ningún déplacement, el personaje puede ya ser adyacente.
                // Si no la objetivo queda mémorisée hasta a el acquittement natif de la funciona.
                if (!this.hasPendingWorldMovementAction() && !client.tryStartPendingManualMonsterFight())
                    client.clearPendingManualMonsterFightTarget()
            } catch (e: NumberFormatException) {
                client.clearPendingManualMonsterFightTarget()
            }
            return
        }

        if (packet.startsWith("YAP|")) {
            val data = java.util.regex.Pattern.compile("\\|").split(packet)
            if (data.size != 3) {
                return
            }
            try {
                val x = (data[1]).toInt()
                val y = (data[2]).toInt()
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
            val data = java.util.regex.Pattern.compile("\\|").split(packet)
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
            val data = java.util.regex.Pattern.compile("\\|").split(packet)
            if (data.size != 2) {
                return
            }
            try {
                val classId = (data[1]).toInt()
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
        val player = this.player ?: return
        if (this.player == null) {
            return
        }

        val allowed = StringBuilder()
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
                player,
                "YDC|" + player.getClasse() + "|" + player.getSecondaryClass() + "|" + allowed
        )
    }

    /**
     * Sincroniza los marcas de salida con el mismo graphe que el Autopilot.
     * Formato : YEM|mapId|dirección:celda,dirección:celda...
     */
    private fun sendDemonisEdgeState() {
        val player = this.player ?: return
        if (this.player == null || player.getFight() != null || player.getCurMap() == null || player.getCurCell() == null) {
            return
        }

        val exits = StringBuilder()
        for (exit in WorldNavigation.getReachableEdgeExits(
                player.getCurMap(),
                player.getCurCell()!!.getId()
        )) {
            if (exits.length > 0) {
                exits.append(',')
            }
            exits.append(exit.getDirection()).append(':').append(exit.getSourceCell())
        }

        SocketManager.send(
                player,
                "YEM|" + player.getCurMap().getId() + "|" + exits
        )
    }
}
