/*
Versión: 1.0.121-r125
Author: Demonis contributor
Script/File: ZobalRuntimeData.java
Descripción: Dadas runtime de 22 hechizos Zobal reconstruites a salir de la mécanique Dofus Portal y de su adaptation Demonis Retro.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import java.util.ArrayList
import java.util.Collections
import java.util.HashMap

object ZobalRuntimeData {
    private val RANKS = HashMap<Int, MutableMap<Int, RankData>>()
    private val SOURCES = HashMap<Int, Int>()

    init {
        register(22001, 13425, RankData(1, 2, 1, 6, 5, 4, 2, 0, "", arrayOf(EffectData(99, 7, 9, 0, 0, "", "P", 0, 0, false), EffectData(116, 2, 2, 0, 1, "", "P", 0, 0, false), EffectData(99, 10, 12, 0, 0, "", "P", 0, 0, true), EffectData(116, 2, 2, 0, 1, "", "P", 0, 0, true))))
        register(22001, 13425, RankData(2, 2, 1, 7, 5, 4, 2, 0, "", arrayOf(EffectData(99, 10, 12, 0, 0, "", "P", 0, 0, false), EffectData(116, 3, 3, 0, 1, "", "P", 0, 0, false), EffectData(99, 13, 15, 0, 0, "", "P", 0, 0, true), EffectData(116, 3, 3, 0, 1, "", "P", 0, 0, true))))
        register(22001, 13425, RankData(3, 2, 1, 8, 5, 4, 2, 0, "", arrayOf(EffectData(99, 13, 15, 0, 0, "", "P", 0, 0, false), EffectData(116, 4, 4, 0, 1, "", "P", 0, 0, false), EffectData(99, 16, 18, 0, 0, "", "P", 0, 0, true), EffectData(116, 4, 4, 0, 1, "", "P", 0, 0, true))))
        register(22003, 13420, RankData(1, 3, 0, 0, 15, 2, 0, 0, "", arrayOf(EffectData(92, 12, 15, 0, 0, "", "C", 1, 0, false), EffectData(754, 10, 10, 0, 1, "", "C", 1, 0, false), EffectData(92, 14, 18, 0, 0, "", "C", 1, 0, true), EffectData(754, 10, 10, 0, 1, "", "C", 1, 0, true))))
        register(22003, 13420, RankData(2, 3, 0, 0, 15, 2, 0, 0, "", arrayOf(EffectData(92, 17, 20, 0, 0, "", "C", 1, 0, false), EffectData(754, 20, 20, 0, 1, "", "C", 1, 0, false), EffectData(92, 20, 24, 0, 0, "", "C", 1, 0, true), EffectData(754, 20, 20, 0, 1, "", "C", 1, 0, true))))
        register(22003, 13420, RankData(3, 3, 0, 0, 15, 2, 0, 0, "", arrayOf(EffectData(92, 22, 25, 0, 0, "", "C", 1, 0, false), EffectData(754, 30, 30, 0, 1, "", "C", 1, 0, false), EffectData(92, 26, 30, 0, 0, "", "C", 1, 0, true), EffectData(754, 30, 30, 0, 1, "", "C", 1, 0, true))))
        register(22005, 13391, RankData(1, 3, 0, 5, 15, 2, 0, 0, "", arrayOf(EffectData(91, 12, 15, 0, 0, "", "C", 1, 0, false), EffectData(6, 1, 1, 0, 0, "", "C", 1, 0, false), EffectData(91, 14, 18, 0, 0, "", "C", 1, 0, true), EffectData(6, 1, 1, 0, 0, "", "C", 1, 0, true))))
        register(22005, 13391, RankData(2, 3, 0, 6, 15, 2, 0, 0, "", arrayOf(EffectData(91, 17, 20, 0, 0, "", "C", 1, 0, false), EffectData(6, 1, 1, 0, 0, "", "C", 1, 0, false), EffectData(91, 20, 24, 0, 0, "", "C", 1, 0, true), EffectData(6, 1, 1, 0, 0, "", "C", 1, 0, true))))
        register(22005, 13391, RankData(3, 3, 0, 7, 15, 2, 0, 0, "", arrayOf(EffectData(91, 22, 25, 0, 0, "", "C", 1, 0, false), EffectData(6, 2, 2, 0, 0, "", "C", 1, 0, false), EffectData(91, 26, 30, 0, 0, "", "C", 1, 0, true), EffectData(6, 2, 2, 0, 0, "", "C", 1, 0, true))))
        register(22007, 13415, RankData(1, 4, 1, 5, 25, 3, 2, 0, "", arrayOf(EffectData(1042, 4, 4, 0, 0, "", "P", 0, 0, false), EffectData(98, 20, 24, 0, 0, "", "P", 0, 0, false), EffectData(1042, 4, 4, 0, 0, "", "P", 0, 0, true), EffectData(98, 24, 29, 0, 0, "", "P", 0, 0, true))))
        register(22007, 13415, RankData(2, 4, 1, 6, 25, 3, 2, 0, "", arrayOf(EffectData(1042, 4, 4, 0, 0, "", "P", 0, 0, false), EffectData(98, 28, 32, 0, 0, "", "P", 0, 0, false), EffectData(1042, 4, 4, 0, 0, "", "P", 0, 0, true), EffectData(98, 34, 38, 0, 0, "", "P", 0, 0, true))))
        register(22007, 13415, RankData(3, 4, 1, 7, 25, 3, 2, 0, "", arrayOf(EffectData(1042, 4, 4, 0, 0, "", "P", 0, 0, false), EffectData(98, 36, 40, 0, 0, "", "P", 0, 0, false), EffectData(1042, 4, 4, 0, 0, "", "P", 0, 0, true), EffectData(98, 43, 48, 0, 0, "", "P", 0, 0, true))))
        register(22009, 13386, RankData(1, 1, 0, 0, 0, 0, 0, 2, "", arrayOf(EffectData(111, 1, 1, 0, 1, "", "X", 1, 0, false), EffectData(6, 1, 1, 0, 0, "", "X", 2, 0, false), EffectData(111, 1, 1, 0, 1, "", "X", 1, 0, true), EffectData(6, 1, 1, 0, 0, "", "X", 2, 0, true))))
        register(22009, 13386, RankData(2, 1, 0, 0, 0, 0, 0, 2, "", arrayOf(EffectData(111, 1, 1, 0, 1, "", "X", 1, 0, false), EffectData(6, 1, 1, 0, 0, "", "X", 2, 0, false), EffectData(111, 1, 1, 0, 1, "", "X", 1, 0, true), EffectData(6, 1, 1, 0, 0, "", "X", 2, 0, true))))
        register(22009, 13386, RankData(3, 1, 0, 0, 0, 0, 0, 2, "", arrayOf(EffectData(111, 1, 1, 0, 1, "", "X", 1, 0, false), EffectData(6, 1, 1, 0, 0, "", "X", 2, 0, false), EffectData(111, 1, 1, 0, 1, "", "X", 1, 0, true), EffectData(6, 1, 1, 0, 0, "", "X", 2, 0, true))))
        register(22011, 13397, RankData(1, 4, 0, 0, 25, 0, 0, 3, "", arrayOf(EffectData(1020, 100, 100, 0, 2, "", "C", 3, 0, false), EffectData(1020, 100, 100, 0, 2, "", "C", 3, 0, true))))
        register(22011, 13397, RankData(2, 4, 0, 0, 25, 0, 0, 3, "", arrayOf(EffectData(1020, 120, 120, 0, 2, "", "C", 3, 0, false), EffectData(1020, 120, 120, 0, 2, "", "C", 3, 0, true))))
        register(22011, 13397, RankData(3, 4, 0, 0, 25, 0, 0, 3, "", arrayOf(EffectData(1020, 140, 140, 0, 2, "", "C", 3, 0, false), EffectData(1020, 140, 140, 0, 2, "", "C", 3, 0, true))))
        register(22013, 13403, RankData(1, 3, 1, 1, 10, 0, 0, 2, "", arrayOf(EffectData(1041, 2, 2, 0, 0, "", "P", 0, 0, false), EffectData(99, 5, 7, 0, 0, "", "P", 0, 0, false), EffectData(97, 5, 7, 0, 0, "", "P", 0, 0, false), EffectData(96, 5, 7, 0, 0, "", "P", 0, 0, false), EffectData(98, 5, 7, 0, 0, "", "P", 0, 0, false), EffectData(5, 3, 3, 0, 0, "", "P", 0, 0, false), EffectData(1041, 2, 2, 0, 0, "", "P", 0, 0, true), EffectData(99, 6, 8, 0, 0, "", "P", 0, 0, true), EffectData(97, 6, 8, 0, 0, "", "P", 0, 0, true), EffectData(96, 6, 8, 0, 0, "", "P", 0, 0, true), EffectData(98, 6, 8, 0, 0, "", "P", 0, 0, true), EffectData(5, 3, 3, 0, 0, "", "P", 0, 0, true))))
        register(22013, 13403, RankData(2, 3, 1, 1, 10, 0, 0, 2, "", arrayOf(EffectData(1041, 2, 2, 0, 0, "", "P", 0, 0, false), EffectData(99, 7, 9, 0, 0, "", "P", 0, 0, false), EffectData(97, 7, 9, 0, 0, "", "P", 0, 0, false), EffectData(96, 7, 9, 0, 0, "", "P", 0, 0, false), EffectData(98, 7, 9, 0, 0, "", "P", 0, 0, false), EffectData(5, 3, 3, 0, 0, "", "P", 0, 0, false), EffectData(1041, 2, 2, 0, 0, "", "P", 0, 0, true), EffectData(99, 8, 11, 0, 0, "", "P", 0, 0, true), EffectData(97, 8, 11, 0, 0, "", "P", 0, 0, true), EffectData(96, 8, 11, 0, 0, "", "P", 0, 0, true), EffectData(98, 8, 11, 0, 0, "", "P", 0, 0, true), EffectData(5, 3, 3, 0, 0, "", "P", 0, 0, true))))
        register(22013, 13403, RankData(3, 3, 1, 1, 10, 0, 0, 2, "", arrayOf(EffectData(1041, 2, 2, 0, 0, "", "P", 0, 0, false), EffectData(99, 9, 11, 0, 0, "", "P", 0, 0, false), EffectData(97, 9, 11, 0, 0, "", "P", 0, 0, false), EffectData(96, 9, 11, 0, 0, "", "P", 0, 0, false), EffectData(98, 9, 11, 0, 0, "", "P", 0, 0, false), EffectData(5, 3, 3, 0, 0, "", "P", 0, 0, false), EffectData(1041, 2, 2, 0, 0, "", "P", 0, 0, true), EffectData(99, 11, 13, 0, 0, "", "P", 0, 0, true), EffectData(97, 11, 13, 0, 0, "", "P", 0, 0, true), EffectData(96, 11, 13, 0, 0, "", "P", 0, 0, true), EffectData(98, 11, 13, 0, 0, "", "P", 0, 0, true), EffectData(5, 3, 3, 0, 0, "", "P", 0, 0, true))))
        register(22015, 13387, RankData(1, 1, 0, 0, 0, 0, 0, 2, "", arrayOf(EffectData(752, 10, 10, 0, 1, "", "X", 1, 0, false), EffectData(128, 1, 1, 0, 1, "", "X", 1, 0, false), EffectData(752, 10, 10, 0, 1, "", "X", 1, 0, true), EffectData(128, 1, 1, 0, 1, "", "X", 1, 0, true))))
        register(22015, 13387, RankData(2, 1, 0, 0, 0, 0, 0, 2, "", arrayOf(EffectData(752, 20, 20, 0, 1, "", "X", 1, 0, false), EffectData(128, 1, 1, 0, 1, "", "X", 1, 0, false), EffectData(752, 20, 20, 0, 1, "", "X", 1, 0, true), EffectData(128, 1, 1, 0, 1, "", "X", 1, 0, true))))
        register(22015, 13387, RankData(3, 1, 0, 0, 0, 0, 0, 2, "", arrayOf(EffectData(752, 30, 30, 0, 1, "", "X", 1, 0, false), EffectData(128, 1, 1, 0, 1, "", "X", 1, 0, false), EffectData(752, 30, 30, 0, 1, "", "X", 1, 0, true), EffectData(128, 1, 1, 0, 1, "", "X", 1, 0, true))))
        register(22017, 13422, RankData(1, 3, 1, 4, 15, 3, 2, 0, "", arrayOf(EffectData(96, 15, 18, 0, 0, "", "P", 0, 0, false), EffectData(145, 10, 10, 0, 1, "", "P", 0, 0, false), EffectData(96, 18, 22, 0, 0, "", "P", 0, 0, true), EffectData(145, 10, 10, 0, 1, "", "P", 0, 0, true))))
        register(22017, 13422, RankData(2, 3, 1, 5, 15, 3, 2, 0, "", arrayOf(EffectData(96, 21, 24, 0, 0, "", "P", 0, 0, false), EffectData(145, 15, 15, 0, 1, "", "P", 0, 0, false), EffectData(96, 25, 29, 0, 0, "", "P", 0, 0, true), EffectData(145, 15, 15, 0, 1, "", "P", 0, 0, true))))
        register(22017, 13422, RankData(3, 3, 1, 6, 15, 3, 2, 0, "", arrayOf(EffectData(96, 27, 30, 0, 0, "", "P", 0, 0, false), EffectData(145, 20, 20, 0, 1, "", "P", 0, 0, false), EffectData(96, 32, 36, 0, 0, "", "P", 0, 0, true), EffectData(145, 20, 20, 0, 1, "", "P", 0, 0, true))))
        register(22019, 13388, RankData(1, 1, 0, 0, 0, 0, 0, 2, "", arrayOf(EffectData(2800, 10, 10, 0, 1, "", "X", 1, 0, false), EffectData(753, 10, 10, 0, 1, "", "X", 1, 0, false), EffectData(2800, 10, 10, 0, 1, "", "X", 1, 0, true), EffectData(753, 10, 10, 0, 1, "", "X", 1, 0, true))))
        register(22019, 13388, RankData(2, 1, 0, 0, 0, 0, 0, 2, "", arrayOf(EffectData(2800, 15, 15, 0, 1, "", "X", 1, 0, false), EffectData(753, 20, 20, 0, 1, "", "X", 1, 0, false), EffectData(2800, 15, 15, 0, 1, "", "X", 1, 0, true), EffectData(753, 20, 20, 0, 1, "", "X", 1, 0, true))))
        register(22019, 13388, RankData(3, 1, 0, 0, 0, 0, 0, 2, "", arrayOf(EffectData(2800, 20, 20, 0, 1, "", "X", 1, 0, false), EffectData(753, 30, 30, 0, 1, "", "X", 1, 0, false), EffectData(2800, 20, 20, 0, 1, "", "X", 1, 0, true), EffectData(753, 30, 30, 0, 1, "", "X", 1, 0, true))))
        register(22021, 13394, RankData(1, 3, 1, 3, 15, 2, 1, 0, "", arrayOf(EffectData(97, 20, 24, 0, 0, "", "P", 0, 0, false), EffectData(112, 20, 20, 0, 1, "", "P", 0, 0, false), EffectData(97, 24, 29, 0, 0, "", "P", 0, 0, true), EffectData(112, 20, 20, 0, 1, "", "P", 0, 0, true))))
        register(22021, 13394, RankData(2, 3, 1, 3, 15, 2, 1, 0, "", arrayOf(EffectData(97, 28, 32, 0, 0, "", "P", 0, 0, false), EffectData(112, 30, 30, 0, 1, "", "P", 0, 0, false), EffectData(97, 34, 38, 0, 0, "", "P", 0, 0, true), EffectData(112, 30, 30, 0, 1, "", "P", 0, 0, true))))
        register(22021, 13394, RankData(3, 3, 1, 3, 15, 2, 1, 0, "", arrayOf(EffectData(97, 36, 40, 0, 0, "", "P", 0, 0, false), EffectData(112, 40, 40, 0, 1, "", "P", 0, 0, false), EffectData(97, 43, 48, 0, 0, "", "P", 0, 0, true), EffectData(112, 40, 40, 0, 1, "", "P", 0, 0, true))))
        register(22023, 13398, RankData(1, 2, 1, 6, 0, 2, 1, 0, "", arrayOf(EffectData(1020, 80, 80, 0, 2, "", "P", 0, 0, false), EffectData(1020, 80, 80, 0, 2, "", "P", 0, 0, true))))
        register(22023, 13398, RankData(2, 2, 1, 7, 0, 2, 1, 0, "", arrayOf(EffectData(1020, 100, 100, 0, 2, "", "P", 0, 0, false), EffectData(1020, 100, 100, 0, 2, "", "P", 0, 0, true))))
        register(22023, 13398, RankData(3, 2, 1, 8, 0, 2, 1, 0, "", arrayOf(EffectData(1020, 120, 120, 0, 2, "", "P", 0, 0, false), EffectData(1020, 120, 120, 0, 2, "", "P", 0, 0, true))))
        register(22025, 13395, RankData(1, 3, 1, 5, 15, 2, 0, 0, "", arrayOf(EffectData(98, 20, 24, 0, 0, "", "C", 1, 0, false), EffectData(98, 24, 29, 0, 0, "", "C", 1, 0, true))))
        register(22025, 13395, RankData(2, 3, 1, 6, 15, 2, 0, 0, "", arrayOf(EffectData(98, 28, 32, 0, 0, "", "C", 1, 0, false), EffectData(98, 34, 38, 0, 0, "", "C", 1, 0, true))))
        register(22025, 13395, RankData(3, 3, 1, 7, 15, 2, 0, 0, "", arrayOf(EffectData(98, 36, 40, 0, 0, "", "C", 1, 0, false), EffectData(98, 43, 48, 0, 0, "", "C", 1, 0, true))))
        register(22027, 13401, RankData(1, 2, 1, 4, 0, 2, 0, 1, "", arrayOf(EffectData(128, 1, 1, 0, 1, "", "P", 0, 0, false), EffectData(128, 1, 1, 0, 1, "", "P", 0, 0, true))))
        register(22027, 13401, RankData(2, 2, 1, 5, 0, 2, 0, 1, "", arrayOf(EffectData(128, 1, 1, 0, 1, "", "P", 0, 0, false), EffectData(128, 1, 1, 0, 1, "", "P", 0, 0, true))))
        register(22027, 13401, RankData(3, 2, 1, 6, 0, 2, 0, 1, "", arrayOf(EffectData(128, 2, 2, 0, 1, "", "P", 0, 0, false), EffectData(128, 2, 2, 0, 1, "", "P", 0, 0, true))))
        register(22029, 13423, RankData(1, 3, 1, 4, 15, 2, 1, 0, "", arrayOf(EffectData(99, 20, 24, 0, 0, "", "P", 0, 0, false), EffectData(138, 50, 50, 0, 1, "", "P", 0, 0, false), EffectData(99, 24, 29, 0, 0, "", "P", 0, 0, true), EffectData(138, 50, 50, 0, 1, "", "P", 0, 0, true))))
        register(22029, 13423, RankData(2, 3, 1, 5, 15, 2, 1, 0, "", arrayOf(EffectData(99, 28, 32, 0, 0, "", "P", 0, 0, false), EffectData(138, 75, 75, 0, 1, "", "P", 0, 0, false), EffectData(99, 34, 38, 0, 0, "", "P", 0, 0, true), EffectData(138, 75, 75, 0, 1, "", "P", 0, 0, true))))
        register(22029, 13423, RankData(3, 3, 1, 6, 15, 2, 1, 0, "", arrayOf(EffectData(99, 36, 40, 0, 0, "", "P", 0, 0, false), EffectData(138, 100, 100, 0, 1, "", "P", 0, 0, false), EffectData(99, 43, 48, 0, 0, "", "P", 0, 0, true), EffectData(138, 100, 100, 0, 1, "", "P", 0, 0, true))))
        register(22031, 13400, RankData(1, 2, 1, 6, 0, 2, 1, 0, "", arrayOf(EffectData(1042, 3, 3, 0, 0, "", "P", 0, 0, false), EffectData(1042, 3, 3, 0, 0, "", "P", 0, 0, true))))
        register(22031, 13400, RankData(2, 2, 1, 7, 0, 2, 1, 0, "", arrayOf(EffectData(1042, 4, 4, 0, 0, "", "P", 0, 0, false), EffectData(1042, 4, 4, 0, 0, "", "P", 0, 0, true))))
        register(22031, 13400, RankData(3, 2, 1, 8, 0, 2, 1, 0, "", arrayOf(EffectData(1042, 5, 5, 0, 0, "", "P", 0, 0, false), EffectData(1042, 5, 5, 0, 0, "", "P", 0, 0, true))))
        register(22033, 13393, RankData(1, 3, 1, 6, 15, 2, 1, 0, "", arrayOf(EffectData(97, 15, 18, 0, 0, "", "P", 0, 0, false), EffectData(1080, 1, 1, 0, 1, "", "P", 0, 0, false), EffectData(97, 18, 22, 0, 0, "", "P", 0, 0, true), EffectData(1080, 1, 1, 0, 1, "", "P", 0, 0, true))))
        register(22033, 13393, RankData(2, 3, 1, 7, 15, 2, 1, 0, "", arrayOf(EffectData(97, 21, 24, 0, 0, "", "P", 0, 0, false), EffectData(1080, 2, 2, 0, 1, "", "P", 0, 0, false), EffectData(97, 25, 29, 0, 0, "", "P", 0, 0, true), EffectData(1080, 2, 2, 0, 1, "", "P", 0, 0, true))))
        register(22033, 13393, RankData(3, 3, 1, 8, 15, 2, 1, 0, "", arrayOf(EffectData(97, 27, 30, 0, 0, "", "P", 0, 0, false), EffectData(1080, 3, 3, 0, 1, "", "P", 0, 0, false), EffectData(97, 32, 36, 0, 0, "", "P", 0, 0, true), EffectData(1080, 3, 3, 0, 1, "", "P", 0, 0, true))))
        register(22035, 13396, RankData(1, 4, 1, 4, 15, 2, 1, 0, "", arrayOf(EffectData(1042, 3, 3, 0, 0, "", "P", 0, 0, false), EffectData(96, 20, 24, 0, 0, "", "P", 0, 0, false), EffectData(5, 2, 2, 0, 0, "", "P", 0, 0, false), EffectData(1042, 3, 3, 0, 0, "", "P", 0, 0, true), EffectData(96, 24, 29, 0, 0, "", "P", 0, 0, true), EffectData(5, 2, 2, 0, 0, "", "P", 0, 0, true))))
        register(22035, 13396, RankData(2, 4, 1, 5, 15, 2, 1, 0, "", arrayOf(EffectData(1042, 3, 3, 0, 0, "", "P", 0, 0, false), EffectData(96, 28, 32, 0, 0, "", "P", 0, 0, false), EffectData(5, 3, 3, 0, 0, "", "P", 0, 0, false), EffectData(1042, 3, 3, 0, 0, "", "P", 0, 0, true), EffectData(96, 34, 38, 0, 0, "", "P", 0, 0, true), EffectData(5, 3, 3, 0, 0, "", "P", 0, 0, true))))
        register(22035, 13396, RankData(3, 4, 1, 6, 15, 2, 1, 0, "", arrayOf(EffectData(1042, 3, 3, 0, 0, "", "P", 0, 0, false), EffectData(96, 36, 40, 0, 0, "", "P", 0, 0, false), EffectData(5, 4, 4, 0, 0, "", "P", 0, 0, false), EffectData(1042, 3, 3, 0, 0, "", "P", 0, 0, true), EffectData(96, 43, 48, 0, 0, "", "P", 0, 0, true), EffectData(5, 4, 4, 0, 0, "", "P", 0, 0, true))))
        register(22037, 13402, RankData(1, 2, 1, 6, 0, 2, 1, 2, "", arrayOf()))
        register(22037, 13402, RankData(2, 2, 1, 7, 0, 2, 1, 2, "", arrayOf()))
        register(22037, 13402, RankData(3, 2, 1, 8, 0, 2, 1, 2, "", arrayOf()))
        register(22039, 13399, RankData(1, 2, 0, 0, 0, 0, 0, 3, "", arrayOf(EffectData(1048, 10, 10, 0, 2, "", "P", 0, 0, false), EffectData(1020, 100, 100, 0, 2, "", "C", 1, 0, false), EffectData(1048, 10, 10, 0, 2, "", "P", 0, 0, true), EffectData(1020, 100, 100, 0, 2, "", "C", 1, 0, true))))
        register(22039, 13399, RankData(2, 2, 0, 0, 0, 0, 0, 3, "", arrayOf(EffectData(1048, 15, 15, 0, 2, "", "P", 0, 0, false), EffectData(1020, 125, 125, 0, 2, "", "C", 1, 0, false), EffectData(1048, 15, 15, 0, 2, "", "P", 0, 0, true), EffectData(1020, 125, 125, 0, 2, "", "C", 1, 0, true))))
        register(22039, 13399, RankData(3, 2, 0, 0, 0, 0, 0, 3, "", arrayOf(EffectData(1048, 20, 20, 0, 2, "", "P", 0, 0, false), EffectData(1020, 150, 150, 0, 2, "", "C", 1, 0, false), EffectData(1048, 20, 20, 0, 2, "", "P", 0, 0, true), EffectData(1020, 150, 150, 0, 2, "", "C", 1, 0, true))))
        register(22041, 13424, RankData(1, 3, 1, 5, 0, 1, 1, 2, "", arrayOf(EffectData(181, 211, 211, 0, 0, "", "P", 0, 0, false), EffectData(1020, 50, 50, 0, 1, "", "P", 0, 0, false), EffectData(6, 1, 1, 0, 0, "", "C", 1, 0, false), EffectData(128, 1, 1, 0, 1, "", "P", 0, 0, false), EffectData(5, 1, 1, 0, 0, "", "X", 1, 0, false), EffectData(181, 211, 211, 0, 0, "", "P", 0, 0, true), EffectData(1020, 50, 50, 0, 1, "", "P", 0, 0, true), EffectData(6, 1, 1, 0, 0, "", "C", 1, 0, true), EffectData(128, 1, 1, 0, 1, "", "P", 0, 0, true), EffectData(5, 1, 1, 0, 0, "", "X", 1, 0, true))))
        register(22041, 13424, RankData(2, 3, 1, 6, 0, 1, 1, 2, "", arrayOf(EffectData(181, 211, 211, 0, 0, "", "P", 0, 0, false), EffectData(1020, 75, 75, 0, 1, "", "P", 0, 0, false), EffectData(6, 1, 1, 0, 0, "", "C", 1, 0, false), EffectData(128, 1, 1, 0, 1, "", "P", 0, 0, false), EffectData(5, 1, 1, 0, 0, "", "X", 1, 0, false), EffectData(181, 211, 211, 0, 0, "", "P", 0, 0, true), EffectData(1020, 75, 75, 0, 1, "", "P", 0, 0, true), EffectData(6, 1, 1, 0, 0, "", "C", 1, 0, true), EffectData(128, 1, 1, 0, 1, "", "P", 0, 0, true), EffectData(5, 1, 1, 0, 0, "", "X", 1, 0, true))))
        register(22041, 13424, RankData(3, 3, 1, 7, 0, 1, 1, 2, "", arrayOf(EffectData(181, 211, 211, 0, 0, "", "P", 0, 0, false), EffectData(1020, 100, 100, 0, 1, "", "P", 0, 0, false), EffectData(6, 1, 1, 0, 0, "", "C", 1, 0, false), EffectData(128, 2, 2, 0, 1, "", "P", 0, 0, false), EffectData(5, 2, 2, 0, 0, "", "X", 1, 0, false), EffectData(181, 211, 211, 0, 0, "", "P", 0, 0, true), EffectData(1020, 100, 100, 0, 1, "", "P", 0, 0, true), EffectData(6, 1, 1, 0, 0, "", "C", 1, 0, true), EffectData(128, 2, 2, 0, 1, "", "P", 0, 0, true), EffectData(5, 2, 2, 0, 0, "", "X", 1, 0, true))))
        register(22043, 18651, RankData(1, 4, 1, 4, 15, 1, 1, 4, "", arrayOf(EffectData(1020, 80, 80, 0, 2, "", "P", 0, 0, false), EffectData(2822, 18, 22, 0, 0, "", "P", 0, 0, false), EffectData(5, 1, 1, 0, 0, "", "P", 0, 0, false), EffectData(1020, 80, 80, 0, 2, "", "P", 0, 0, true), EffectData(2822, 22, 26, 0, 0, "", "P", 0, 0, true), EffectData(5, 1, 1, 0, 0, "", "P", 0, 0, true))))
        register(22043, 18651, RankData(2, 4, 1, 5, 15, 1, 1, 4, "", arrayOf(EffectData(1020, 100, 100, 0, 2, "", "P", 0, 0, false), EffectData(2822, 25, 29, 0, 0, "", "P", 0, 0, false), EffectData(5, 1, 1, 0, 0, "", "P", 0, 0, false), EffectData(1020, 100, 100, 0, 2, "", "P", 0, 0, true), EffectData(2822, 30, 35, 0, 0, "", "P", 0, 0, true), EffectData(5, 1, 1, 0, 0, "", "P", 0, 0, true))))
        register(22043, 18651, RankData(3, 4, 1, 6, 15, 1, 1, 4, "", arrayOf(EffectData(1020, 120, 120, 0, 2, "", "P", 0, 0, false), EffectData(2822, 32, 36, 0, 0, "", "P", 0, 0, false), EffectData(5, 2, 2, 0, 0, "", "P", 0, 0, false), EffectData(1020, 120, 120, 0, 2, "", "P", 0, 0, true), EffectData(2822, 38, 43, 0, 0, "", "P", 0, 0, true), EffectData(5, 2, 2, 0, 0, "", "P", 0, 0, true))))
    }

    private fun register(alias: Int, source: Int, rank: RankData) {
        SOURCES[alias] = source
        RANKS.computeIfAbsent(alias) { HashMap() }[rank.grade] = rank
    }

    @JvmStatic
    fun isZobalAlias(spellId: Int): Boolean {
        return SOURCES.containsKey(spellId)
    }

    @JvmStatic
    fun sourceSpellId(spellId: Int): Int {
        val source = SOURCES[spellId]
        return source ?: -1
    }

    @JvmStatic
    fun rank(spellId: Int, grade: Int): RankData? {
        val ranks = RANKS[spellId]
        if (ranks == null || ranks.isEmpty()) return null
        val exact = ranks[grade]
        if (exact != null) return exact
        var best = -1
        for (candidate in ranks.keys) if (candidate <= grade && candidate > best) best = candidate
        if (best < 0) best = Collections.min(ranks.keys)
        return ranks[best]
    }

    @JvmStatic
    fun knownSpellCount(): Int {
        return SOURCES.size
    }

    @JvmStatic
    fun knownRankCount(): Int {
        var count = 0
        for (ranks in RANKS.values) count += ranks.size
        return count
    }

    class RankData(@JvmField val grade: Int, @JvmField val apCost: Int, @JvmField val minRange: Int,
                   @JvmField val maxRange: Int, @JvmField val criticalRate: Int, @JvmField val maxPerTurn: Int,
                   @JvmField val maxPerTarget: Int, @JvmField val cooldown: Int, @JvmField val criterion: String,
                   effects: Array<EffectData>) {
        private val normalEffects = ArrayList<EffectData>()
        private val criticalEffects = ArrayList<EffectData>()

        init {
            for (effect in effects) (if (effect.critical) criticalEffects else normalEffects).add(effect)
        }

        fun effects(critical: Boolean): List<EffectData> {
            return Collections.unmodifiableList(if (critical && !criticalEffects.isEmpty()) criticalEffects else normalEffects)
        }

        fun firstEffect(effectId: Int, critical: Boolean): EffectData? {
            for (effect in effects(critical)) if (effect.effectId == effectId) return effect
            return null
        }

        fun effectsById(effectId: Int, critical: Boolean): List<EffectData> {
            val result = ArrayList<EffectData>()
            for (effect in effects(critical)) if (effect.effectId == effectId) result.add(effect)
            return result
        }
    }

    class EffectData(@JvmField val effectId: Int, @JvmField val diceNum: Int, @JvmField val diceSide: Int,
                     @JvmField val value: Int, @JvmField val duration: Int, @JvmField val targetMask: String,
                     @JvmField val shape: String, @JvmField val param1: Int, @JvmField val param2: Int,
                     @JvmField val critical: Boolean) {
        fun min(): Int {
            return diceNum
        }

        fun max(): Int {
            return if (diceSide > 0) diceSide else diceNum
        }
    }
}
