package game.filter;

import java.util.HashMap;

class PacketFilter {

    private val maxConnections: Int = 16
    private val restrictedTime: Int = 1000
    private val ipInstances: MutableMap<String, IpInstance> = HashMap()
    private var safe: Boolean = false

    @Synchronized
    private fun safeCheck(ip: String): Boolean {
        return unSafeCheck(ip)
    }

    private fun unSafeCheck(ip: String): Boolean {
        val ipInstance = find(ip)

        if (ipInstance.isBanned()) {
            return false
        } else {
            ipInstance.addConnection()

            if (ipInstance.getLastConnection() + this.restrictedTime >= System.currentTimeMillis()) {
                if (ipInstance.getConnections() < this.maxConnections)
                    return true
                else {
                    ipInstance.ban()
                    return false
                }
            } else {
                ipInstance.updateLastConnection()
                ipInstance.resetConnections()
            }
            return true
        }
    }

    fun authorizes(ip: String): Boolean {
        return if (safe) safeCheck(ip) else unSafeCheck(ip)
    }

    fun activeSafeMode(): PacketFilter {
        this.safe = true
        return this
    }

    private fun find(ip: String): IpInstance {
        var ip = ip
        ip = clearIp(ip)

        val result = ipInstances[ip]
        if (result != null)
            return result

        val newInstance = IpInstance()
        ipInstances[ip] = newInstance
        return newInstance
    }

    private fun clearIp(ip: String): String {
        return if (ip.contains(":")) ip.javaSplit(":")[0] else ip
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

