package fight

/**
 * Upstream 1.14.8 (CollectorDropPolicy.java:4): el porcentaje de botín del recaudador conserva
 * los decimales, como el de los jugadores. Antes un 0,5 % se volvía 0.
 */
object CollectorDropPolicy {
    @JvmStatic
    fun chance(percent: Double, prospecting: Int): Double {
        if (!percent.isFinite() || percent <= 0 || prospecting <= 0) return 0.0
        return Math.min(100.0, percent * (prospecting / 100.0))
    }
}
