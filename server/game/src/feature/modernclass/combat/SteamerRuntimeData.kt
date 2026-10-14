/*
Versión: 1.0.121-r125
Author: Demonis contributor
Script/File: SteamerRuntimeData.java
Descripción: Dadas runtime de 22 hechizos Steamer reconstruites a salir de la mécanique Dofus Portal y de su adaptation Demonis Retro.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import java.util.ArrayList
import java.util.Collections
import java.util.HashMap

object SteamerRuntimeData {
    private val RANKS = HashMap<Int, MutableMap<Int, RankData>>()
    private val SOURCES = HashMap<Int, Int>()

    init {
        register(23026, 13875, RankData(1, 3, 0, 4, 10, 3, 0, 0, "", arrayOf(EffectData(97, 17, 20, 0, 0, "", "C", 1, 0, false), EffectData(6, 2, 2, 0, 0, "", "C", 1, 0, false), EffectData(97, 21, 24, 0, 0, "", "C", 1, 0, true), EffectData(6, 2, 2, 0, 0, "", "C", 1, 0, true))))
        register(23026, 13875, RankData(2, 3, 0, 5, 10, 3, 0, 0, "", arrayOf(EffectData(97, 21, 24, 0, 0, "", "C", 1, 0, false), EffectData(6, 2, 2, 0, 0, "", "C", 1, 0, false), EffectData(97, 25, 29, 0, 0, "", "C", 1, 0, true), EffectData(6, 2, 2, 0, 0, "", "C", 1, 0, true))))
        register(23026, 13875, RankData(3, 3, 0, 6, 10, 3, 0, 0, "", arrayOf(EffectData(97, 25, 29, 0, 0, "", "C", 1, 0, false), EffectData(6, 2, 2, 0, 0, "", "C", 1, 0, false), EffectData(97, 30, 35, 0, 0, "", "C", 1, 0, true), EffectData(6, 2, 2, 0, 0, "", "C", 1, 0, true))))
        register(23002, 13866, RankData(1, 3, 1, 6, 15, 3, 2, 0, "", arrayOf(EffectData(98, 15, 18, 0, 0, "", "P", 0, 0, false), EffectData(417, 10, 10, 0, 1, "", "P", 0, 0, false), EffectData(98, 18, 22, 0, 0, "", "P", 0, 0, true), EffectData(417, 10, 10, 0, 1, "", "P", 0, 0, true))))
        register(23002, 13866, RankData(2, 3, 1, 7, 15, 3, 2, 0, "", arrayOf(EffectData(98, 21, 24, 0, 0, "", "P", 0, 0, false), EffectData(417, 15, 15, 0, 1, "", "P", 0, 0, false), EffectData(98, 25, 29, 0, 0, "", "P", 0, 0, true), EffectData(417, 15, 15, 0, 1, "", "P", 0, 0, true))))
        register(23002, 13866, RankData(3, 3, 1, 8, 15, 3, 2, 0, "", arrayOf(EffectData(98, 27, 30, 0, 0, "", "P", 0, 0, false), EffectData(417, 20, 20, 0, 1, "", "P", 0, 0, false), EffectData(98, 32, 36, 0, 0, "", "P", 0, 0, true), EffectData(417, 20, 20, 0, 1, "", "P", 0, 0, true))))
        register(23042, 13834, RankData(1, 2, 1, 6, 0, 2, 1, 0, "", arrayOf(EffectData(6, 4, 4, 0, 0, "", "P", 0, 0, false), EffectData(6, 4, 4, 0, 0, "", "P", 0, 0, true))))
        register(23042, 13834, RankData(2, 2, 1, 7, 0, 2, 1, 0, "", arrayOf(EffectData(6, 4, 4, 0, 0, "", "P", 0, 0, false), EffectData(6, 4, 4, 0, 0, "", "P", 0, 0, true))))
        register(23042, 13834, RankData(3, 2, 1, 8, 0, 2, 1, 0, "", arrayOf(EffectData(6, 4, 4, 0, 0, "", "P", 0, 0, false), EffectData(6, 4, 4, 0, 0, "", "P", 0, 0, true))))
        register(23033, 13836, RankData(1, 3, 1, 7, 15, 2, 1, 0, "", arrayOf(EffectData(3002, 18, 22, 0, 0, "", "P", 0, 0, false), EffectData(3002, 22, 26, 0, 0, "", "P", 0, 0, true))))
        register(23033, 13836, RankData(2, 3, 1, 8, 15, 2, 1, 0, "", arrayOf(EffectData(3002, 24, 28, 0, 0, "", "P", 0, 0, false), EffectData(3002, 29, 34, 0, 0, "", "P", 0, 0, true))))
        register(23033, 13836, RankData(3, 3, 1, 9, 15, 2, 1, 0, "", arrayOf(EffectData(3002, 30, 34, 0, 0, "", "P", 0, 0, false), EffectData(3002, 36, 41, 0, 0, "", "P", 0, 0, true))))
        register(23025, 13824, RankData(1, 3, 0, 6, 15, 2, 0, 0, "", arrayOf(EffectData(98, 20, 24, 0, 0, "", "C", 1, 0, false), EffectData(5, 2, 2, 0, 0, "", "C", 1, 0, false), EffectData(98, 24, 29, 0, 0, "", "C", 1, 0, true), EffectData(5, 2, 2, 0, 0, "", "C", 1, 0, true))))
        register(23025, 13824, RankData(2, 3, 0, 7, 15, 2, 0, 0, "", arrayOf(EffectData(98, 28, 32, 0, 0, "", "C", 1, 0, false), EffectData(5, 2, 2, 0, 0, "", "C", 1, 0, false), EffectData(98, 34, 38, 0, 0, "", "C", 1, 0, true), EffectData(5, 2, 2, 0, 0, "", "C", 1, 0, true))))
        register(23025, 13824, RankData(3, 3, 0, 8, 15, 2, 0, 0, "", arrayOf(EffectData(98, 36, 40, 0, 0, "", "C", 1, 0, false), EffectData(5, 3, 3, 0, 0, "", "C", 1, 0, false), EffectData(98, 43, 48, 0, 0, "", "C", 1, 0, true), EffectData(5, 3, 3, 0, 0, "", "C", 1, 0, true))))
        register(23018, 13826, RankData(1, 3, 0, 5, 15, 2, 0, 0, "", arrayOf(EffectData(99, 15, 18, 0, 0, "", "C", 2, 0, false), EffectData(5, 2, 2, 0, 0, "", "C", 2, 0, false), EffectData(99, 18, 22, 0, 0, "", "C", 2, 0, true), EffectData(5, 2, 2, 0, 0, "", "C", 2, 0, true))))
        register(23018, 13826, RankData(2, 3, 0, 6, 15, 2, 0, 0, "", arrayOf(EffectData(99, 21, 24, 0, 0, "", "C", 2, 0, false), EffectData(5, 2, 2, 0, 0, "", "C", 2, 0, false), EffectData(99, 25, 29, 0, 0, "", "C", 2, 0, true), EffectData(5, 2, 2, 0, 0, "", "C", 2, 0, true))))
        register(23018, 13826, RankData(3, 3, 0, 7, 15, 2, 0, 0, "", arrayOf(EffectData(99, 27, 30, 0, 0, "", "C", 2, 0, false), EffectData(5, 3, 3, 0, 0, "", "C", 2, 0, false), EffectData(99, 32, 36, 0, 0, "", "C", 2, 0, true), EffectData(5, 3, 3, 0, 0, "", "C", 2, 0, true))))
        register(23022, 13869, RankData(1, 2, 1, 7, 0, 1, 0, 3, "", arrayOf(EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, false), EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, true))))
        register(23022, 13869, RankData(2, 2, 1, 8, 0, 1, 0, 3, "", arrayOf(EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, false), EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, true))))
        register(23022, 13869, RankData(3, 2, 1, 9, 0, 1, 0, 3, "", arrayOf(EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, false), EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, true))))
        register(23004, 13867, RankData(1, 3, 1, 7, 15, 2, 1, 0, "", arrayOf(EffectData(99, 15, 18, 0, 0, "", "P", 0, 0, false), EffectData(171, 5, 5, 0, 1, "", "P", 0, 0, false), EffectData(99, 18, 22, 0, 0, "", "P", 0, 0, true), EffectData(171, 5, 5, 0, 1, "", "P", 0, 0, true))))
        register(23004, 13867, RankData(2, 3, 1, 8, 15, 2, 1, 0, "", arrayOf(EffectData(99, 21, 24, 0, 0, "", "P", 0, 0, false), EffectData(171, 7, 7, 0, 1, "", "P", 0, 0, false), EffectData(99, 25, 29, 0, 0, "", "P", 0, 0, true), EffectData(171, 7, 7, 0, 1, "", "P", 0, 0, true))))
        register(23004, 13867, RankData(3, 3, 1, 9, 15, 2, 1, 0, "", arrayOf(EffectData(99, 27, 30, 0, 0, "", "P", 0, 0, false), EffectData(171, 10, 10, 0, 1, "", "P", 0, 0, false), EffectData(99, 32, 36, 0, 0, "", "P", 0, 0, true), EffectData(171, 10, 10, 0, 1, "", "P", 0, 0, true))))
        register(23027, 13821, RankData(1, 3, 1, 5, 15, 2, 1, 0, "", arrayOf(EffectData(97, 15, 18, 0, 0, "", "P", 0, 0, false), EffectData(5, 2, 2, 0, 0, "", "P", 0, 0, false), EffectData(97, 18, 22, 0, 0, "", "P", 0, 0, true), EffectData(5, 2, 2, 0, 0, "", "P", 0, 0, true))))
        register(23027, 13821, RankData(2, 3, 1, 6, 15, 2, 1, 0, "", arrayOf(EffectData(97, 21, 24, 0, 0, "", "P", 0, 0, false), EffectData(5, 2, 2, 0, 0, "", "P", 0, 0, false), EffectData(97, 25, 29, 0, 0, "", "P", 0, 0, true), EffectData(5, 2, 2, 0, 0, "", "P", 0, 0, true))))
        register(23027, 13821, RankData(3, 3, 1, 7, 15, 2, 1, 0, "", arrayOf(EffectData(97, 27, 30, 0, 0, "", "P", 0, 0, false), EffectData(5, 3, 3, 0, 0, "", "P", 0, 0, false), EffectData(97, 32, 36, 0, 0, "", "P", 0, 0, true), EffectData(5, 3, 3, 0, 0, "", "P", 0, 0, true))))
        register(23043, 13849, RankData(1, 3, 1, 7, 0, 1, 1, 3, "", arrayOf()))
        register(23043, 13849, RankData(2, 3, 1, 8, 0, 1, 1, 3, "", arrayOf()))
        register(23043, 13849, RankData(3, 3, 1, 9, 0, 1, 1, 3, "", arrayOf()))
        register(23041, 13862, RankData(1, 3, 1, 7, 0, 2, 1, 0, "", arrayOf(EffectData(4, 5, 5, 0, 0, "", "P", 0, 0, false), EffectData(3002, 18, 22, 0, 0, "", "P", 0, 0, false), EffectData(4, 5, 5, 0, 0, "", "P", 0, 0, true), EffectData(3002, 22, 26, 0, 0, "", "P", 0, 0, true))))
        register(23041, 13862, RankData(2, 3, 1, 8, 0, 2, 1, 0, "", arrayOf(EffectData(4, 6, 6, 0, 0, "", "P", 0, 0, false), EffectData(3002, 24, 28, 0, 0, "", "P", 0, 0, false), EffectData(4, 6, 6, 0, 0, "", "P", 0, 0, true), EffectData(3002, 29, 34, 0, 0, "", "P", 0, 0, true))))
        register(23041, 13862, RankData(3, 3, 1, 9, 0, 2, 1, 0, "", arrayOf(EffectData(4, 7, 7, 0, 0, "", "P", 0, 0, false), EffectData(3002, 30, 34, 0, 0, "", "P", 0, 0, false), EffectData(4, 7, 7, 0, 0, "", "P", 0, 0, true), EffectData(3002, 36, 41, 0, 0, "", "P", 0, 0, true))))
        register(23035, 13827, RankData(1, 3, 0, 5, 15, 2, 0, 0, "", arrayOf(EffectData(97, 15, 18, 0, 0, "", "C", 1, 0, false), EffectData(1080, 1, 1, 0, 1, "", "C", 1, 0, false), EffectData(97, 18, 22, 0, 0, "", "C", 1, 0, true), EffectData(1080, 1, 1, 0, 1, "", "C", 1, 0, true))))
        register(23035, 13827, RankData(2, 3, 0, 6, 15, 2, 0, 0, "", arrayOf(EffectData(97, 21, 24, 0, 0, "", "C", 1, 0, false), EffectData(1080, 2, 2, 0, 1, "", "C", 1, 0, false), EffectData(97, 25, 29, 0, 0, "", "C", 1, 0, true), EffectData(1080, 2, 2, 0, 1, "", "C", 1, 0, true))))
        register(23035, 13827, RankData(3, 3, 0, 7, 15, 2, 0, 0, "", arrayOf(EffectData(97, 27, 30, 0, 0, "", "C", 1, 0, false), EffectData(1080, 3, 3, 0, 1, "", "C", 1, 0, false), EffectData(97, 32, 36, 0, 0, "", "C", 1, 0, true), EffectData(1080, 3, 3, 0, 1, "", "C", 1, 0, true))))
        register(23020, 13823, RankData(1, 3, 1, 6, 15, 2, 1, 0, "", arrayOf(EffectData(98, 15, 18, 0, 0, "", "P", 0, 0, false), EffectData(98, 8, 10, 0, 0, "", "C", 1, 0, false), EffectData(98, 18, 22, 0, 0, "", "P", 0, 0, true), EffectData(98, 10, 12, 0, 0, "", "C", 1, 0, true))))
        register(23020, 13823, RankData(2, 3, 1, 7, 15, 2, 1, 0, "", arrayOf(EffectData(98, 21, 24, 0, 0, "", "P", 0, 0, false), EffectData(98, 11, 13, 0, 0, "", "C", 1, 0, false), EffectData(98, 25, 29, 0, 0, "", "P", 0, 0, true), EffectData(98, 13, 16, 0, 0, "", "C", 1, 0, true))))
        register(23020, 13823, RankData(3, 3, 1, 8, 15, 2, 1, 0, "", arrayOf(EffectData(98, 27, 30, 0, 0, "", "P", 0, 0, false), EffectData(98, 14, 16, 0, 0, "", "C", 1, 0, false), EffectData(98, 32, 36, 0, 0, "", "P", 0, 0, true), EffectData(98, 17, 19, 0, 0, "", "C", 1, 0, true))))
        register(23032, 13861, RankData(1, 3, 1, 5, 15, 2, 1, 0, "", arrayOf(EffectData(5, 2, 2, 0, 0, "", "P", 0, 0, false), EffectData(98, 15, 18, 0, 0, "", "P", 0, 0, false), EffectData(5, 2, 2, 0, 0, "", "P", 0, 0, true), EffectData(98, 18, 22, 0, 0, "", "P", 0, 0, true))))
        register(23032, 13861, RankData(2, 3, 1, 6, 15, 2, 1, 0, "", arrayOf(EffectData(5, 2, 2, 0, 0, "", "P", 0, 0, false), EffectData(98, 21, 24, 0, 0, "", "P", 0, 0, false), EffectData(5, 2, 2, 0, 0, "", "P", 0, 0, true), EffectData(98, 25, 29, 0, 0, "", "P", 0, 0, true))))
        register(23032, 13861, RankData(3, 3, 1, 7, 15, 2, 1, 0, "", arrayOf(EffectData(5, 3, 3, 0, 0, "", "P", 0, 0, false), EffectData(98, 27, 30, 0, 0, "", "P", 0, 0, false), EffectData(5, 3, 3, 0, 0, "", "P", 0, 0, true), EffectData(98, 32, 36, 0, 0, "", "P", 0, 0, true))))
        register(23037, 13833, RankData(1, 2, 1, 7, 0, 2, 1, 0, "", arrayOf(EffectData(1080, 2, 2, 0, 1, "", "P", 0, 0, false), EffectData(1080, 2, 2, 0, 1, "", "P", 0, 0, true))))
        register(23037, 13833, RankData(2, 2, 1, 8, 0, 2, 1, 0, "", arrayOf(EffectData(1080, 2, 2, 0, 1, "", "P", 0, 0, false), EffectData(1080, 2, 2, 0, 1, "", "P", 0, 0, true))))
        register(23037, 13833, RankData(3, 2, 1, 9, 0, 2, 1, 0, "", arrayOf(EffectData(1080, 3, 3, 0, 1, "", "P", 0, 0, false), EffectData(1080, 3, 3, 0, 1, "", "P", 0, 0, true))))
        register(23014, 13864, RankData(1, 2, 1, 7, 0, 1, 0, 3, "", arrayOf(EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, false), EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, true))))
        register(23014, 13864, RankData(2, 2, 1, 8, 0, 1, 0, 3, "", arrayOf(EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, false), EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, true))))
        register(23014, 13864, RankData(3, 2, 1, 9, 0, 1, 0, 3, "", arrayOf(EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, false), EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, true))))
        register(23036, 13872, RankData(1, 3, 1, 7, 15, 2, 1, 0, "", arrayOf(EffectData(99, 15, 18, 0, 0, "", "C", 3, 0, false), EffectData(99, 18, 22, 0, 0, "", "C", 3, 0, true))))
        register(23036, 13872, RankData(2, 3, 1, 8, 15, 2, 1, 0, "", arrayOf(EffectData(99, 21, 24, 0, 0, "", "C", 3, 0, false), EffectData(99, 25, 29, 0, 0, "", "C", 3, 0, true))))
        register(23036, 13872, RankData(3, 3, 1, 9, 15, 2, 1, 0, "", arrayOf(EffectData(99, 27, 30, 0, 0, "", "C", 3, 0, false), EffectData(99, 32, 36, 0, 0, "", "C", 3, 0, true))))
        register(23003, 13857, RankData(1, 2, 1, 6, 5, 3, 2, 0, "", arrayOf(EffectData(97, 12, 15, 0, 0, "", "P", 0, 0, false), EffectData(6, 2, 2, 0, 0, "", "P", 0, 0, false), EffectData(97, 14, 18, 0, 0, "", "P", 0, 0, true), EffectData(6, 2, 2, 0, 0, "", "P", 0, 0, true))))
        register(23003, 13857, RankData(2, 2, 1, 7, 5, 3, 2, 0, "", arrayOf(EffectData(97, 17, 20, 0, 0, "", "P", 0, 0, false), EffectData(6, 2, 2, 0, 0, "", "P", 0, 0, false), EffectData(97, 20, 24, 0, 0, "", "P", 0, 0, true), EffectData(6, 2, 2, 0, 0, "", "P", 0, 0, true))))
        register(23003, 13857, RankData(3, 2, 1, 8, 5, 3, 2, 0, "", arrayOf(EffectData(97, 22, 25, 0, 0, "", "P", 0, 0, false), EffectData(6, 3, 3, 0, 0, "", "P", 0, 0, false), EffectData(97, 26, 30, 0, 0, "", "P", 0, 0, true), EffectData(6, 3, 3, 0, 0, "", "P", 0, 0, true))))
        register(23030, 13835, RankData(1, 4, 2, 6, 5, 1, 1, 0, "", arrayOf(EffectData(96, 6, 8, 0, 0, "", "P", 0, 0, false), EffectData(97, 6, 8, 0, 0, "", "P", 0, 0, false), EffectData(98, 6, 8, 0, 0, "", "P", 0, 0, false), EffectData(99, 6, 8, 0, 0, "", "P", 0, 0, false), EffectData(96, 7, 10, 0, 0, "", "P", 0, 0, true), EffectData(97, 7, 10, 0, 0, "", "P", 0, 0, true), EffectData(98, 7, 10, 0, 0, "", "P", 0, 0, true), EffectData(99, 7, 10, 0, 0, "", "P", 0, 0, true))))
        register(23030, 13835, RankData(2, 4, 2, 7, 5, 1, 1, 0, "", arrayOf(EffectData(96, 8, 10, 0, 0, "", "P", 0, 0, false), EffectData(97, 8, 10, 0, 0, "", "P", 0, 0, false), EffectData(98, 8, 10, 0, 0, "", "P", 0, 0, false), EffectData(99, 8, 10, 0, 0, "", "P", 0, 0, false), EffectData(96, 10, 12, 0, 0, "", "P", 0, 0, true), EffectData(97, 10, 12, 0, 0, "", "P", 0, 0, true), EffectData(98, 10, 12, 0, 0, "", "P", 0, 0, true), EffectData(99, 10, 12, 0, 0, "", "P", 0, 0, true))))
        register(23030, 13835, RankData(3, 4, 2, 8, 5, 1, 1, 0, "", arrayOf(EffectData(96, 10, 12, 0, 0, "", "P", 0, 0, false), EffectData(97, 10, 12, 0, 0, "", "P", 0, 0, false), EffectData(98, 10, 12, 0, 0, "", "P", 0, 0, false), EffectData(99, 10, 12, 0, 0, "", "P", 0, 0, false), EffectData(96, 12, 14, 0, 0, "", "P", 0, 0, true), EffectData(97, 12, 14, 0, 0, "", "P", 0, 0, true), EffectData(98, 12, 14, 0, 0, "", "P", 0, 0, true), EffectData(99, 12, 14, 0, 0, "", "P", 0, 0, true))))
        register(23012, 13868, RankData(1, 2, 1, 7, 0, 1, 1, 2, "", arrayOf(EffectData(138, 100, 100, 0, 1, "", "P", 0, 0, false), EffectData(138, 100, 100, 0, 1, "", "P", 0, 0, true))))
        register(23012, 13868, RankData(2, 2, 1, 8, 0, 1, 1, 2, "", arrayOf(EffectData(138, 150, 150, 0, 1, "", "P", 0, 0, false), EffectData(138, 150, 150, 0, 1, "", "P", 0, 0, true))))
        register(23012, 13868, RankData(3, 2, 1, 9, 0, 1, 1, 2, "", arrayOf(EffectData(138, 200, 200, 0, 1, "", "P", 0, 0, false), EffectData(138, 200, 200, 0, 1, "", "P", 0, 0, true))))
        register(23005, 13865, RankData(1, 3, 1, 6, 10, 3, 2, 0, "", arrayOf(EffectData(98, 15, 18, 0, 0, "", "P", 0, 0, false), EffectData(5, 2, 2, 0, 0, "", "P", 0, 0, false), EffectData(98, 18, 22, 0, 0, "", "P", 0, 0, true), EffectData(5, 2, 2, 0, 0, "", "P", 0, 0, true))))
        register(23005, 13865, RankData(2, 3, 1, 7, 10, 3, 2, 0, "", arrayOf(EffectData(98, 21, 24, 0, 0, "", "P", 0, 0, false), EffectData(5, 2, 2, 0, 0, "", "P", 0, 0, false), EffectData(98, 25, 29, 0, 0, "", "P", 0, 0, true), EffectData(5, 2, 2, 0, 0, "", "P", 0, 0, true))))
        register(23005, 13865, RankData(3, 3, 1, 8, 10, 3, 2, 0, "", arrayOf(EffectData(98, 27, 30, 0, 0, "", "P", 0, 0, false), EffectData(5, 3, 3, 0, 0, "", "P", 0, 0, false), EffectData(98, 32, 36, 0, 0, "", "P", 0, 0, true), EffectData(5, 3, 3, 0, 0, "", "P", 0, 0, true))))
        register(23009, 13829, RankData(1, 2, 1, 7, 0, 1, 0, 3, "", arrayOf(EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, false), EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, true))))
        register(23009, 13829, RankData(2, 2, 1, 8, 0, 1, 0, 3, "", arrayOf(EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, false), EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, true))))
        register(23009, 13829, RankData(3, 2, 1, 9, 0, 1, 0, 3, "", arrayOf(EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, false), EffectData(181, 440, 440, 0, 0, "", "P", 0, 0, true))))
    }

    private fun register(alias: Int, source: Int, rank: RankData) {
        SOURCES[alias] = source
        RANKS.computeIfAbsent(alias) { HashMap() }[rank.grade] = rank
    }

    @JvmStatic
    fun isSteamerAlias(spellId: Int): Boolean {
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
