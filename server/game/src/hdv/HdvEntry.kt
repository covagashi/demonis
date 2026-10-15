package hdv

import `object`.GameObject

class HdvEntry(id: Int, price: Int, amount: Byte, owner: Int, val gameObject: GameObject?) : Comparable<HdvEntry> {

    @JvmField
    var buy: Boolean = false
    var id: Int = 0
    var hdvId: Int = 0
    var lineId: Int = 0
    val owner: Int = owner
    val price: Int = price
    private val amount: Byte = amount            //En el formato : 1=1 2=10 3=100
    var sellerPlayer: Int = 0
        set(id) {
            if (id < 0) throw IllegalArgumentException("Seller")
            field = id
        }
    var saleKey: String = java.util.UUID.randomUUID().toString()
        set(key) {
            if (!key.matches("[a-fA-F0-9-]{36}".toRegex())) throw IllegalArgumentException("Sale identity")
            field = key
        }

    init {
        this.id = id
    }

    fun getAmount(ok: Boolean): Byte {
        if (ok)
            return (Math.pow(10.0, amount.toDouble()) / 10).toInt().toByte()
        else
            return this.amount
    }

    fun parseToEL(): String {
        val toReturn = StringBuilder()
        val count = getAmount(true)//Transfére en el formato (1,10,100) el importe que etait en el formato (1,2,3)

        toReturn.append(this.lineId).append(";").append(count).append(";").append(this.gameObject!!.template.id).append(";").append(this.gameObject.parseStatsString()).append(";").append(this.price).append(";350")//350 = tiempo quedando
        return toReturn.toString()
    }

    fun parseToEmK(): String {
        val toReturn = StringBuilder()
        val count = getAmount(true)//Transfére en el formato (1,10,100) el importe que etait en el formato (1,2,3)
        // DEMONIS_HDV_EMK_LINE_ID_1542
        // EL y el anulación identifient una ofrece vendeur por su lineId.
        // EmK debe usar el mismo identificador para evitar una entree local fantome después varios ciclos retirada/remise en venta.
        toReturn.append(this.lineId).append("|").append(count).append("|").append(this.gameObject!!.template.id).append("|").append(this.gameObject.parseStatsString()).append("|").append(this.price).append("|350")//350 = tiempo quedando
        return toReturn.toString()
    }

    override fun compareTo(o: HdvEntry): Int {
        val celuiCi = this.price
        val autre = o.price
        if (autre > celuiCi) {
            return -1
        } else if (autre < celuiCi) {
            return 1
        }
        return 0
    }
}
