package gateway

import kotlin.random.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Contra el Docker de `server/` con la pasarela arriba (`docker compose up -d`, o
 * `./gradlew :gateway:runGateway`). Cuenta `sl1`/`sl1`, personaje Mully (id 30), como
 * `tools/smoke/demonis_smoke.py`. URL de la pasarela en `GATEWAY_URL` (por defecto `ws://127.0.0.1:8090`).
 */
class GatewayIT {

    private val base = System.getenv("GATEWAY_URL") ?: "ws://127.0.0.1:8090"

    /** Cada ejecución usa IP de documentación nuevas: el antiflood del servidor recuerda los baneos hasta reiniciar. */
    private val net = "198.51.${Random.nextInt(100, 200)}"

    private fun ws(route: String, ip: String) = WsClient("$base/$route", mapOf("X-Forwarded-For" to ip))

    /** `crypt_pass` de `tools/smoke/dofus_proto.py`. */
    private fun cryptPass(password: String, key: String): String {
        val chain = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"
        val out = StringBuilder("#1")
        for ((i, c) in password.withIndex()) {
            val pk = key[i].code
            out.append(chain[((c.code shr 4) + pk) % 64]).append(chain[((c.code and 15) + pk) % 64])
        }
        return out.toString()
    }

    @Test
    fun `login y entrada al game por WebSocket`() {
        val ip = "$net.10"
        val ticket = ws("login", ip).use { login ->
            val hc = login.expect("HC")
            login.send("1.43.7")
            login.send("sl1")
            login.send(cryptPass("sl1", hc.substring(2)))
            login.send("Ax")
            login.send("AX2")
            val ayk = login.expect("AYK")
            println("AYK: $ayk")
            ayk.substring(3).split(';')[1]
        }
        ws("game", ip).use { game ->
            game.expect("HG")
            // El login avisa al game del ticket por el canal de intercambio, de forma asíncrona.
            Thread.sleep(1500)
            game.send("AT$ticket")
            game.expect("ATK")
            game.send("AV0")
            game.send("AL")
            game.expect("ALK")
            game.send("AS30")
            game.send("YSS1")
            game.send("GC")
            game.send("GI")
            val gm = game.expect("GM")
            println("GM: ${gm.take(120)}")
            assertTrue(gm.contains(";30;"), "el personaje no aparece en el mapa: $gm")
        }
    }

    @Test
    fun `el antiflood banea la IP real y no la de la pasarela`() {
        val flood = "$net.66"
        // PacketFilter del login: 16 conexiones en 8 s banean la IP.
        var banned = false
        repeat(24) {
            ws("login", flood).use { c ->
                if (c.next(3)?.startsWith("HC") != true) banned = true
            }
        }
        assertTrue(banned, "la IP $flood no llegó a banearse")
        ws("login", flood).use { assertNull(it.next(3), "la IP baneada sigue entrando") }
        // Otra IP detrás de la misma pasarela entra sin problema.
        ws("login", "$net.67").use { assertEquals("HC", it.expect("HC").take(2)) }
    }
}
