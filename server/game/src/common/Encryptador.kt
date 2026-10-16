package common;

import area.map.GameCase;
import area.map.GameMap;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("common.Encryptador")

class Encryptador {

    private val HASH = charArrayOf(
            'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'i', 'j', 'k', 'l', 'm', 'n', 'o',
            'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z', 'A', 'B', 'C', 'D', 'E',
            'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U',
            'V', 'W', 'X', 'Y', 'Z', '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '-', '_'
    )

    private val HEX_CHARS = charArrayOf(
            '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'A', 'B', 'C', 'D', 'E', 'F'
    )

    fun decifrarMapData(key2: String, preData: String): String {
        var key = key2
        var data = preData
        try {
            key = prepareKey(key)
            data = decypherData(preData, key, checksum(key).toString())
        } catch (ignored: Exception) {
        }
        return data
    }

    fun prepareKey(d: String): String {
        val loc3 = StringBuilder()
        var loc4 = 0
        while (loc4 < d.length) {
            loc3.append(d.substring(loc4, loc4 + 2).toInt(16).toChar())
            loc4 += 2
        }
        return unescape(loc3.toString())
    }

    private fun checksum(s: String): Char {
        var loc3 = 0
        var loc4 = 0
        while (loc4 < s.length) {
            loc3 += s.codePointAt(loc4) / 16
            loc4++
        }
        return HEX_CHARS[loc3 / 16]
    }

    fun decypherData(d: String, k: String, checksum: String): String {
        val c = checksum.toInt(16) * 2
        val loc5 = StringBuilder()
        val loc6 = k.length
        var loc7 = 0
        var loc9 = 0
        while (loc9 < d.length) {
            loc5.append((d.substring(loc9, loc9 + 2).toInt(16)
                    xor k.codePointAt((loc7 + c) % loc6)).toChar())
            loc7++
            loc9 += 2
        }
        return unescape(loc5.toString())
    }

    private fun unescape(s1: String): String {
        var s = s1
        try {
            s = URLDecoder.decode(s, StandardCharsets.UTF_8.toString())
        } catch (ignored: Exception) {
        }
        return s
    }

    fun decompilarMapaData(mapa: GameMap) {
        try {
            var activo: Boolean
            var lineaDeVista: Boolean
            var tieneObjInteractivo: Boolean
            var caminable: Byte
            var level: Byte
            var slope: Byte
            var objInteractivo: Short
            var f: Short = 0
            while (f < mapa.getMapData()!!.length) {
                val celdaData = StringBuilder(mapa.getMapData()!!.substring(f.toInt(), f + 10))
                val celdaInfo = ArrayList<Byte>()
                for (i in 0 until celdaData.length) {
                    celdaInfo.add(getNumeroPorValorHash(celdaData[i]))
                }
                activo = ((celdaInfo[0].toInt() and 32) shr 5) != 0
                lineaDeVista = (celdaInfo[0].toInt() and 1) != 0
                tieneObjInteractivo = ((celdaInfo[7].toInt() and 2) shr 1) != 0
                caminable = ((celdaInfo[2].toInt() and 56) shr 3).toByte() // 0 = no, 1 = medio, 4 = si
                level = (celdaInfo[1].toInt() and 15).toByte()
                slope = ((celdaInfo[4].toInt() and 60) shr 2).toByte()
                objInteractivo = (((celdaInfo[0].toInt() and 2) shl 12)
                        + ((celdaInfo[7].toInt() and 1) shl 12)
                        + (celdaInfo[8].toInt() shl 6)
                        + celdaInfo[9]).toShort()
                val celdaID = f / 10
                var movemiento = true
                if (caminable.toInt() == 0) {
                    movemiento = false
                }
                val celda = GameCase(
                        mapa,
                        celdaID,
                        movemiento,
                        lineaDeVista,
                        level,
                        slope,
                        activo,
                        if (tieneObjInteractivo) objInteractivo.toInt() else -1
                )
                mapa.addCases(celda)
                if (tieneObjInteractivo && objInteractivo.toInt() != -1) {
                    if (mapa.trabajos != null) {
                        getTrabajosPorOI(objInteractivo.toInt(), mapa.trabajos)
                    }
                }
                f = (f + 10).toShort()
            }
        } catch (e: Exception) {
            log.error("Error en decompilarMapaData", e)
        }
    }

