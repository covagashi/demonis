package org.starloco.locos.tool.packetfilter

import org.starloco.locos.kernel.Console
import java.util.HashMap
import java.util.concurrent.TimeUnit

class PacketFilter {

    private val maxConnections: Int = 16
    private val restrictedTime: Int = 8000
    private val ipInstances: MutableMap<String, IpInstance> = HashMap()
    private var safe: Boolean = false

    @Synchronized
    fun safeCheck(ip: String): Boolean {
        return unSafeCheck(ip)
    }

    fun unSafeCheck(ip: String): Boolean {
        val ipInstance = find(ip)

        if (ipInstance.isBanned) {
            Console.instance!!.write("la ip $ip ha intentado conectarse estando baneada")
            return false
        } else {
            ipInstance.addConnection()

            if (ipInstance.lastConnection + this.restrictedTime >= System.currentTimeMillis()) {
                if (ipInstance.connections < this.maxConnections) {
                    return true
                } else {
                    Console.instance!!.write("la ip $ip ha sido baneada por intentos fraudulentos")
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
        val clearIp = clearIp(ip)

        val found = ipInstances[clearIp]
        if (found != null)
            return found

        val result = IpInstance()
        ipInstances[clearIp] = result
        return result
    }

    private fun clearIp(ip: String): String {
        return if (ip.contains(":")) ip.split(":")[0] else ip
    }
}
