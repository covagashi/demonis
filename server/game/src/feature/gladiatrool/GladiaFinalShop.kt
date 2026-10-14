/* Versión 1.8.54 / Author Demonis contributor.
File GladiaFinalShop.java. Remises natives contre Valeureuses dans le commit du registre.
Contexto: Números/catálogo officiels, precio locaux documentés, ninguna publicación antes confirmación. */
package feature.gladiatrool

import java.sql.Connection

object GladiaFinalShop {
    @JvmStatic
    @Throws(Exception::class)
    fun grantCosmetic(c: Connection, state: GladiaState, tables: GladiaRewards.Tables, catalog: GladiaRewardCatalog, account: Int, server: Int, owner: Int, inventory: String, request: String, key: String, `object`: Long) {
        val offer = catalog.offer(key)
        if (offer.color != 0 || offer.type != 16 && offer.type != 17 && offer.type != 18) throw IllegalStateException("Entrega especializada de montura requerida")
        val nativeTemplate: `object`.ObjectTemplate? = game.world.World.world.getObjTemplate(offer.template)
        if (nativeTemplate == null || nativeTemplate.getType() != offer.type || nativeTemplate.getName() != offer.name || nativeTemplate.getStrTemplate().isNotEmpty()) throw IllegalStateException("Cosmético nativo ausente, divergente o no neutro")
        if (offer.type == 18) {
            val pet: entity.pet.Pet? = game.world.World.world.getPets(offer.template)
            if (pet == null || pet.type != 0 || pet.getJet().isNotEmpty()) throw IllegalStateException("Definición de la mascota cosmética ausente")
        }
        GladiaLegacyShop.grantObject(c, state, tables, account, server, owner, inventory, request, offer.template, offer.price, `object`, "", true)
    }
}
