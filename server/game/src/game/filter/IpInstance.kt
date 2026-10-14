package game.filter;

class IpInstance {

    /**
     * Declaring config *
     */
    private var connections: Int = 0
    private var lastConnection: Long = 0
    private var banned: Boolean = false

    fun addConnection() {
        this.connections++
    }

    fun resetConnections() {
        this.connections = 0
    }

    fun updateLastConnection() {
        this.lastConnection = System.currentTimeMillis()
    }

    fun ban() {
        this.banned = true
    }

    fun isBanned(): Boolean {
        return this.banned
    }

    fun getLastConnection(): Long {
        return lastConnection
    }

    fun getConnections(): Int {
        return connections
    }
}
