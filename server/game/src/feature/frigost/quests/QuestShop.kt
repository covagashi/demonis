package feature.frigost.quests

import java.util.*
import feature.frigost.quests.QuestTransactionStore.*

/** Server-issued, single-use diálogo tickets. No cliente-selected price or GUID. */
object QuestShop {
    class InsufficientCurrency : IllegalStateException("Cantidad insuficiente de la moneda pedida. Consulta el precio indicado en la oferta.")

    const val VALID_MS: Long = 60000

    class Ticket(player: Int, account: Int, question: Int, now: Long) {
        @JvmField val player: Int = player
        @JvmField val account: Int = account
        @JvmField val question: Int = question
        @JvmField val issued: Long = now
        @JvmField val key: String = "shop:" + UUID.randomUUID()
        var consumed: Boolean = false
            internal set
    }

    @JvmStatic
    fun issue(player: Int, account: Int, question: Int, now: Long): Ticket {
        if (player <= 0 || account <= 0 || question <= 0) throw IllegalArgumentException("Invalid merchant ticket")
        return Ticket(player, account, question, now)
    }

    @JvmStatic
    @Synchronized
    fun consume(ticket: Ticket?, player: Int, account: Int, question: Int, now: Long): String {
        if (ticket == null || ticket.consumed || ticket.player != player || ticket.account != account || ticket.question != question || now < ticket.issued || now - ticket.issued > VALID_MS) throw IllegalStateException("Merchant offer expired or already used")
        ticket.consumed = true
        return ticket.key
    }

    @JvmStatic
    fun plan(offer: QuestCatalog.ShopOffer?, facts: QuestCriteria.Facts, inventory: List<Item>, factory: QuestItemPlanner.Factory): List<ItemChange> {
        return plan(offer, facts, inventory, factory, 0)
    }

    @JvmStatic
    fun plan(offer: QuestCatalog.ShopOffer?, facts: QuestCriteria.Facts, inventory: List<Item>, factory: QuestItemPlanner.Factory, kamas: Long): List<ItemChange> {
        if (offer == null || offer.quantity <= 0 || offer.quantity > QuestItemPlanner.MAX_STACK || !QuestCriteria.parse(offer.criterion).evaluate(facts)) throw IllegalStateException("Merchant offer unavailable")
        offer.validateCost()
        if (offer.ingredients!!.isNotEmpty()) {
            for (cost in offer.ingredients!!.entries) {
                var held = 0L
                for (item in inventory) if (item.template == cost.key && item.position == -1) held = Math.addExact(held, item.quantity.toLong())
                if (held < cost.value!!) throw InsufficientCurrency()
            }
            return QuestItemPlanner.plan(inventory, offer.ingredients!!.mapValues { it.value!! }, Collections.singletonMap(offer.template, offer.quantity.toLong()), factory)
        }
        if (offer.kamas) {
            if (offer.currency != 0 || kamas < offer.price) throw IllegalStateException("No hay suficientes kamas para esta compra.")
            return QuestItemPlanner.plan(inventory, Collections.emptyMap(), Collections.singletonMap(offer.template, offer.quantity.toLong()), factory)
        }
        var balance = 0L
        for (item in inventory) if (item.template == offer.currency && item.position == -1) balance = Math.addExact(balance, item.quantity.toLong())
        if (balance < offer.price) throw InsufficientCurrency()
        return QuestItemPlanner.plan(inventory, Collections.singletonMap(offer.currency, offer.price), Collections.singletonMap(offer.template, offer.quantity.toLong()), factory)
    }
}
