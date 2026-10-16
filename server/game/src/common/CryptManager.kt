package common;

import area.map.GameCase;
import area.map.GameMap;
import ch.qos.logback.classic.Logger;
import database.dynamics.AbstractDAO;
import org.slf4j.LoggerFactory;

import java.io.UnsupportedEncodingException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;

private val log = LoggerFactory.getLogger("common.CryptManager")

class CryptManager {

    private val HEX_CHARS = charArrayOf('0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'A', 'B', 'C', 'D', 'E', 'F')

    fun cellID_To_Code(cellID: Int): String {
        val char1 = cellID / 64
        val char2 = cellID % 64
        return "" + HASH[char1] + HASH[char2]
    }

    fun cellCode_To_ID(cellCode: String): Int {
        val char1 = cellCode[0]
        val char2 = cellCode[1]
        var code1 = 0
        var code2 = 0
        var a = 0

        while (a < HASH.size) {
            if (HASH[a] == char1)
                code1 = a * 64
            if (HASH[a] == char2)
                code2 = a
            a++
        }
        return code1 + code2
    }

    fun getIntByHashedValue(c: Char): Int {
        for (a in HASH.indices)
            if (HASH[a] == c)
                return a
        return -1
    }

    fun getHashedValueByInt(c: Int): Char {
        return HASH[c]
    }

    fun parseStartCell(map: GameMap, num: Int): ArrayList<GameCase>? {
        var list: ArrayList<GameCase>? = null
        val infos: String
        if (!map.getPlaces().equals("-1", ignoreCase = true)) {
            infos = map.getPlaces().javaSplit("|")[num]
            var a = 0
            list = ArrayList()
            while (a < infos.length) {
                list.add(map.getCase((getIntByHashedValue(infos[a]) shl 6)
                        + getIntByHashedValue(infos[a + 1]))!!)
                a = a + 2
            }
        }
        return list
    }

    fun decompileMapData(map: GameMap, data: String, sniffed: Byte): List<GameCase>? {
        try {
            val cells = ArrayList<GameCase>()
            var a = 0
            var f = 0
            while (f < data.length) {
                val mapData = data.substring(f, f + 10)
                val cellInfos = ArrayList<Byte>()

                for (i in mapData.indices)
                    cellInfos.add(getIntByHashedValue(mapData[i]).toByte())

                val walkable = (cellInfos[2].toInt() and 56) shr 3
                val los = (cellInfos[0].toInt() and 1) != 0
                val level = (cellInfos[1].toInt() and 15).toString().toByte()
                val slope = ((cellInfos[4].toInt() and 60) shr 2).toString().toByte()
                val activo = ((cellInfos[0].toInt() and 32) shr 5) != 0


                val layerObject2 = ((cellInfos[0].toInt() and 2) shl 12) + ((cellInfos[7].toInt() and 1) shl 12) + (cellInfos[8].toInt() shl 6) + cellInfos[9]
                val layerObject2Interactive = ((cellInfos[7].toInt() and 2) shr 1) != 0
                val obj = if (layerObject2Interactive && sniffed.toInt() == 0) layerObject2 else -1
                if (walkable != 0 && !mapData.equals("bhGaeaaaaa", ignoreCase = true) && !mapData.equals("Hhaaeaaaaa", ignoreCase = true))
                    a++
                cells.add(
                        GameCase(map
                                , f / 10
                                , (walkable != 0 && !mapData.equals("bhGaeaaaaa", ignoreCase = true) && !mapData.equals("Hhaaeaaaaa", ignoreCase = true))
                                , los
                                , level
                                , slope
                                , activo
                                , obj))
                f += 10
            }
            return cells
        } catch (e: Exception) {
            val logger = LoggerFactory.getLogger(AbstractDAO::class.java.toString() + " - [D]") as Logger
            logger.error("Error en la base de datos dinámica " + " : " + e.message)
        }
        return null
    }

    fun cryptMessage(message: String, key: String): String {
        val str = StringBuilder()
        // Append keyId
        str.append(HEX_CHARS[1])
        // Append checksum
        val checksum = checksum(message)
        str.append(HEX_CHARS[checksum])
        // Prepare clave causa it's hexa form
        val c = checksum * 2
        val data = encode(message)
        val keyLength = key.length

        for (i in data.indices)
            str.append(decimalToHexadecimal(data[i].code xor key[(i + c) % keyLength].code))

        return str.toString()
    }

    fun decryptMessage(message: String, key: String): String {
        val c = message[1].toString().toInt(16) * 2

        val str = StringBuilder()
        var j = 0
        val keyLength = key.length

        var i = 2
        while (i < message.length) {
            str.append((message.substring(i, i + 2).toInt(16) xor key[(j++ + c) % keyLength].code).toChar())
            i = i + 2
        }

        try {
            var data = str.toString()
            data = data.replace(Regex("%(?![0-9a-fA-F]{2})"), "%25")
            data = data.replace("+", "%2B")
            return URLDecoder.decode(data, "UTF-8")
        } catch (e: UnsupportedEncodingException) {
            log.error("Error en decryptMessage", e)
            return ""
        }
    }

    private fun checksum(data: String): Int {
        var result = 0
        for (c in data.toCharArray())
            result += c.code % 16
        return result % 16
    }

    private fun decimalToHexadecimal(c: Int): String {
        var c = c
        if (c > 255) c = 255
        return "" + HEX_CHARS[c / 16] + HEX_CHARS[c % 16]
    }

    private fun encode(input: String): String {
        val resultStr = StringBuilder()
        for (ch in input.toCharArray()) {
            if (isUnsafe(ch)) {
                resultStr.append('%')
                resultStr.append(toHex(ch.code / 16))
                resultStr.append(toHex(ch.code % 16))
            } else {
                resultStr.append(ch)
            }
        }
        return resultStr.toString()
    }

    fun decipherMapData(key2: String, preData: String): String {
        var key: String? = key2
        var data = preData
        try {
            key = prepareKey(key!!)
            val encrypted = Encryptador()
            data = encrypted.decypherData(preData, key!!, checksum(key).toString() + "")
        } catch (ignored: Exception) {
        }
        return data
    }

    private fun toHex(ch: Int): Char {
        return (if (ch < 10) '0'.code + ch else 'A'.code + ch - 10).toChar()
    }

    private fun isUnsafe(ch: Char): Boolean {
        return ch.code > 255 || "+%".indexOf(ch) >= 0
    }

    companion object {
        @JvmField
        val HASH = charArrayOf('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p',
                'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L',
                'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', '0', '1', '2', '3', '4', '5', '6', '7',
                '8', '9', '-', '_')

        @JvmStatic
        fun cellID_To_Code2(cellID: Int): String {
            val char1 = cellID / 64
            val char2 = cellID % 64
            return "" + HASH[char1] + HASH[char2]
        }

        @JvmStatic
        fun checksumKey(data: String): String {
            var num = 0
            val num3 = (data.length - 1)
            var i = 0
            while (i <= num3) {
                num = (num + (data[i].code % 16))
                i++
            }

            val strArray = arrayOf("0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "A", "B", "C", "D", "E", "F")
            return strArray[(num % 16)]
        }

        @JvmStatic
        fun decryptMapData(mapData: String, key: String): String {
            var mapData = mapData
            var key: String? = key
            key = prepareKey(key!!)
            val strsum = checksumKey(key!!)
            val checksum = strsum.toInt(16) * 2
            mapData = decypherData(mapData, key, checksum)
            return mapData
        }

        @JvmStatic
        fun decypherData(Data: String, Key: String, Checksum: Int): String {
            val dataToDecrypt = StringBuilder()
            val num4 = (Data.length - 2)
            var i = 0
            while (i <= num4) {
                val sub = Data.substring(i, i + 2)
                val num = sub.toInt(16)
                val s = Math.round((((i) / 2) + Checksum) % Key.length.toDouble()).toInt()

                val num2 = Key[s].code
                dataToDecrypt.append(((num.toChar().code) xor (num2.toChar().code)).toChar().toString())
                i = (i + 2)

            }
            return unescape(dataToDecrypt.toString())
        }

        @JvmStatic
        fun prepareKey(key: String): String? {
            val sb = StringBuilder()
            var i = 0
            while (i < key.length) {
                sb.append(key.substring(i, i + 2).toInt(16).toChar())
                i += 2
            }

            try {
                return unescape(sb.toString())
                //return URLDecoder.decode(sb.toString(), StandardCharsets.UTF_8.toString());
            } catch (e: Exception) {
                return null
            }
        }

        private fun unescape(s1: String): String {
            var s = s1
            try {
                s = URLDecoder.decode(s, StandardCharsets.UTF_8.toString())
            } catch (ignored: UnsupportedEncodingException) {
            }
            return s
        }
    }
}

/** Java String.split parity: drops trailing empty segments (incl. "" -> [""], "," -> []). */
private fun String.javaSplit(delim: String): kotlin.collections.List<String> =
    split(delim).let { if (it.size == 1) it else it.dropLastWhile(String::isEmpty) }

