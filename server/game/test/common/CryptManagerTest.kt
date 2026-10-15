package common

import com.fasterxml.jackson.databind.ObjectMapper
import java.io.File
import java.security.MessageDigest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Oráculo: los mismos mapas que usa el cliente (`client/fixtures/maps/<id>.json`, sprint 11 T1),
 * con `sha1Plain` = SHA-1 del mapData descifrado codificado en latin1
 * (`client/tools/bot/scripts/export-map-fixtures.ts:142`).
 */
class CryptManagerTest {

    private val crypt = CryptManager()
    private val mapper = ObjectMapper()

    private fun fixturesDir(): File? {
        val dir = File(System.getProperty("demonis.mapFixtures") ?: "../../client/fixtures/maps")
        return if (dir.isDirectory) dir else null
    }

    /** Celdas de un mapa Dofus WxH: 2WH - W - H + 1 (15x17 = 479). */
    private fun cellCount(w: Int, h: Int): Int = 2 * w * h - w - h + 1

    private fun sha1Latin1(s: String): String =
        MessageDigest.getInstance("SHA-1").digest(s.toByteArray(Charsets.ISO_8859_1))
            .joinToString("") { "%02x".format(it) }

    // region tabla hash y celdas

    @Test
    fun `la tabla HASH tiene los 64 simbolos del protocolo en orden`() {
        assertEquals(64, CryptManager.HASH.size)
        assertEquals('a', CryptManager.HASH[0])
        assertEquals('z', CryptManager.HASH[25])
        assertEquals('A', CryptManager.HASH[26])
        assertEquals('Z', CryptManager.HASH[51])
        assertEquals('0', CryptManager.HASH[52])
        assertEquals('9', CryptManager.HASH[61])
        assertEquals('-', CryptManager.HASH[62])
        assertEquals('_', CryptManager.HASH[63])
    }

    @Test
    fun `getIntByHashedValue es la inversa de getHashedValueByInt`() {
        for (i in CryptManager.HASH.indices) {
            assertEquals(i, crypt.getIntByHashedValue(crypt.getHashedValueByInt(i)))
        }
        assertEquals(-1, crypt.getIntByHashedValue('!'))
    }

    @Test
    fun `cellID_To_Code y cellCode_To_ID son inversas`() {
        assertEquals("aa", crypt.cellID_To_Code(0))
        assertEquals("ab", crypt.cellID_To_Code(1))
        assertEquals("ba", crypt.cellID_To_Code(64))
        assertEquals("__", crypt.cellID_To_Code(64 * 64 - 1))
        for (id in 0 until 64 * 64 step 7) {
            assertEquals(id, crypt.cellCode_To_ID(crypt.cellID_To_Code(id)), "celda $id")
            assertEquals(crypt.cellID_To_Code(id), CryptManager.cellID_To_Code2(id))
        }
    }

    // endregion

    // region clave y descifrado del mapa

    @Test
    fun `checksumKey suma los codigos modulo 16 en hexadecimal`() {
        assertEquals("0", CryptManager.checksumKey(""))
        assertEquals("1", CryptManager.checksumKey("a")) // 97 % 16 = 1
        assertEquals("3", CryptManager.checksumKey("ab")) // 1 + 2
        assertEquals("0", CryptManager.checksumKey("p")) // 112 % 16 = 0
        assertEquals("F", CryptManager.checksumKey("o")) // 111 % 16 = 15
    }

    @Test
    fun `prepareKey convierte pares hex a caracteres y des-escapa`() {
        assertEquals("abc", CryptManager.prepareKey("616263"))
        assertEquals(" ", CryptManager.prepareKey("253230")) // "%20"
    }

    @Test
    fun `decryptMapData coincide con los mapas del cliente`() {
        val dir = fixturesDir()
        if (dir == null) {
            println("SKIP: no hay client/fixtures/maps (clon sin cliente)")
            return
        }
        val files = dir.listFiles { f -> f.name.endsWith(".json") }?.sortedBy { it.name } ?: emptyList()
        assertTrue(files.isNotEmpty(), "sin fixtures en $dir")
        for (f in files) {
            val node = mapper.readTree(f)
            val id = node["id"].asText()
            val keyHex = node["keyHex"].asText()
            val mapDataHex = node["mapDataHex"].asText()
            val expected = node["sha1Plain"].asText()
            if (keyHex.isEmpty()) {
                // El cliente devuelve el hex tal cual; el servidor nunca descifra sin clave.
                assertEquals(expected, sha1Latin1(mapDataHex), "mapa $id sin clave")
                continue
            }
            val plain = CryptManager.decryptMapData(mapDataHex, keyHex)
            assertEquals(expected, sha1Latin1(plain), "mapa $id (${f.name}): el texto plano no coincide con el del cliente")
            // Cada celda ocupa 10 caracteres. Un mapa WxH tiene 2WH - W - H + 1 celdas (15x17 = 479);
            // algunos mapData traen celdas de más (client/docs/server-issues.md), nunca de menos.
            val w = node["width"].asInt()
            val h = node["height"].asInt()
            assertEquals(0, plain.length % 10, "mapa $id: longitud no múltiplo de 10")
            assertTrue(plain.length / 10 >= cellCount(w, h), "mapa $id: ${plain.length / 10} celdas para ${w}x$h")
        }
    }

    @Test
    fun `places del fixture son codigos de celda validos`() {
        val dir = fixturesDir() ?: return
        for (f in dir.listFiles { x -> x.name.endsWith(".json") } ?: emptyArray()) {
            val node = mapper.readTree(f)
            val cells = cellCount(node["width"].asInt(), node["height"].asInt())
            for (team in node["places"].asText().split('|')) {
                for (i in 0 until team.length / 2) {
                    val code = team.substring(i * 2, i * 2 + 2)
                    val cell = crypt.cellCode_To_ID(code)
                    assertTrue(cell in 0 until cells, "mapa ${node["id"].asText()}: celda $code -> $cell fuera de rango")
                }
            }
        }
    }

    // endregion

    // region mensajes

    @Test
    fun `cryptMessage y decryptMessage hacen ida y vuelta`() {
        val key = "abcdefghijklmnopqrstuvwxyz0123456789ABCDEF"
        for (msg in listOf("hola", "GDM|10298|0802221745|", "a+b%c", "x".repeat(100), "")) {
            val crypted = crypt.cryptMessage(msg, key)
            assertEquals('1', crypted[0], "keyId")
            assertEquals(msg, crypt.decryptMessage(crypted, key), "mensaje «$msg»")
        }
    }

    // endregion
}
