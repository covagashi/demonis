/*
Versión: 1.0.121-r150
Author: Demonis contributor
Script/File: ModernSpellVisualRegistry.kt
Descripción: Mapping certificado de animations y VFX Dofus 2.68 hacia los wrappers AVM1 del cliente Retro.
Ejecutar como: Servidor Game Demonis
Contexto: Kotlin / Dofus Retro 1.43.7
*/
package feature.modernclass

import java.util.Collections
import java.util.HashMap

object ModernSpellVisualRegistry {
    private val BY_DEMONIS_ID = HashMap<Int, SpellVisual>()

    init {
        register(21001,140513,31560,30,false); register(21003,14058,31454,0,false); register(21005,140512,31559,30,false); register(21007,140521,31560,30,false)
        register(21009,14055,-1,0,false); register(21011,14052,31550,0,false,event(31547,30,false)); register(21013,140514,36421,2,false); register(21015,14051,31887,0,false)
        register(21017,140512,34761,2,false); register(21019,140514,35499,2,false); register(21021,14059,31888,0,false); register(21023,140516,31565,0,false,event(31565,0,true))
        register(21025,1,-1,0,false); register(21027,14054,31571,0,false); register(21029,140516,31566,0,true); register(21031,14057,31552,0,false,event(31553,2,true))
        register(21033,14053,31555,0,false); register(21035,140514,34757,0,false); register(21037,140510,31548,0,false); register(21039,14056,36417,0,false)
        register(21041,140515,31554,0,true); register(21043,140515,36420,0,false,event(31564,0,true))

        register(22001,14378,34687,0,false); register(22003,14373,34683,0,false); register(22005,14373,31583,0,false); register(22007,-1,-1,0,false)
        register(22009,140,31602,0,true,event(31602,0,false)); register(22011,14377,31586,0,false); register(22013,14378,33847,2,false,event(31589,2,true))
        register(22015,140,31602,0,true,event(31602,0,false)); register(22017,14378,34684,0,false); register(22019,140,31602,0,true,event(31602,0,false))
        register(22021,15751,31596,0,false); register(22023,15762,31594,0,false); register(22025,15752,31597,0,false,event(31597,0,true))
        register(22027,15761,31595,0,true); register(22029,15751,34685,0,false); register(22031,14376,31585,2,false); register(22033,15767,31592,0,false)
        register(22035,-1,-1,0,false); register(22037,15755,31600,2,false); register(22039,15754,31599,0,false); register(22041,5,50001,0,false); register(22043,14371,34675,0,false)

        register(23026,166312,31925,0,false,event(31956,0,true)); register(23002,166318,31934,0,false,event(31934,0,true))
        register(23042,166312,34701,2,false,event(34700,2,false)); register(23033,166310,31935,0,false); register(23025,16636,31931,2,false)
        register(23018,166311,31923,0,false,event(31923,0,true)); register(23022,16636,31929,2,false); register(23004,16638,31257,0,false,event(31955,2,true))
        register(23027,166318,31934,0,false,event(31934,0,true)); register(23043,166317,31914,0,false,event(31956,0,true)); register(23041,16636,31927,2,false)
        register(23035,5,31947,0,false); register(23020,166313,31924,0,false); register(23032,16639,31937,0,false,event(31913,30,false))
        register(23037,166312,31925,0,false,event(31956,0,true)); register(23014,166314,31920,0,false,event(31955,2,true))
        register(23036,16637,31936,0,false,event(31964,30,false)); register(23003,16631,31915,0,false); register(23030,166312,35506,2,false)
        register(23012,166315,-1,0,false); register(23005,16637,31936,0,false,event(31964,30,false)); register(23009,166315,-1,0,false)

        register(24002,31796,33095,0,false); register(24004,317916,33098,0,false); register(24011,317917,33098,0,false); register(24033,31799,37259,2,false)
        register(24031,31798,33092,0,false); register(24024,317920,33094,0,false); register(24029,31798,34368,0,false,event(33092,0,false))
        register(24009,317921,34351,0,false,event(34358,0,false)); register(24028,31792,33113,0,false); register(24025,317926,34360,0,false)
        register(24021,317917,33094,0,false); register(24006,31793,34359,2,false); register(24005,317922,33099,0,false,event(33100,30,false))
        register(24038,31797,34361,0,false); register(24041,317912,33095,0,false); register(24014,317920,33095,0,false,event(34366,0,false))
        register(24001,317912,33098,0,false); register(24042,317927,34354,0,false); register(24032,31791,35485,0,false); register(24035,317916,33097,2,false)
        register(24019,317911,34359,2,false); register(24015,317920,33098,0,true,event(34358,0,false))

        register(25015,328517,34454,0,false,event(33437,2,true)); register(25025,328518,33385,0,false,event(33396,2,false))
        register(25019,32853,33388,0,false,event(33439,30,false),event(33436,2,true)); register(25035,328515,33390,0,false)
        register(25033,32858,33380,0,false); register(25013,32857,33381,2,false); register(25023,328520,33393,0,false,event(33425,0,false))
        register(25018,328513,33384,0,false); register(25010,328513,33399,0,false); register(25020,32853,33388,0,false,event(33439,30,false),event(33436,2,true))
        register(25012,328515,33392,0,false); register(25042,328521,-1,0,false); register(25007,32854,33397,0,false); register(25041,328514,33395,2,false)
        register(25017,328515,33391,0,false,event(31546,0,true)); register(25031,32852,33383,0,false); register(25026,328520,33394,0,false)
        register(25003,32855,33387,0,false); register(25028,328512,33398,0,false); register(25038,32850,33438,0,true)
        register(25030,328517,34469,0,false,event(34461,0,false),event(34458,0,false),event(34459,0,false),event(34460,0,false))
        register(25037,32854,33397,0,false,event(35399,0,true))

        register(26029,349813,33912,0,false); register(26032,349815,33935,0,false,event(33916,30,false),event(34717,0,false))
        register(26014,34989,33920,2,false,event(33936,2,false)); register(26043,34983,33915,2,false,event(33933,0,false),event(34717,0,true))
        register(26037,349814,33922,0,false); register(26016,349811,33924,0,false); register(26026,349811,33939,0,false)
        register(26005,34986,34729,2,false,event(34740,0,false)); register(26017,349816,33917,0,false,event(34717,0,false)); register(26008,34987,33925,2,false)
        register(26038,34984,33914,2,false,event(33932,2,false),event(35394,0,false),event(34717,0,true))
        register(26012,34982,33919,2,false,event(34717,0,false)); register(26034,349811,33926,0,false,event(33934,0,false),event(34742,0,false))
        register(26015,349810,33910,2,false,event(34716,0,false),event(35394,0,false)); register(26042,34981,33918,0,false); register(26006,349816,33923,0,false)
        register(26020,349810,33910,2,false,event(33931,2,false),event(35394,0,false),event(34717,0,true)); register(26033,349816,33928,0,false)
        register(26002,349811,35392,0,false,event(34742,0,false)); register(26027,34988,33937,2,false,event(33921,1,false),event(34740,0,false))
        register(26022,349817,34742,0,false); register(26007,349811,35391,0,false)

        register(27041,-1,-1,0,false); register(27007,32210,37082,0,false); register(27011,32211,37099,2,false); register(27043,32213,37144,2,false)
        register(27010,32212,37278,2,true); register(27002,14376,37279,2,false); register(27023,32210,37131,0,false); register(27024,32210,37076,0,false)
        register(27033,107,37258,0,false); register(27021,32210,37095,2,false,event(31499,2,false)); register(27017,32210,37141,0,false)
        register(27001,14376,37135,2,false); register(27039,32213,37079,2,false); register(27020,32213,37147,2,false)
        register(27028,32210,37140,2,false,event(32542,30,false)); register(27036,1011,37151,0,false); register(27040,807,37070,0,false)
        register(27003,32217,37280,2,false); register(27019,32214,37132,2,false,event(37277,0,false)); register(27035,32210,37149,0,false)
        register(27029,32210,34266,0,false); register(27006,32210,32222,0,false)
    }

    private fun event(gfxId: Int, displayType: Int, casterCell: Boolean): VisualEvent {
        return VisualEvent(gfxId, displayType, casterCell)
    }

    private fun register(spellId: Int, animationId: Int, primaryGfxId: Int,
                         primaryDisplayType: Int, primaryOnCaster: Boolean,
                         vararg supplemental: VisualEvent) {
        BY_DEMONIS_ID[spellId] = SpellVisual(animationId, primaryGfxId,
                primaryDisplayType, primaryOnCaster, supplemental)
    }

    @JvmStatic
    fun get(spellId: Int): SpellVisual? = BY_DEMONIS_ID[spellId]

    @JvmStatic
    fun all(): Map<Int, SpellVisual> = Collections.unmodifiableMap(BY_DEMONIS_ID)

    class SpellVisual constructor(val animationId: Int, val primaryGfxId: Int, val primaryDisplayType: Int,
                                  val isPrimaryOnCaster: Boolean, private val supplemental: Array<out VisualEvent>) {
        fun getSupplemental(): Array<out VisualEvent> = supplemental.clone()
    }

    class VisualEvent(val gfxId: Int, val displayType: Int, val isCasterCell: Boolean)
}
