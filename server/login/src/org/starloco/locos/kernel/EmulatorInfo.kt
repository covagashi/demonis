package org.starloco.locos.kernel

enum class EmulatorInfo {
    RELEASE(1.02), SOFT_NAME("Demonis Login v" + RELEASE.value), HARD_NAME(
        SOFT_NAME.toString() + " para Dofus " + Config.version
    );

    private var string: String? = null
    private var value: Double = 0.0

    constructor(s: String) {
        this.string = s
    }

    constructor(d: Double) {
        this.value = d
    }

    override fun toString(): String {
        return this.string!!
    }

    companion object {
        @JvmStatic
        fun uptime(): String {
            var uptime = System.currentTimeMillis() - Config.startTime
            val jour = (uptime / (1000 * 3600 * 24)).toInt()
            uptime %= (1000 * 3600 * 24)
            val hour = (uptime / (1000 * 3600)).toInt()
            uptime %= (1000 * 3600)
            val min = (uptime / (1000 * 60)).toInt()
            uptime %= (1000 * 60)
            val sec = (uptime / 1000).toInt()

            return "${jour}j ${hour}h ${min}m ${sec}s"
        }
    }
}
