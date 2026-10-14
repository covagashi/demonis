package other

class QuickSets(id: Int, playerId: Int, nb: Int, name: String, objects: String, icon: Int) {

    var id: Int = 0
    var playerId: Int = 0
    var nb: Int = 0
    var name: String? = null
    var objects: String? = null
    var icon: Int = 0

    init {
        this.id = id
        this.playerId = playerId
        this.nb = nb
        this.name = name
        this.objects = objects
        this.icon = icon
    }
}
