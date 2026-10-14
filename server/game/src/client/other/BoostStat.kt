package client.other;

class BoostStat(var inicio: Int, var cost: Int, var puntos: Int) {

    /*public BoostDefecto getBoostDefecto()
    {
        return client.other.BoostStat.BoostDefecto;
    }*/
    class BoostDefecto(private val inicio: Int, private val cost: Int, private val puntos: Int)

    companion object {
        private var _inicio = 0
        private var _cost = 1
        private var _puntos = 1

        @JvmField
        val BoostDefecto: BoostStat = BoostStat(_inicio, _cost, _puntos)
    }
}
