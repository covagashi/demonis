package game.filter

import kotlin.test.Test
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class AccountsPerIpTest {

    @Test
    fun `la cuarta cuenta de una IP se rechaza`() {
        val ip = "203.0.113.7"
        assertFalse(AccountsPerIp.refuses(ip, listOf(ip, ip), 3))
        assertTrue(AccountsPerIp.refuses(ip, listOf(ip, ip, ip), 3))
        // Las de otras IP no cuentan.
        assertFalse(AccountsPerIp.refuses(ip, listOf(ip, ip, "203.0.113.8", "203.0.113.9"), 3))
    }

    @Test
    fun `sin limite y loopback`() {
        val ip = "203.0.113.7"
        assertFalse(AccountsPerIp.refuses(ip, List(10) { ip }, 0))
        assertFalse(AccountsPerIp.refuses("127.0.0.1", List(10) { "127.0.0.1" }, 3))
        assertFalse(AccountsPerIp.refuses("0:0:0:0:0:0:0:1", List(10) { "0:0:0:0:0:0:0:1" }, 3))
        assertTrue(AccountsPerIp.isLoopback("127.0.0.2"))
        assertFalse(AccountsPerIp.isLoopback("128.0.0.1"))
    }
}
