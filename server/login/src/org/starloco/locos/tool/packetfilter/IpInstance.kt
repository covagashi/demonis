package org.starloco.locos.tool.packetfilter

class IpInstance {

    /**
     * Declaring config *
     */
    var connections: Int = 0
        private set
    var lastConnection: Long = 0
        private set
    var isBanned: Boolean = false
        private set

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
        this.isBanned = true
    }
}