    fun getNumeroPorValorHash(c: Char): Byte {
        for (a in HASH.indices) {
            if (HASH[a] == c) {
                return a.toByte()
            }
        }
        return -1
    }

    private fun noRepetirEnArray(array: ArrayList<Int>, i: Int) {
        if (!array.contains(i)) {
            array.add(i)
            array.trimToSize()
        }
    }

    fun getTrabajosPorOI(oi: Int, array: ArrayList<Int>) {
        when (oi) {
            7019 -> noRepetirEnArray(array, 23)
            7013 -> {
                noRepetirEnArray(array, 17)
                noRepetirEnArray(array, 149)
                noRepetirEnArray(array, 148)
                noRepetirEnArray(array, 15)
                noRepetirEnArray(array, 16)
                noRepetirEnArray(array, 147)
            }
            7018 -> noRepetirEnArray(array, 110)
            7028 -> noRepetirEnArray(array, 151)
            7022 -> noRepetirEnArray(array, 135)
            7023 -> noRepetirEnArray(array, 134)
            7024 -> noRepetirEnArray(array, 133)
            7025 -> noRepetirEnArray(array, 132)
            7001 -> {
                noRepetirEnArray(array, 109)
                noRepetirEnArray(array, 27)
            }
            7016, 7014 -> noRepetirEnArray(array, 63)
            7015 -> {
                noRepetirEnArray(array, 123)
                noRepetirEnArray(array, 64)
            }
            7036 -> {
                noRepetirEnArray(array, 165)
                noRepetirEnArray(array, 166)
                noRepetirEnArray(array, 167)
            }
            7011 -> {
                noRepetirEnArray(array, 13)
                noRepetirEnArray(array, 14)
            }
            7037 -> {
                noRepetirEnArray(array, 163)
                noRepetirEnArray(array, 164)
            }
            7002 -> noRepetirEnArray(array, 32)
            7005 -> noRepetirEnArray(array, 48)
            7003 -> noRepetirEnArray(array, 101)
            7008, 7009, 7010 -> {
                noRepetirEnArray(array, 12)
                noRepetirEnArray(array, 11)
            }
            7039 -> {
                noRepetirEnArray(array, 182)
                noRepetirEnArray(array, 171)
            }
            7038 -> {
                noRepetirEnArray(array, 169)
                noRepetirEnArray(array, 168)
            }
            7007 -> {
                noRepetirEnArray(array, 47)
                noRepetirEnArray(array, 122)
            }
            7012 -> {
                noRepetirEnArray(array, 18)
                noRepetirEnArray(array, 19)
                noRepetirEnArray(array, 20)
                noRepetirEnArray(array, 21)
                noRepetirEnArray(array, 65)
                noRepetirEnArray(array, 66)
                noRepetirEnArray(array, 67)
                noRepetirEnArray(array, 142)
                noRepetirEnArray(array, 143)
                noRepetirEnArray(array, 144)
                noRepetirEnArray(array, 145)
                noRepetirEnArray(array, 146)
            }
            7020 -> {
                noRepetirEnArray(array, 1)
                noRepetirEnArray(array, 113)
                noRepetirEnArray(array, 115)
                noRepetirEnArray(array, 116)
                noRepetirEnArray(array, 117)
                noRepetirEnArray(array, 118)
                noRepetirEnArray(array, 119)
                noRepetirEnArray(array, 120)
            }
            7027 -> noRepetirEnArray(array, 156)
        }
    }
}
