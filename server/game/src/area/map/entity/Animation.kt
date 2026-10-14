package area.map.entity

class Animation(id: Int, animId: Int, name: String, area: Int, action: Int, size: Int) {

    var id: Int = id
        private set
    var animationId: Int = animId
        private set
    var name: String = name
        private set
    var area: Int = area
        private set
    var action: Int = action
        private set
    var size: Int = size
        private set

    fun prepareToGA(): String {
        return this.animationId.toString() + "," + this.area + "," + this.action + "," + this.size
    }
}
