/*
Versión: 1.0.121-r16
Author: Demonis contributor
Script/File: DualClassManager.kt
Descripción: Gestiona la clase secondaire en préservant los niveles de hechizos persistés durante la réconciliation TwinClass.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / MariaDB / servidor 64 bits
*/
package feature.dualclass

import client.Player
import common.SocketManager
import database.Database
import kernel.Config
import kernel.Constant
import feature.modernclass.ModernClassRegistry
import feature.modernclass.ModernSpellRegistry

import java.util.HashMap
import java.util.HashSet
import client.getSortStatBySortIfHas
import client.learnSpell
import client.removeSpellsAndRefund

class DualClassManager private constructor() {

    fun isValidSecondaryClass(player: Player?, secondaryClass: Int): Boolean {
        if (player == null || !ModernClassRegistry.isPlayableClass(secondaryClass)) {
            return false
        }
        if (secondaryClass == player.getClasse()) {
            return false
        }
        return !isForbiddenPair(player.getClasse(), secondaryClass)
    }

    @Synchronized
    fun chooseSecondaryClass(player: Player?, secondaryClass: Int): Boolean {
        if (!Config.INSTANCE.DUAL_CLASS_ENABLED || player == null) {
            return false
        }

        if (player.getSecondaryClass() != 0) {
            player.sendMessage("<b>Doble clase :</b> ya hay una clase secundaria definida.")
            return false
        }

        if (!isValidSecondaryClass(player, secondaryClass)) {
            player.sendMessage("<b>Clase doble :</b> combinación inválida o prohibida.")
            return false
        }

        player.setSecondaryClass(secondaryClass)
        ensureSpells(player, false)
        Database.getStatics().playerData.updateSecondaryClass(player)
        Database.getStatics().playerData.update(player)
        SocketManager.GAME_SEND_SPELL_LIST(player)
        player.sendMessage("<b>Double classe active :</b> " + player.getClasse() + " / " + secondaryClass + ".")
        return true
    }

    /**
     * Elimina la clase secondaire y todos sus hechizos de clase.
     * Los puntos investis para sufrir estos hechizos su rendus al personaje.
     */
    @Synchronized
    fun removeSecondaryClass(player: Player?): Boolean {
        if (player == null) {
            return false
        }

        if (player.getFight() != null) {
            player.sendMessage("<b>Doble clase :</b> la eliminación es imposible durante un combate.")
            return false
        }

        val secondaryClass = player.getSecondaryClass()
        if (!ModernClassRegistry.isPlayableClass(secondaryClass)) {
            player.sendMessage("<b>Doble clase :</b> no hay clase secundaria definida.")
            return false
        }

        val secondarySpells = getClassSpellIds(secondaryClass)
        // Protección suplementario : nunca e quitar un hechizo appartenant también
        // a la clase principal, aunque una dada de clase devenait incohérente.
        secondarySpells.removeAll(getClassSpellIds(player.getClasse()))

        val refunded = player.removeSpellsAndRefund(secondarySpells, false)
        player.setSecondaryClass(0)

        Database.getStatics().playerData.updateSecondaryClass(player)
        Database.getStatics().playerData.update(player)
        SocketManager.GAME_SEND_SPELL_LIST(player)
        SocketManager.GAME_SEND_STATS_PACKET(player)

        player.sendMessage("<b>Double classe supprimee :</b> " + refunded + " punto(s) de hechizos reembolsado(s).")
        return true
    }

    fun ensureSpells(player: Player?, save: Boolean) {
        if (player == null) {
            return
        }

        // Una clase moderno principal creada con la fondation r3 puede reconectarse
        // después de el installation del catálogo. Se completa entonces sus hechizos sin modificar
        // el comportement de doce clases históricos.
        if (ModernSpellRegistry.hasSpellSet(player.getClasse())) {
            ensureClassSpells(player, player.getClasse())
        }

        if (Config.INSTANCE.DUAL_CLASS_ENABLED) {
            val secondaryClass = player.getSecondaryClass()
            if (isValidSecondaryClass(player, secondaryClass)) {
                ensureClassSpells(player, secondaryClass)
            }
        }

        if (save) {
            Database.getStatics().playerData.update(player)
        }
    }

