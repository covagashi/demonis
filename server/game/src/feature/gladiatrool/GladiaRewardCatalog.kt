/* Versión: 1.8.54 / Author: Demonis contributor
File: GladiaRewardCatalog.java. Description: Correspondances vérifiées du magasin final et tarifs documentés.
Ejecutar como: Servidor Game. Contexto: Ningún precio/template desconocido converti en zéro. */
package feature.gladiatrool

import com.fasterxml.jackson.databind.*
import java.nio.file.*
import java.util.*

class GladiaRewardCatalog {
    class Offer(n: JsonNode) {
        @JvmField val key: String = n.path("key").asText()
        @JvmField val name: String = n.path("name").asText()
        @JvmField val kind: String = n.path("kind").asText()
        @JvmField val reason: String = n.path("reason").asText()
        @JvmField val template: Int = n.path("template").asInt()
        @JvmField val price: Int = n.path("price").asInt()
        @JvmField val type: Int = n.path("type").asInt()
        @JvmField val color: Int = n.path("color").asInt()
        @JvmField val enabled: Boolean = n.path("enabled").asBoolean()
    }

    private val offers = LinkedHashMap<String, Offer>()

    fun offer(key: String): Offer {
        val offer = offers[key]
        require(offer != null && offer.enabled) { "Récompense indisponible" }
        return offer
    }

    fun validateNative() {
        for (o in offers.values) if (o.enabled) {
            val t = game.world.World.world.getObjTemplate(o.template)
            require(t != null && t.getType() == o.type && t.getName() == o.name && t.getStrTemplate().isEmpty() && t.getLevel() == 1 && t.getPod() == (if (o.type == 97) 1 else 0) && t.getConditions() == (if (o.type == 97) "PL>59" else "")) { "Catálogo nativo de recompensa ausente o divergente : " + o.key }
        }
        val pet = game.world.World.world.getPets(30402)
        require(pet != null && pet.type == 0 && pet.getJet().isEmpty()) { "Falta el Galeápagos cosmético del juego o no es neutro" }
    }

    fun view(): List<Map<String, Any>> {
        val result = ArrayList<Map<String, Any>>()
        for (o in offers.values) {
            val row = LinkedHashMap<String, Any>()
            row["key"] = o.key; row["template"] = o.template; row["name"] = o.name; row["enabled"] = o.enabled; row["price"] = o.price; row["reason"] = o.reason
            result.add(Collections.unmodifiableMap(row))
        }
        return Collections.unmodifiableList(result)
    }

    companion object {
        private fun require(ok: Boolean, message: String) {
            if (!ok) throw IllegalStateException(message)
        }

        @JvmStatic
        @Throws(Exception::class)
        fun read(file: Path): GladiaRewardCatalog {
            val root = ObjectMapper().readTree(file.toFile())
            if (!root.path("schema").isIntegralNumber || root.path("schema").asInt() != 1 || !root.path("entries").isArray || "VALIANT_MEDALS" != root.path("currency").asText() || "ACCOUNT_AND_SERVER" != root.path("scope").asText()) throw IllegalStateException("Catalogue Gladiatroc incompatible")
            val result = GladiaRewardCatalog()
            val mapping = mapOf("final-hat" to intArrayOf(30400, 16, 13220), "final-cape" to intArrayOf(30401, 17, 13219), "final-pet" to intArrayOf(30402, 18, 13218), "bouftea" to intArrayOf(30403, 97, 13222))
            for (n in root.path("entries")) {
                for (field in arrayOf("template", "price", "type", "source", "level", "pod", "gfx", "color", "chargeSpell")) require(n.path(field).isIntegralNumber && n.path(field).canConvertToInt(), "Entero de recompensa requerido : " + field)
                require(n.path("enabled").isBoolean && n.path("name").isTextual && n.path("kind").isTextual && n.path("statsTemplate").isTextual && n.path("statsTemplate").asText().isEmpty(), "Definición de recompensa inválida")
                val offer = Offer(n)
                val match = mapping[offer.key]
                require(match != null && !result.offers.containsKey(offer.key) && offer.name.length > 0 && offer.name.length <= 120 && offer.reason.length <= 250, "Recompensa desconocida o duplicada")
                require(offer.template == match!![0] && offer.type == match[1] && n.path("source").asInt() == match[2], "Correspondencia de recompensa divergente")
                require(offer.price > 0 && offer.price <= 10000 && ("LOCAL_PROVISIONAL" == n.path("status").asText() || "OFFICIAL" == n.path("status").asText()) && n.path("provenance").asText().length > 0, "Precio sin procedencia o inválido")
                require(if (offer.key == "bouftea") offer.color == 92 && n.path("chargeSpell").asInt() == 30165 else offer.color == 0, "Identidad de montura incorrecta")
                require(offer.kind == (if (offer.type == 16) "COSMETIC_HAT" else if (offer.type == 17) "COSMETIC_CAPE" else if (offer.type == 18) "COSMETIC_PET" else "EXCLUSIVE_MOUNT"), "Naturaleza de recompensa divergente")
                result.offers[offer.key] = offer
            }
            require(result.offers.size == 4, "Se requieren cuatro recompensas finales")
            return result
        }
    }
}
