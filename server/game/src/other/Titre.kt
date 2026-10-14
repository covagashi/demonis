package other

class Titre(id: Int, name: String, price: Int, conditions: String?) {

    var id: Int = 0
        private set
    var name: String? = null
        private set
    var price: Int = 0
        private set
    var conditions: String? = null
        private set

    init {
        this.id = id
        this.name = name
        this.price = price
        this.conditions = conditions
    }
}