    private fun ensureClassSpells(player: Player, classId: Int) {
        val preservedLevels = HashMap<Int, Int>()

        // El carga desde la DB a ya restaurado los niveles réellement investis.
        // El añadido de hechizos manquants de una clase secondaire nunca debe los ramener al nivel 1.
        for (spellId in getClassSpellIds(classId)) {
            val current = player.getSortStatBySortIfHas(spellId)
            if (current != null) {
                preservedLevels.put(spellId, current.level)
            }
        }

        for (spellId in Constant.getStartSorts(classId).keys) {
            if (player.getSortStatBySortIfHas(spellId) == null) {
                player.learnSpell(spellId, 1, false, false, false)
            }
        }

        for (level in 1..player.getLevel()) {
            Constant.onLevelUpSpells(player, level, classId, false)
        }

        // Constant.onLevelUpSpells utilise le chemin historique learnSpell(..., learn=false),
        // que reemplaza una entrada existante. Se restaura así que explícitamente los niveles DB
        // después haber uniquement completado los hechizos ausentes de la clase.
        for (entry in preservedLevels.entries) {
            val current = player.getSortStatBySortIfHas(entry.key)
            if (current == null || current.level != entry.value) {
                player.learnSpell(entry.key, entry.value, false, false, false)
            }
        }
    }


    fun onLevelUp(player: Player?, level: Int) {
        if (!Config.INSTANCE.DUAL_CLASS_ENABLED || player == null) {
            return
        }

        val secondaryClass = player.getSecondaryClass()
        if (isValidSecondaryClass(player, secondaryClass)) {
            Constant.onLevelUpSpells(player, level, secondaryClass, true)
        }
    }

    /**
     * Vuelve el juntos completo de hechizos natifs de una clase 1.43.7,
     * incluido el hechizo de Dopeul de nivel 200.
     */
    private fun getClassSpellIds(classId: Int): MutableSet<Int> {
        if (ModernSpellRegistry.hasSpellSet(classId)) {
            return HashSet(ModernSpellRegistry.getClassSpellIds(classId))
        }

        val spellIds: IntArray

        when (classId) {
            1 -> spellIds = intArrayOf(3,6,17,4,2,1,9,18,20,14,19,5,16,8,12,11,10,7,15,13,1901)
            2 -> spellIds = intArrayOf(34,21,23,26,22,35,28,37,30,27,24,33,25,38,36,32,29,39,40,31,1902)
            3 -> spellIds = intArrayOf(51,43,41,49,42,47,48,45,53,46,52,44,50,54,55,56,58,59,57,60,1903)
            4 -> spellIds = intArrayOf(61,72,65,66,68,63,74,64,79,78,71,62,69,77,73,67,70,75,76,80,1904)
            5 -> spellIds = intArrayOf(82,81,83,84,100,92,88,93,85,96,98,86,89,90,87,94,99,95,91,97,1905)
            6 -> spellIds = intArrayOf(102,103,105,109,113,111,104,119,101,107,116,106,117,108,115,118,110,112,114,120,1906)
            7 -> spellIds = intArrayOf(125,128,121,124,122,126,127,123,130,131,132,133,134,135,129,136,137,138,139,140,1907)
            8 -> spellIds = intArrayOf(143,141,142,144,145,146,147,148,154,150,151,155,152,153,149,156,157,158,160,159,1908)
            9 -> spellIds = intArrayOf(161,169,164,163,165,172,167,168,162,170,171,166,173,174,176,175,178,177,179,180,1909)
            10 -> spellIds = intArrayOf(183,200,193,198,195,182,192,197,189,181,199,191,186,196,190,194,185,184,188,187,1910)
            11 -> spellIds = intArrayOf(432,431,434,444,449,436,437,439,433,443,440,442,441,445,438,446,447,448,435,450,1911)
            12 -> spellIds = intArrayOf(686,692,687,689,690,691,688,693,694,695,696,697,698,699,700,701,702,703,704,705,1912)
            else -> spellIds = intArrayOf()
        }

        val result = HashSet<Int>()
        for (spellId in spellIds) {
            result.add(spellId)
        }
        return result
    }

    private fun isForbiddenPair(primaryClass: Int, secondaryClass: Int): Boolean {
        val configured = Config.INSTANCE.DUAL_CLASS_FORBIDDEN_PAIRS
        if (configured == null || configured.trim().isEmpty()) {
            return false
        }

        val direct = primaryClass.toString() + "-" + secondaryClass
        val reverse = secondaryClass.toString() + "-" + primaryClass

        for (pair in configured.javaSplit(",")) {
            val normalized = pair.trim()
            if (direct == normalized || reverse == normalized) {
                return true
            }
        }
        return false
    }

    companion object {
        @JvmField
        val INSTANCE = DualClassManager()
        private const val SPELL_LEVEL_PRESERVATION = "DUAL_CLASS_PRESERVE_SPELL_LEVELS_1577"
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

