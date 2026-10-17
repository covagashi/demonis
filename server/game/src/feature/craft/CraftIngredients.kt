// Port de upstream 1.8.102 (feature/craft/CraftIngredients.java, sprint S07).
package feature.craft

import java.util.TreeMap

/** Pure allocation; no player, World, DAO, XP or network mutation. */
object CraftIngredients {
    class Stock(@JvmField val id: Long, @JvmField val template: Int, @JvmField val quantity: Int, @JvmField val bank: Boolean)

    // En Java el constructor es de paquete; Kotlin no tiene ese nivel y `internal` está prohibido.
    class Take(@JvmField val stock: Stock, @JvmField val quantity: Int)

    @JvmStatic
    fun allocate(recipe: Map<Int, Int>, available: Collection<Stock>): List<Take> {
        require(recipe.isNotEmpty()) { "Recette vide." }
        val ordered = ArrayList(available)
        ordered.sortWith(compareBy<Stock> { it.bank }.thenBy { it.id })
        val ids = HashSet<Long>()
        for (s in ordered) require(s.id > 0 && s.quantity > 0 && ids.add(s.id)) { "Stock incohérent." }
        val result = ArrayList<Take>()
        for ((template, need) in TreeMap(recipe)) {
            var remaining = need
            require(remaining > 0) { "Recette invalide." }
            for (s in ordered) {
                if (s.template == template && remaining > 0) {
                    val n = Math.min(remaining, s.quantity)
                    result.add(Take(s, n))
                    remaining -= n
                }
            }
            require(remaining == 0) { "Ressources insuffisantes dans le sac et la banque." }
        }
        return result
    }
}
