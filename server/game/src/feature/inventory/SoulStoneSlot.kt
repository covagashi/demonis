/* Version: interfaces-1492; Author: Demonis; Script/File: SoulStoneSlot.java
 * Description: Emplacement dédié, migration possédée et compatibilité QuickSets.
 * Run as: Game Java11 ; clients avec capacité YSS1 uniquement.
 * Context: Aucun nouvel objet, aucune modification des chances de capture.
 * Port de upstream 1.8.102 (feature/inventory/SoulStoneSlot.java, sprint S07). */
package feature.inventory

import client.Player
import common.SocketManager
import database.Database
import feature.frigost.quests.QuestPersistenceFence
import kernel.Constant
import `object`.GameObject
import java.util.StringJoiner
import java.util.function.ToIntBiFunction
import client.getEquippedObjects
import client.getObjetByPos

object SoulStoneSlot {
    @JvmStatic
    fun emptyStone(item: GameObject?): Boolean =
        item != null && item.getTemplate() != null && item.getTemplate().getType() == Constant.ITEM_TYPE_PIERRE_AME

    /** Écriture conditionnelle avant publication mémoire ; jamais de mutation de jets/quantité. */
    @JvmStatic
    fun migrate(player: Player, persist: ToIntBiFunction<GameObject, Int>): Boolean {
        synchronized(player) {
            QuestPersistenceFence.exclusive().use {
                check(!QuestPersistenceFence.unsafe(player.getId())) { "Migración anterior incierta; hace falta reiniciar el Game" }
                val old = player.getObjetByPos(Constant.ITEM_POS_ARME)
                if (old == null || !emptyStone(old)) return true
                val destination = if (player.getObjetByPos(Constant.ITEM_POS_PIERRE_AME) == null)
                    Constant.ITEM_POS_PIERRE_AME else Constant.ITEM_POS_NO_EQUIPED
                val saved = persist.applyAsInt(old, destination)
                if (saved < 0) {
                    QuestPersistenceFence.begin(player.getId(), setOf(old.getGuid()))
                    error("Migración SQL incierta: hace falta reiniciar el Game y se bloquea el guardado de este objeto")
                }
                if (saved != 1) return false
                old.publishSoulPosition(Constant.ITEM_POS_ARME, destination)
                return true
            }
        }
    }

    @JvmStatic
    fun migrate(player: Player): Boolean {
        val old = player.getObjetByPos(Constant.ITEM_POS_ARME)
        if (old == null || !emptyStone(old)) return true
        if (player.getFight() != null || player.getExchangeAction() != null) return false
        if (!migrate(player, ToIntBiFunction { item, destination -> Database.getStatics().objectData.migrateSoulPosition(item, destination) })) return false
        SocketManager.GAME_SEND_OBJET_MOVE_PACKET(player, old)
        SocketManager.GAME_SEND_STATS_PACKET(player)
        SocketManager.GAME_SEND_OT_PACKET(player.getGameClient(), -1)
        return true
    }

    /** Les anciens ensembles n'expriment pas le slot17 : ils ne le vident jamais implicitement. */
    @JvmStatic
    fun normalize(player: Player, source: Map<Int, Long>): MutableMap<Int, Long> {
        val result = HashMap(source)
        val weapon = result[Constant.ITEM_POS_ARME]
        val old = if (weapon == null) null else player.getItems()[weapon]
        if (weapon != null && emptyStone(old)) {
            require(!result.containsKey(Constant.ITEM_POS_PIERRE_AME)) { "Piedra antigua y casilla dedicada ambiguas" }
            result.remove(Constant.ITEM_POS_ARME)
            val currentWeapon = player.getObjetByPos(Constant.ITEM_POS_ARME)
            if (currentWeapon != null && !emptyStone(currentWeapon))
                result[Constant.ITEM_POS_ARME] = currentWeapon.getGuid()
            result[Constant.ITEM_POS_PIERRE_AME] = weapon
        }
        if (!result.containsKey(Constant.ITEM_POS_PIERRE_AME)) {
            val equipped = player.getObjetByPos(Constant.ITEM_POS_PIERRE_AME)
            result[Constant.ITEM_POS_PIERRE_AME] = equipped?.getGuid() ?: 0L
        }
        for ((pos, guid) in result) {
            require(!(pos < 0 || pos > Constant.ITEM_POS_PIERRE_AME
                    || guid < 0 || guid == 0L && pos != Constant.ITEM_POS_PIERRE_AME)) { "Casilla de conjunto no válida" }
            if (guid == 0L) continue // Choix explicite « aucun » du nouvel ensemble.
            val item = player.getItems()[guid]
            require(!(item == null || item.getTemplate().getType() == 113
                    || !Constant.isValidPlaceForItem(item.getTemplate(), pos))) { "Objeto ausente o incompatible" }
        }
        val unique = HashSet<Long>()
        for (guid in result.values) require(guid == 0L || unique.add(guid)) { "GUID repetido en el conjunto" }
        return result
    }

    @JvmStatic
    fun readSet(player: Player, text: String?): MutableMap<Int, Long> {
        require(text != null && text.length <= 2000) { "Conjunto demasiado largo" }
        val parsed = HashMap<Int, Long>()
        for (entry in text.split(";")) {
            if (entry.isEmpty()) continue
            val fields = entry.split(",")
            require(fields.size == 2) { "Conjunto mal formado" }
            require(parsed.put(fields[1].toInt(), fields[0].toLong()) == null) { "Casilla repetida" }
        }
        return normalize(player, parsed)
    }

    @JvmStatic
    fun snapshot(player: Player): String {
        val items = ArrayList(player.getEquippedObjects())
        items.sortBy { it.getPosition() }
        val out = StringJoiner(";")
        var stone = false
        for (item in items) if (item.getPosition() >= 0 && item.getPosition() <= Constant.ITEM_POS_PIERRE_AME) {
            out.add(item.getGuid().toString() + "," + item.getPosition())
            stone = stone or (item.getPosition() == Constant.ITEM_POS_PIERRE_AME)
        }
        if (!stone) out.add("0," + Constant.ITEM_POS_PIERRE_AME)
        return out.toString()
    }
}
