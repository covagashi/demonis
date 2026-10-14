/*
Versión: 1.0.183-r71
Author: Demonis contributor
Script/File: RoublardRuntimeData.java
Descripción: Contiene el mapping live y los parámetros DofusDB necesarios al runtime combate Roublard r71.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import java.util.Collections
import java.util.HashMap

object RoublardRuntimeData {
    class EffectRow(@JvmField val actionId: Int, @JvmField val a: Int, @JvmField val b: Int,
                    @JvmField val c: Int, @JvmField val duration: Int)

    private val SOURCE_BY_ALIAS = HashMap<Int, Int>()
    private val EFFECTS = HashMap<String, Array<EffectRow>>()

    init {
        SOURCE_BY_ALIAS.put(21001,13444);
        SOURCE_BY_ALIAS.put(21003,13435);
        SOURCE_BY_ALIAS.put(21005,13436);
        SOURCE_BY_ALIAS.put(21007,13491);
        SOURCE_BY_ALIAS.put(21009,13432);
        SOURCE_BY_ALIAS.put(21011,13442);
        SOURCE_BY_ALIAS.put(21013,13440);
        SOURCE_BY_ALIAS.put(21015,13434);
        SOURCE_BY_ALIAS.put(21017,13477);
        SOURCE_BY_ALIAS.put(21019,14415);
        SOURCE_BY_ALIAS.put(21021,13437);
        SOURCE_BY_ALIAS.put(21023,13439);
        SOURCE_BY_ALIAS.put(21025,13429);
        SOURCE_BY_ALIAS.put(21027,13438);
        SOURCE_BY_ALIAS.put(21029,13431);
        SOURCE_BY_ALIAS.put(21031,13433);
        SOURCE_BY_ALIAS.put(21033,13445);
        SOURCE_BY_ALIAS.put(21035,13473);
        SOURCE_BY_ALIAS.put(21037,13441);
        SOURCE_BY_ALIAS.put(21039,13443);
        SOURCE_BY_ALIAS.put(21041,13446);
        SOURCE_BY_ALIAS.put(21043,13450);
        EFFECTS.put(key(21001,1,false),arrayOf(EffectRow(1008,3112,1,0,0),EffectRow(406,0,0,13441,0),EffectRow(951,0,0,641,0),EffectRow(951,0,0,665,0)));
        EFFECTS.put(key(21001,2,false),arrayOf(EffectRow(1008,3112,2,0,0),EffectRow(406,0,0,13441,0),EffectRow(951,0,0,641,0),EffectRow(951,0,0,665,0)));
        EFFECTS.put(key(21001,3,false),arrayOf(EffectRow(1008,3112,3,0,0),EffectRow(406,0,0,13441,0),EffectRow(951,0,0,641,0),EffectRow(951,0,0,665,0)));
        EFFECTS.put(key(21003,1,false),arrayOf(EffectRow(1008,3113,1,0,0),EffectRow(406,0,0,13441,0),EffectRow(951,0,0,641,0),EffectRow(951,0,0,665,0)));
        EFFECTS.put(key(21003,2,false),arrayOf(EffectRow(1008,3113,2,0,0),EffectRow(406,0,0,13441,0),EffectRow(951,0,0,641,0),EffectRow(951,0,0,665,0)));
        EFFECTS.put(key(21003,3,false),arrayOf(EffectRow(1008,3113,3,0,0),EffectRow(406,0,0,13441,0),EffectRow(951,0,0,641,0),EffectRow(951,0,0,665,0)));
        EFFECTS.put(key(21005,1,false),arrayOf(EffectRow(1008,3114,1,0,0),EffectRow(406,0,0,13441,0),EffectRow(951,0,0,641,0),EffectRow(951,0,0,665,0)));
        EFFECTS.put(key(21005,2,false),arrayOf(EffectRow(1008,3114,2,0,0),EffectRow(406,0,0,13441,0),EffectRow(951,0,0,641,0),EffectRow(951,0,0,665,0)));
        EFFECTS.put(key(21005,3,false),arrayOf(EffectRow(1008,3114,3,0,0),EffectRow(406,0,0,13441,0),EffectRow(951,0,0,641,0),EffectRow(951,0,0,665,0)));
        EFFECTS.put(key(21007,1,false),arrayOf(EffectRow(1008,5161,1,0,0),EffectRow(406,0,0,13441,0),EffectRow(951,0,0,641,0),EffectRow(951,0,0,665,0)));
        EFFECTS.put(key(21007,2,false),arrayOf(EffectRow(1008,5161,2,0,0),EffectRow(406,0,0,13441,0),EffectRow(951,0,0,641,0),EffectRow(951,0,0,665,0)));
        EFFECTS.put(key(21007,3,false),arrayOf(EffectRow(1008,5161,3,0,0),EffectRow(406,0,0,13441,0),EffectRow(951,0,0,641,0),EffectRow(951,0,0,665,0)));
        EFFECTS.put(key(21009,1,false),arrayOf(EffectRow(406,0,0,13441,0),EffectRow(792,23537,1,0,0),EffectRow(792,20497,1,0,0),EffectRow(1160,20559,1,0,0),EffectRow(1160,20559,1,0,0),EffectRow(1160,20559,1,0,0),EffectRow(951,0,0,641,0),EffectRow(951,0,0,665,0),EffectRow(1160,20559,2,0,0),EffectRow(120,1,0,0,0),EffectRow(1009,0,0,0,0)));
        EFFECTS.put(key(21009,2,false),arrayOf(EffectRow(406,0,0,13441,0),EffectRow(792,23537,1,0,0),EffectRow(792,20497,1,0,0),EffectRow(1160,20559,1,0,0),EffectRow(1160,20559,1,0,0),EffectRow(1160,20559,1,0,0),EffectRow(951,0,0,641,0),EffectRow(951,0,0,665,0),EffectRow(1160,20559,2,0,0),EffectRow(120,1,0,0,0),EffectRow(1009,0,0,0,0)));
        EFFECTS.put(key(21009,3,false),arrayOf(EffectRow(406,0,0,13441,0),EffectRow(792,23537,1,0,0),EffectRow(792,20497,1,0,0),EffectRow(1160,20559,1,0,0),EffectRow(1160,20559,1,0,0),EffectRow(1160,20559,1,0,0),EffectRow(951,0,0,641,0),EffectRow(951,0,0,665,0),EffectRow(1160,20559,2,0,0),EffectRow(120,1,0,0,0),EffectRow(1009,0,0,0,0)));
        EFFECTS.put(key(21011,1,false),arrayOf(EffectRow(99,17,19,0,0),EffectRow(5,2,0,0,0)));
        EFFECTS.put(key(21011,1,true),arrayOf(EffectRow(99,20,22,0,0),EffectRow(5,2,0,0,0)));
        EFFECTS.put(key(21011,2,false),arrayOf(EffectRow(99,22,24,0,0),EffectRow(5,2,0,0,0)));
        EFFECTS.put(key(21011,2,true),arrayOf(EffectRow(99,26,28,0,0),EffectRow(5,2,0,0,0)));
        EFFECTS.put(key(21011,3,false),arrayOf(EffectRow(99,27,29,0,0),EffectRow(5,2,0,0,0)));
        EFFECTS.put(key(21011,3,true),arrayOf(EffectRow(99,32,35,0,0),EffectRow(5,2,0,0,0)));
        EFFECTS.put(key(21013,1,false),arrayOf(EffectRow(98,15,17,0,0),EffectRow(5,2,0,0,0)));
        EFFECTS.put(key(21013,1,true),arrayOf(EffectRow(98,19,21,0,0),EffectRow(5,2,0,0,0)));
        EFFECTS.put(key(21013,2,false),arrayOf(EffectRow(98,20,22,0,0),EffectRow(5,2,0,0,0)));
        EFFECTS.put(key(21013,2,true),arrayOf(EffectRow(98,24,26,0,0),EffectRow(5,2,0,0,0)));
        EFFECTS.put(key(21013,3,false),arrayOf(EffectRow(98,25,27,0,0),EffectRow(5,2,0,0,0)));
        EFFECTS.put(key(21013,3,true),arrayOf(EffectRow(98,30,32,0,0),EffectRow(5,2,0,0,0)));
        EFFECTS.put(key(21015,1,false),arrayOf(EffectRow(1020,175,0,0,2),EffectRow(1103,1,0,0,0),EffectRow(1103,1,0,0,0),EffectRow(1103,1,0,0,0),EffectRow(1103,2,0,0,0),EffectRow(1103,1,0,0,0),EffectRow(1103,1,0,0,0),EffectRow(1103,3,0,0,0),EffectRow(1103,1,0,0,0),EffectRow(1103,1,0,0,0)));
        EFFECTS.put(key(21015,2,false),arrayOf(EffectRow(1020,175,0,0,2),EffectRow(1103,1,0,0,0),EffectRow(1103,1,0,0,0),EffectRow(1103,1,0,0,0),EffectRow(1103,2,0,0,0),EffectRow(1103,1,0,0,0),EffectRow(1103,1,0,0,0),EffectRow(1103,3,0,0,0),EffectRow(1103,1,0,0,0),EffectRow(1103,1,0,0,0)));
        EFFECTS.put(key(21015,3,false),arrayOf(EffectRow(1020,175,0,0,2),EffectRow(1103,1,0,0,0),EffectRow(1103,1,0,0,0),EffectRow(1103,1,0,0,0),EffectRow(1103,2,0,0,0),EffectRow(1103,1,0,0,0),EffectRow(1103,1,0,0,0),EffectRow(1103,3,0,0,0),EffectRow(1103,1,0,0,0),EffectRow(1103,1,0,0,0)));
        EFFECTS.put(key(21017,1,false),arrayOf(EffectRow(96,17,19,0,0),EffectRow(6,2,0,0,0)));
        EFFECTS.put(key(21017,1,true),arrayOf(EffectRow(96,21,23,0,0),EffectRow(6,2,0,0,0)));
        EFFECTS.put(key(21017,2,false),arrayOf(EffectRow(96,23,25,0,0),EffectRow(6,2,0,0,0)));
        EFFECTS.put(key(21017,2,true),arrayOf(EffectRow(96,28,30,0,0),EffectRow(6,2,0,0,0)));
        EFFECTS.put(key(21017,3,false),arrayOf(EffectRow(96,28,30,0,0),EffectRow(6,2,0,0,0)));
        EFFECTS.put(key(21017,3,true),arrayOf(EffectRow(96,34,36,0,0),EffectRow(6,2,0,0,0)));
        EFFECTS.put(key(21019,1,false),arrayOf(EffectRow(97,16,18,0,0),EffectRow(1160,14416,1,999,0),EffectRow(5,1,0,0,0)));
        EFFECTS.put(key(21019,1,true),arrayOf(EffectRow(97,19,21,0,0),EffectRow(1160,14416,1,999,0),EffectRow(5,1,0,0,0)));
        EFFECTS.put(key(21019,2,false),arrayOf(EffectRow(97,21,23,0,0),EffectRow(1160,14416,1,999,0),EffectRow(5,1,0,0,0)));
        EFFECTS.put(key(21019,2,true),arrayOf(EffectRow(97,25,27,0,0),EffectRow(1160,14416,1,999,0),EffectRow(5,1,0,0,0)));
        EFFECTS.put(key(21019,3,false),arrayOf(EffectRow(97,26,28,0,0),EffectRow(1160,14416,1,999,0),EffectRow(5,1,0,0,0)));
        EFFECTS.put(key(21019,3,true),arrayOf(EffectRow(97,31,34,0,0),EffectRow(1160,14416,1,999,0),EffectRow(5,1,0,0,0)));
        EFFECTS.put(key(21021,1,false),arrayOf(EffectRow(1160,20676,1,0,0),EffectRow(792,23537,1,1,0),EffectRow(6,6,0,0,0),EffectRow(950,0,0,2136,1),EffectRow(2794,18652,1,0,0)));
        EFFECTS.put(key(21021,2,false),arrayOf(EffectRow(1160,20676,1,0,0),EffectRow(792,23537,1,1,0),EffectRow(6,6,0,0,0),EffectRow(950,0,0,2136,1),EffectRow(2794,18652,2,0,0)));
        EFFECTS.put(key(21021,3,false),arrayOf(EffectRow(1160,20676,1,0,0),EffectRow(792,23537,1,1,0),EffectRow(6,6,0,0,0),EffectRow(950,0,0,2136,1),EffectRow(2794,18652,3,0,0)));
        EFFECTS.put(key(21023,1,false),arrayOf(EffectRow(792,20497,1,0,0),EffectRow(792,23537,1,0,0),EffectRow(8,0,0,0,0),EffectRow(950,0,0,7,1)));
        EFFECTS.put(key(21023,2,false),arrayOf(EffectRow(792,20497,1,0,0),EffectRow(792,23537,1,0,0),EffectRow(8,0,0,0,0),EffectRow(950,0,0,7,1)));
        EFFECTS.put(key(21023,3,false),arrayOf(EffectRow(792,20497,1,0,0),EffectRow(792,23537,1,0,0),EffectRow(8,0,0,0,0),EffectRow(950,0,0,7,1)));
        EFFECTS.put(key(21025,1,false),arrayOf(EffectRow(1011,3120,1,0,0)));
        EFFECTS.put(key(21025,2,false),arrayOf(EffectRow(1011,3120,2,0,0)));
        EFFECTS.put(key(21025,3,false),arrayOf(EffectRow(1011,3120,3,0,0)));
        EFFECTS.put(key(21027,1,false),arrayOf(EffectRow(776,13,0,0,2),EffectRow(98,12,14,0,0),EffectRow(98,12,14,0,0)));
        EFFECTS.put(key(21027,1,true),arrayOf(EffectRow(776,13,0,0,2),EffectRow(98,15,17,0,0),EffectRow(98,15,17,0,0)));
        EFFECTS.put(key(21027,2,false),arrayOf(EffectRow(776,13,0,0,2),EffectRow(98,14,16,0,0),EffectRow(98,14,16,0,0)));
        EFFECTS.put(key(21027,2,true),arrayOf(EffectRow(776,13,0,0,2),EffectRow(98,17,19,0,0),EffectRow(98,17,19,0,0)));
        EFFECTS.put(key(21027,3,false),arrayOf(EffectRow(776,13,0,0,2),EffectRow(98,16,18,0,0),EffectRow(98,16,18,0,0)));
        EFFECTS.put(key(21027,3,true),arrayOf(EffectRow(776,13,0,0,2),EffectRow(98,19,21,0,0),EffectRow(98,19,21,0,0)));
        EFFECTS.put(key(21029,1,false),arrayOf(EffectRow(1160,20662,1,0,0),EffectRow(1020,150,0,0,1),EffectRow(1097,3,0,0,0),EffectRow(1031,0,0,0,0)));
        EFFECTS.put(key(21029,2,false),arrayOf(EffectRow(1160,20662,1,0,0),EffectRow(1020,150,0,0,1),EffectRow(1097,3,0,0,0),EffectRow(1031,0,0,0,0)));
        EFFECTS.put(key(21029,3,false),arrayOf(EffectRow(1160,20662,1,0,0),EffectRow(1020,150,0,0,1),EffectRow(1097,3,0,0,0),EffectRow(1031,0,0,0,0)));
        EFFECTS.put(key(21031,1,false),arrayOf(EffectRow(94,16,18,0,0),EffectRow(94,8,9,0,0)));
        EFFECTS.put(key(21031,1,true),arrayOf(EffectRow(94,20,22,0,0),EffectRow(94,10,11,0,0)));
        EFFECTS.put(key(21031,2,false),arrayOf(EffectRow(94,22,24,0,0),EffectRow(94,11,12,0,0)));
        EFFECTS.put(key(21031,2,true),arrayOf(EffectRow(94,26,28,0,0),EffectRow(94,13,14,0,0)));
        EFFECTS.put(key(21031,3,false),arrayOf(EffectRow(94,28,30,0,0),EffectRow(94,14,15,0,0)));
        EFFECTS.put(key(21031,3,true),arrayOf(EffectRow(94,32,36,0,0),EffectRow(94,16,18,0,0)));
        EFFECTS.put(key(21033,1,false),arrayOf(EffectRow(950,0,0,3795,1),EffectRow(950,0,0,3795,1),EffectRow(1160,13430,1,999,0),EffectRow(1160,13430,1,999,0),EffectRow(950,0,0,2512,3),EffectRow(950,0,0,2512,1),EffectRow(950,0,0,2512,1),EffectRow(5,4,0,0,0),EffectRow(265,10,0,0,3)));
        EFFECTS.put(key(21033,1,true),arrayOf(EffectRow(950,0,0,3795,1),EffectRow(950,0,0,3795,1),EffectRow(1160,13430,1,999,0),EffectRow(1160,13430,1,999,0),EffectRow(950,0,0,2512,1),EffectRow(950,0,0,2512,3),EffectRow(950,0,0,2512,1),EffectRow(5,4,0,0,0),EffectRow(265,13,0,0,3)));
        EFFECTS.put(key(21033,2,false),arrayOf(EffectRow(950,0,0,3795,1),EffectRow(950,0,0,3795,1),EffectRow(1160,13430,2,999,0),EffectRow(1160,13430,2,999,0),EffectRow(950,0,0,2512,3),EffectRow(950,0,0,2512,1),EffectRow(950,0,0,2512,1),EffectRow(5,5,0,0,0),EffectRow(265,15,0,0,3)));
        EFFECTS.put(key(21033,2,true),arrayOf(EffectRow(950,0,0,3795,1),EffectRow(950,0,0,3795,1),EffectRow(1160,13430,2,0,0),EffectRow(1160,13430,2,0,0),EffectRow(950,0,0,2512,1),EffectRow(950,0,0,2512,3),EffectRow(950,0,0,2512,1),EffectRow(5,5,0,0,0),EffectRow(265,18,0,0,3)));
        EFFECTS.put(key(21033,3,false),arrayOf(EffectRow(950,0,0,3795,1),EffectRow(950,0,0,3795,1),EffectRow(1160,13430,3,999,0),EffectRow(1160,13430,3,999,0),EffectRow(950,0,0,2512,3),EffectRow(950,0,0,2512,1),EffectRow(950,0,0,2512,1),EffectRow(5,6,0,0,0),EffectRow(265,20,0,0,3)));
        EFFECTS.put(key(21033,3,true),arrayOf(EffectRow(950,0,0,3795,1),EffectRow(950,0,0,3795,1),EffectRow(1160,13430,3,999,0),EffectRow(1160,13430,3,999,0),EffectRow(950,0,0,2512,1),EffectRow(950,0,0,2512,3),EffectRow(950,0,0,2512,1),EffectRow(5,6,0,0,0),EffectRow(265,23,0,0,3)));
        EFFECTS.put(key(21035,1,false),arrayOf(EffectRow(1160,20643,2,999,0),EffectRow(97,15,17,0,0),EffectRow(2960,20643,1,999,0),EffectRow(792,23537,1,0,0)));
        EFFECTS.put(key(21035,1,true),arrayOf(EffectRow(1160,20643,2,999,0),EffectRow(97,18,20,0,0),EffectRow(2960,20643,1,999,0),EffectRow(792,23537,1,0,0)));
        EFFECTS.put(key(21035,2,false),arrayOf(EffectRow(1160,20643,2,999,0),EffectRow(97,19,21,0,0),EffectRow(2960,20643,1,999,0),EffectRow(792,23537,1,0,0)));
        EFFECTS.put(key(21035,2,true),arrayOf(EffectRow(1160,20643,2,999,0),EffectRow(97,23,25,0,0),EffectRow(2960,20643,1,999,0),EffectRow(792,23537,1,0,0)));
        EFFECTS.put(key(21037,1,false),arrayOf(EffectRow(950,0,0,97,2),EffectRow(792,23538,1,0,0),EffectRow(792,20497,1,999,0),EffectRow(792,20497,1,999,0),EffectRow(1009,0,0,0,0),EffectRow(950,0,0,2511,2)));
        EFFECTS.put(key(21037,2,false),arrayOf(EffectRow(950,0,0,97,2),EffectRow(792,23538,1,0,0),EffectRow(792,20497,1,999,0),EffectRow(792,20497,1,999,0),EffectRow(1009,0,0,0,0),EffectRow(950,0,0,2511,2)));
        EFFECTS.put(key(21039,1,false),arrayOf(EffectRow(96,27,30,0,0),EffectRow(96,27,30,0,0),EffectRow(96,27,30,0,0),EffectRow(1079,2,0,0,1),EffectRow(1079,2,0,0,1),EffectRow(1079,2,0,0,1),EffectRow(1106,0,0,0,0)));
        EFFECTS.put(key(21039,1,true),arrayOf(EffectRow(96,32,36,0,0),EffectRow(96,32,36,0,0),EffectRow(96,32,36,0,0),EffectRow(1079,2,0,0,1),EffectRow(1079,2,0,0,1),EffectRow(1079,2,0,0,1),EffectRow(1106,0,0,0,0)));
        EFFECTS.put(key(21039,2,false),arrayOf(EffectRow(96,33,37,0,0),EffectRow(96,33,37,0,0),EffectRow(96,33,37,0,0),EffectRow(1079,2,0,0,1),EffectRow(1079,2,0,0,1),EffectRow(1079,2,0,0,1),EffectRow(1106,0,0,0,0)));
        EFFECTS.put(key(21039,2,true),arrayOf(EffectRow(96,40,44,0,0),EffectRow(96,40,44,0,0),EffectRow(96,40,44,0,0),EffectRow(1079,2,0,0,1),EffectRow(1079,2,0,0,1),EffectRow(1079,2,0,0,1),EffectRow(1106,0,0,0,0)));
        EFFECTS.put(key(21041,1,false),arrayOf(EffectRow(1033,50,0,0,2),EffectRow(792,23540,1,0,2),EffectRow(792,20497,1,999,0),EffectRow(792,20497,1,999,0),EffectRow(792,20497,1,999,0),EffectRow(792,23539,1,0,0),EffectRow(792,20502,1,0,0),EffectRow(792,20502,1,0,0),EffectRow(792,20502,1,0,0)));
        EFFECTS.put(key(21041,2,false),arrayOf(EffectRow(1033,50,0,0,2),EffectRow(792,23540,1,0,2),EffectRow(792,20497,1,999,0),EffectRow(792,20497,1,999,0),EffectRow(792,20497,1,999,0),EffectRow(792,23539,1,0,0),EffectRow(792,20502,1,0,0),EffectRow(792,20502,1,0,0),EffectRow(792,20502,1,0,0)));
        EFFECTS.put(key(21043,1,false),arrayOf(EffectRow(950,0,0,92,2),EffectRow(792,23537,1,0,0),EffectRow(792,20497,1,999,0)));
        EFFECTS.put(key(21043,2,false),arrayOf(EffectRow(950,0,0,92,2),EffectRow(792,23537,1,0,0),EffectRow(792,20497,1,999,0)));
    }

    private fun key(spellId: Int, grade: Int, critical: Boolean): String {
        return spellId.toString() + ":" + grade + ":" + (if (critical) 1 else 0)
    }

    @JvmStatic
    fun sourceSpellId(spellId: Int): Int {
        val v = SOURCE_BY_ALIAS[spellId]
        return v ?: 0
    }

    @JvmStatic
    fun effects(spellId: Int, grade: Int, critical: Boolean): Array<EffectRow> {
        var rows = EFFECTS[key(spellId, grade, critical)]
        if (rows == null && critical) rows = EFFECTS[key(spellId, grade, false)]
        return rows ?: emptyArray()
    }

    @JvmStatic
    fun aliases(): Map<Int, Int> {
        return Collections.unmodifiableMap(SOURCE_BY_ALIAS)
    }
}
