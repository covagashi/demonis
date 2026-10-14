/* Versión: 1.8.54 / Author: Demonis contributor
 * Script/File: GladiaWalletShop.java
 * Descripción: Tienda histórico, precio natifs o adaptations locales explicites.
 * Ejecutar como: Game, en una mutation transactionnelle y un diálogo Gladiatroc.
 * Contexto: Solde cuenta/servidor, jamás débit de monnaie physique ni compra EB rejoué. */
package feature.gladiatrool

import java.nio.file.*
import java.sql.*
import java.util.*
import com.fasterxml.jackson.databind.*

class GladiaWalletShop {
    class Offer {
        @JvmField var key: String? = null
        @JvmField var name: String? = null
        @JvmField var currency: String? = null
        @JvmField var reason: String? = null
        @JvmField var status: String? = null
        @JvmField var stats: String? = null
        @JvmField var template: Int = 0
        @JvmField var type: Int = 0
        @JvmField var price: Int = 0
    }

    private val offers = LinkedHashMap<String?, Offer>()

    fun offer(key: String): Offer {
        val o = offers.get(key)
        require(o != null, "Offre historique inconnue")
        return o!!
    }

    fun validateNative() {
        val npc: entity.npc.NpcTemplate? = game.world.World.world.getNPCTemplate(1453)
        require(npc != null, "Gladiatroc absent")
        for (o in offers.values) {
            val t: `object`.ObjectTemplate? = game.world.World.world.getObjTemplate(o.template)
            require(t != null && t.getType() == o.type && t.getName() == o.name && t.getStrTemplate() == o.stats, "Template historique divergent")
            if (o.currency == "GLADIATONS") require(npc!!.haveItem(o.template) && t!!.getMoney() == 16000, "Stock ou monnaie de Gladiatroc divergent")
        }
        require(game.world.World.world.getPets(11781) != null, "Definición El Palador ausente")
    }

    fun view(): MutableList<Map<String, Any?>> {
        val result = ArrayList<Map<String, Any?>>()
        for (o in offers.values) result.add(mapOf("key" to o.key, "name" to o.name, "template" to o.template, "price" to o.price, "currency" to o.currency, "reason" to o.reason, "enabled" to true))
        return result
    }

    @Throws(Exception::class)
    fun grant(c: Connection, state: GladiaState, t: GladiaRewards.Tables, account: Int, server: Int, owner: Int, inventory: String, request: String, key: String, `object`: Long, stats: String) {
        val o = offer(key)
        val nativeTemplate: `object`.ObjectTemplate? = game.world.World.world.getObjTemplate(o.template)
        require(nativeTemplate != null && nativeTemplate.getType() == o.type && nativeTemplate.getName() == o.name && nativeTemplate.getStrTemplate() == o.stats, "Template histórico modificado")
        if (o.currency == "GLADIATONS") {
            val npc: entity.npc.NpcTemplate? = game.world.World.world.getNPCTemplate(1453)
            require(npc != null && npc.haveItem(o.template) && nativeTemplate!!.getMoney() == 16000, "Stock o moneda de Gladiatroc modificado")
        }
        GladiaLegacyShop.grantObject(c, state, t, account, server, owner, inventory, request, o.template, o.price, `object`, stats, if (o.currency == "GLADIATONS") 3 else 1)
    }

    companion object {
        @JvmStatic
        fun templates(): Set<Int> = setOf(14050, 14051, 14052, 12839, 12840, 12841)

        private fun require(ok: Boolean, message: String) {
            if (!ok) throw IllegalStateException(message)
        }

        @JvmStatic
        @Throws(Exception::class)
        fun read(file: Path): GladiaWalletShop {
            val data = ObjectMapper().readTree(file.toFile())
            require(data.path("schema").isIntegralNumber && data.path("schema").asInt() == 1 && data.path("entries").isArray, "Catalogue historique absent")
            val result = GladiaWalletShop()
            for (n in data.path("entries")) {
                val o = Offer()
                o.key = n.path("key").asText(); o.name = n.path("name").asText(); o.currency = n.path("currency").asText(); o.reason = n.path("reason").asText(); o.status = n.path("status").asText(); o.stats = n.path("stats").asText()
                for (key in arrayOf("template", "price", "type")) require(n.path(key).isIntegralNumber && n.path(key).canConvertToInt(), "Entier historique requis")
                o.template = n.path("template").asInt(); o.price = n.path("price").asInt(); o.type = n.path("type").asInt()
                require(o.price > 0 && o.price <= 10000 && o.name!!.length > 0 && o.reason!!.length > 0 && setOf("DEMONIS_NATIVE", "LOCAL_PROVISIONAL").contains(o.status) && !result.offers.containsKey(o.key), "Tarifa histórica inválida")
                require(if (o.currency == "GLADIATONS") templates().contains(o.template) && o.key == "wallet-" + o.template else o.currency == "OLD_MEDALS" && setOf(12838, 12837, 12836, 11781).contains(o.template) && o.key == "old-" + o.template, "Correspondance historique inconnue")
                result.offers.put(o.key, o)
            }
            require(result.offers.size == 10, "Dix achats historiques requis")
            return result
        }
    }
}
