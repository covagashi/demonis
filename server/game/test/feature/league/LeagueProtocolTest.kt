package feature.league

import kotlin.test.Test
import kotlin.test.assertEquals

class LeagueProtocolTest {

    private val ana = LeaguePlayerInfo(7, "Ana", 9, 87, 70)

    @Test
    fun `formato de cada paquete YKZ del servidor`() {
        assertEquals("YKZ|R|2026-11|1234|1|12|8|3|20|17", LeagueProtocol.rating("2026-11", 1234, 1, 12, 8, 3, 20, 17))
        assertEquals("YKZ|C|a|", LeagueProtocol.config(GhostConfig()))
        assertEquals("YKZ|C|r|161,412", LeagueProtocol.config(GhostConfig('r', listOf(161, 412))))
        assertEquals("YKZ|S|idle|0", LeagueProtocol.status(LeagueProtocol.States.IDLE, 0))
        assertEquals("YKZ|S|ghost|42", LeagueProtocol.status(LeagueProtocol.States.GHOST, 42))
        assertEquals("YKZ|E|live|1|+12|1212|1", LeagueProtocol.result(RankedContext.Mode.LIVE, true, 12, 1212, 1))
        assertEquals("YKZ|E|ghost|0|-9|991|0", LeagueProtocol.result(RankedContext.Mode.GHOST, false, -9, 991, 0))
        assertEquals("YKZ|E|ghost|0|+0|0|0", LeagueProtocol.result(RankedContext.Mode.GHOST, false, 0, 0, 0))
        assertEquals("YKZ|D|Ana|9|87|1|+7|1507|3", LeagueProtocol.defense(ana, true, 7, 1507, 3))
        assertEquals("YKZ|L|", LeagueProtocol.defenses(emptyList()))
        assertEquals(
            "YKZ|L|1762444800;Ana;9;87;1;+7~1762441200;Bea;2;30;0;-15",
            LeagueProtocol.defenses(
                listOf(
                    LeagueProtocol.DefenseLine(1762444800, "Ana", 9, 87, true, 7),
                    LeagueProtocol.DefenseLine(1762441200, "Bea", 2, 30, false, -15),
                ),
            ),
        )
        assertEquals(
            "YKZ|T|g||0|41|1;7;Ana;9;87;1720;5;30;2",
            LeagueProtocol.ranking('g', "", 0, 41, listOf(RankingRow(1, ana, 1720, 5, 30, 2))),
        )
        assertEquals("YKZ|T|c|9|2|41|", LeagueProtocol.ranking('c', "9", 2, 41, emptyList()))
        assertEquals(
            "YKZ|P|7|Ana|9|87|1720|5|30|2|2026-10;4;3~2026-09;5;1",
            LeagueProtocol.profile(
                ana, 1720, 5, 30, 2,
                listOf(HistoryEntry("2026-10", 7, 70, 3, 1600, 4, 1, 1, 0), HistoryEntry("2026-09", 7, 70, 1, 1800, 5, 1, 1, 0)),
            ),
        )
        assertEquals("YKZ|P|7|Ana|9|87|1000|0|0|0|", LeagueProtocol.profile(ana, 1000, 0, 0, 0, emptyList()))
        for (code in listOf("disabled", "level", "limit", "fight", "busy", "queued", "none", "notfound")) {
            assertEquals("YKZ|X|$code", LeagueProtocol.reject(code))
        }
    }

    @Test
    fun `mensaje de chat de las defensas`() {
        val one = listOf(LeagueProtocol.DefenseLine(1, "Ana", 9, 87, false, -12))
        assertEquals("Tu fantasma ha defendido 1 vez mientras no estabas: 0 victorias, 1 derrotas (Elo -12).", LeagueProtocol.defensesMessage(one))
        val three = one + LeagueProtocol.DefenseLine(2, "Bea", 2, 30, true, 9) + LeagueProtocol.DefenseLine(3, "Cid", 2, 30, true, 8)
        assertEquals("Tu fantasma ha defendido 3 veces mientras no estabas: 2 victorias, 1 derrotas (Elo +5).", LeagueProtocol.defensesMessage(three))
    }
}
