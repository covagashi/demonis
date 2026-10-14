package database.dynamics.data

import com.zaxxer.hikari.HikariDataSource
import database.dynamics.AbstractDAO
import kernel.Constant

import java.sql.SQLException

class ZaapiData(dataSource: HikariDataSource) : AbstractDAO<Any>(dataSource) {

    override fun load(obj: Any?) {
    }

    override fun update(obj: Any): Boolean {
        return false
    }

    fun load(): Int {
        var result: Result? = null
        var i = 0
        var Bonta = ""
        var Brak = ""
        var Neutre = ""
        try {
            result = getData("SELECT mapid, align from zaapi")
            val RS = result!!.resultSet
            while (RS!!.next()) {
                if (RS.getInt("align") == Constant.ALIGNEMENT_BONTARIEN) {
                    Bonta += RS.getString("mapid")
                    if (!RS.isLast)
                        Bonta += ","
                } else if (RS.getInt("align") == Constant.ALIGNEMENT_BRAKMARIEN) {
                    Brak += RS.getString("mapid")
                    if (!RS.isLast)
                        Brak += ","
                } else {
                    Neutre += RS.getString("mapid")
                    if (!RS.isLast)
                        Neutre += ","
                }
                i++
            }
            Constant.ZAAPI[Constant.ALIGNEMENT_BONTARIEN] = Bonta
            Constant.ZAAPI[Constant.ALIGNEMENT_BRAKMARIEN] = Brak
            Constant.ZAAPI[Constant.ALIGNEMENT_NEUTRE] = Neutre
        } catch (e: SQLException) {
            super.sendError("ZaapiData load", e)
        } finally {
            close(result)
        }
        return i
    }
}
