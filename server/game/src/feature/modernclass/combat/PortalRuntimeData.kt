/*
Versión: 1.0.121-r133
Author: Demonis contributor
Script/File: PortalRuntimeData.java
Descripción: Contiene los 132 hechizos y 366 grados extraits physiquement de seis páginas Dofus Portal usadas por la corrective r133.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package feature.modernclass.combat

import java.util.ArrayList
import java.util.Arrays
import java.util.Collections
import java.util.LinkedHashMap
import java.util.LinkedHashSet

object PortalRuntimeData {
    const val EXPECTED_CLASSES = 6
    const val EXPECTED_SPELLS = 132
    const val EXPECTED_GRADES = 366

    private val RANKS = LinkedHashMap<Int, MutableMap<Int, RankData>>()
    private val CLASS_BY_ALIAS = LinkedHashMap<Int, Int>()
    private val NAME_BY_ALIAS = LinkedHashMap<Int, String>()
    init {
        registerZobal()
        registerSteamer()
        registerEliotrope()
        registerHuppermage()
        registerOuginak()
        registerForgelance()
        validate()
    }

    private fun registerZobal() {
        add(RankData(22001, 22, "Brincadeira", 1, 1, 2, 1, 6, 5, 4, Arrays.asList("7 à 9 dommages Feu", "-2 Portée"), Arrays.asList("10 à 12 dommages Feu", "-2 Portée")));
        add(RankData(22001, 22, "Brincadeira", 2, 66, 2, 1, 7, 5, 4, Arrays.asList("10 à 12 dommages Feu", "-3 Portée"), Arrays.asList("13 à 15 dommages Feu", "-3 Portée")));
        add(RankData(22001, 22, "Brincadeira", 3, 132, 2, 1, 8, 5, 4, Arrays.asList("13 à 15 dommages Feu", "-4 Portée"), Arrays.asList("16 à 18 dommages Feu", "-4 Portée")));
        add(RankData(22003, 22, "Catalepsie", 1, 1, 3, 0, 0, 15, 2, Arrays.asList("13 à 15 vol Terre", "-10 Fuite"), Arrays.asList("16 à 18 vol Terre", "-10 Fuite")));
        add(RankData(22003, 22, "Catalepsie", 2, 67, 3, 0, 0, 15, 2, Arrays.asList("18 à 20 vol Terre", "-20 Fuite"), Arrays.asList("22 à 24 vol Terre", "-20 Fuite")));
        add(RankData(22003, 22, "Catalepsie", 3, 133, 3, 0, 0, 15, 2, Arrays.asList("23 à 25 vol Terre", "-40 Fuite"), Arrays.asList("28 à 30 vol Terre", "-40 Fuite")));
        add(RankData(22005, 22, "Parafuso", 1, 1, 3, 0, 5, 15, 2, Arrays.asList("13 à 15 vol Eau", "Attire de 1 case"), Arrays.asList("16 à 18 vol Eau", "Attire de 1 case")));
        add(RankData(22005, 22, "Parafuso", 2, 68, 3, 0, 5, 15, 2, Arrays.asList("17 à 19 vol Eau", "Attire de 1 case"), Arrays.asList("20 à 23 vol Eau", "Attire de 1 case")));
        add(RankData(22005, 22, "Parafuso", 3, 134, 3, 0, 5, 15, 2, Arrays.asList("21 à 24 vol Eau", "Attire de 1 case"), Arrays.asList("25 à 29 vol Eau", "Attire de 1 case")));
        add(RankData(22007, 22, "Cavalcade", 1, 1, 4, 1, 5, 25, 3, Arrays.asList("Avance de 4 case", "23 à 25 dommages Air"), Arrays.asList("Avance de 4 case", "27 à 30 dommages Air")));
        add(RankData(22007, 22, "Cavalcade", 2, 69, 4, 1, 5, 25, 3, Arrays.asList("Avance de 4 case", "30 à 33 dommages Air"), Arrays.asList("Avance de 4 case", "36 à 39 dommages Air")));
        add(RankData(22007, 22, "Cavalcade", 3, 136, 4, 1, 5, 25, 3, Arrays.asList("Avance de 4 case", "38 à 42 dommages Air"), Arrays.asList("Avance de 4 case", "46 à 50 dommages Air")));
        add(RankData(22009, 22, "Masque de l'Intrépide", 1, 5, 1, 0, 0, 0, 0, Arrays.asList("État 98", "1 PA", "1 PA", "Attire de 1 case"), Collections.emptyList()));
        add(RankData(22009, 22, "Masque de l'Intrépide", 2, 72, 1, 0, 0, 0, 0, Arrays.asList("État 98", "1 PA", "1 PA", "Attire de 2 case"), Collections.emptyList()));
        add(RankData(22009, 22, "Masque de l'Intrépide", 3, 139, 1, 0, 0, 0, 0, Arrays.asList("État 98", "1 PA", "1 PA", "Attire de 2 case"), Collections.emptyList()));
        add(RankData(22011, 22, "Plastron", 1, 10, 4, 0, 0, 25, 0, Arrays.asList("Bouclier : 500% du niveau", "Bouclier : 250% du niveau"), Arrays.asList("Bouclier : 620% du niveau", "Bouclier : 310% du niveau")));
        add(RankData(22011, 22, "Plastron", 2, 77, 4, 0, 0, 25, 0, Arrays.asList("Bouclier : 550% du niveau", "Bouclier : 275% du niveau"), Arrays.asList("Bouclier : 670% du niveau", "Bouclier : 335% du niveau")));
        add(RankData(22011, 22, "Plastron", 3, 144, 4, 0, 0, 25, 0, Arrays.asList("Bouclier : 600% du niveau", "Bouclier : 300% du niveau"), Arrays.asList("Bouclier : 720% du niveau", "Bouclier : 360% du niveau")));
        add(RankData(22013, 22, "Appui", 1, 15, 3, 1, 1, 10, 0, Arrays.asList("Recule de 2 case", "6 à 7 dommages Feu", "6 à 7 dommages Terre", "6 à 7 dommages Eau", "6 à 7 dommages Air", "Repousse de 3 case"), Arrays.asList("Recule de 2 case", "8 à 9 dommages Feu", "8 à 9 dommages Terre", "8 à 9 dommages Eau", "8 à 9 dommages Air", "Repousse de 3 case")));
        add(RankData(22013, 22, "Appui", 2, 82, 3, 1, 1, 10, 0, Arrays.asList("Recule de 2 case", "7 à 8 dommages Feu", "7 à 8 dommages Terre", "7 à 8 dommages Eau", "7 à 8 dommages Air", "Repousse de 3 case"), Arrays.asList("Recule de 2 case", "9 à 10 dommages Feu", "9 à 10 dommages Terre", "9 à 10 dommages Eau", "9 à 10 dommages Air", "Repousse de 3 case")));
        add(RankData(22013, 22, "Appui", 3, 149, 3, 1, 1, 10, 0, Arrays.asList("Recule de 3 case", "8 à 9 dommages Feu", "8 à 9 dommages Terre", "8 à 9 dommages Eau", "8 à 9 dommages Air", "Repousse de 3 case"), Arrays.asList("Recule de 3 case", "10 à 11 dommages Feu", "10 à 11 dommages Terre", "10 à 11 dommages Eau", "10 à 11 dommages Air", "Repousse de 3 case")));
        add(RankData(22015, 22, "Masque du Pleutre", 1, 20, 1, 0, 0, 0, 0, Arrays.asList("État 100", "1 PM", "20 Fuite", "1 PM", "20 Fuite"), Collections.emptyList()));
        add(RankData(22015, 22, "Masque du Pleutre", 2, 87, 1, 0, 0, 0, 0, Arrays.asList("État 100", "1 PM", "30 Fuite", "1 PM", "30 Fuite"), Collections.emptyList()));
        add(RankData(22015, 22, "Masque du Pleutre", 3, 154, 1, 0, 0, 0, 0, Arrays.asList("État 100", "1 PM", "40 Fuite", "1 PM", "40 Fuite"), Collections.emptyList()));
        add(RankData(22017, 22, "Ponteira", 1, 25, 3, 1, 5, 10, 3, Arrays.asList("14 à 16 dommages Eau", "-20 Dommage"), Arrays.asList("17 à 20 dommages Eau", "-20 Dommage")));
        add(RankData(22017, 22, "Ponteira", 2, 92, 3, 1, 6, 10, 3, Arrays.asList("19 à 21 dommages Eau", "-35 Dommage"), Arrays.asList("22 à 25 dommages Eau", "-35 Dommage")));
        add(RankData(22017, 22, "Ponteira", 3, 159, 3, 1, 7, 10, 3, Arrays.asList("23 à 26 dommages Eau", "-50 Dommage"), Arrays.asList("28 à 31 dommages Eau", "-50 Dommage")));
        add(RankData(22019, 22, "Masque du Psychopathe", 1, 30, 1, 0, 0, 0, 0, Arrays.asList("État 99", "7% Dommages mêlée", "10 Tacle", "7% Dommages mêlée", "10 Tacle"), Collections.emptyList()));
        add(RankData(22019, 22, "Masque du Psychopathe", 2, 97, 1, 0, 0, 0, 0, Arrays.asList("État 99", "7% Dommages mêlée", "15 Tacle", "7% Dommages mêlée", "15 Tacle"), Collections.emptyList()));
        add(RankData(22019, 22, "Masque du Psychopathe", 3, 164, 1, 0, 0, 0, 0, Arrays.asList("État 99", "10% Dommages mêlée", "20 Tacle", "10% Dommages mêlée", "20 Tacle"), Collections.emptyList()));
        add(RankData(22021, 22, "Furia", 1, 35, 3, 0, 3, 25, 3, Arrays.asList("21 à 23 dommages Terre", "20 Dommage"), Arrays.asList("25 à 28 dommages Terre", "20 Dommage")));
        add(RankData(22021, 22, "Furia", 2, 102, 3, 0, 3, 25, 3, Arrays.asList("28 à 31 dommages Terre", "30 Dommage"), Arrays.asList("34 à 38 dommages Terre", "30 Dommage")));
        add(RankData(22021, 22, "Furia", 3, 169, 3, 0, 3, 25, 3, Arrays.asList("35 à 39 dommages Terre", "40 Dommage"), Arrays.asList("42 à 47 dommages Terre", "40 Dommage")));
        add(RankData(22023, 22, "Tortoruga", 1, 40, 3, 4, 6, 15, 2, Arrays.asList("Bouclier : 300% du niveau", "Bouclier : 150% du niveau"), Arrays.asList("Bouclier : 360% du niveau", "Bouclier : 180% du niveau")));
        add(RankData(22023, 22, "Tortoruga", 2, 107, 3, 4, 8, 15, 3, Arrays.asList("Bouclier : 300% du niveau", "Bouclier : 150% du niveau"), Arrays.asList("Bouclier : 360% du niveau", "Bouclier : 180% du niveau")));
        add(RankData(22023, 22, "Tortoruga", 3, 174, 3, 4, 10, 15, 4, Arrays.asList("Bouclier : 300% du niveau", "Bouclier : 150% du niveau"), Arrays.asList("Bouclier : 360% du niveau", "Bouclier : 180% du niveau")));
        add(RankData(22025, 22, "Cabriole", 1, 45, 3, 0, 1, 15, 2, Arrays.asList("Téléporte sur la case ciblée", "20 à 23 dommages Air"), Arrays.asList("Téléporte sur la case ciblée", "24 à 27 dommages Air")));
        add(RankData(22025, 22, "Cabriole", 2, 112, 3, 0, 1, 15, 2, Arrays.asList("Téléporte sur la case ciblée", "26 à 29 dommages Air"), Arrays.asList("Téléporte sur la case ciblée", "31 à 35 dommages Air")));
        add(RankData(22025, 22, "Cabriole", 3, 179, 3, 0, 1, 15, 2, Arrays.asList("Téléporte sur la case ciblée", "31 à 35 dommages Air"), Arrays.asList("Téléporte sur la case ciblée", "37 à 42 dommages Air")));
        add(RankData(22027, 22, "Débandade", 1, 50, 2, 1, 1, 0, 0, Arrays.asList("Téléporte sur la case ciblée", "1 PM"), Collections.emptyList()));
        add(RankData(22027, 22, "Débandade", 2, 117, 2, 1, 1, 0, 0, Arrays.asList("Téléporte sur la case ciblée", "1 PM"), Collections.emptyList()));
        add(RankData(22027, 22, "Débandade", 3, 184, 2, 1, 1, 0, 2, Arrays.asList("Téléporte sur la case ciblée", "1 PM"), Collections.emptyList()));
        add(RankData(22029, 22, "Inferno", 1, 55, 4, 0, 4, 25, 3, Arrays.asList("27 à 29 dommages Feu", "100 Puissance"), Arrays.asList("32 à 35 dommages Feu", "100 Puissance")));
        add(RankData(22029, 22, "Inferno", 2, 122, 4, 0, 4, 25, 3, Arrays.asList("36 à 39 dommages Feu", "150 Puissance"), Arrays.asList("43 à 47 dommages Feu", "150 Puissance")));
        add(RankData(22029, 22, "Inferno", 3, 189, 4, 0, 4, 25, 3, Arrays.asList("41 à 45 dommages Feu", "200 Puissance"), Arrays.asList("49 à 54 dommages Feu", "200 Puissance")));
        add(RankData(22031, 22, "Reuche", 1, 60, 2, 2, 6, 0, 0, Arrays.asList("Avance de 5 case"), Collections.emptyList()));
        add(RankData(22031, 22, "Reuche", 2, 127, 2, 2, 7, 0, 0, Arrays.asList("Avance de 6 case"), Collections.emptyList()));
        add(RankData(22031, 22, "Reuche", 3, 194, 2, 2, 8, 0, 0, Arrays.asList("Avance de 7 case"), Collections.emptyList()));
        add(RankData(22033, 22, "Apathie", 1, 65, 4, 2, 6, 20, 3, Arrays.asList("23 à 26 dommages Terre", "-3 PM"), Arrays.asList("28 à 31 dommages Terre", "-3 PM")));
        add(RankData(22033, 22, "Apathie", 2, 131, 4, 2, 7, 20, 3, Arrays.asList("28 à 31 dommages Terre", "-3 PM"), Arrays.asList("33 à 37 dommages Terre", "-3 PM")));
        add(RankData(22033, 22, "Apathie", 3, 198, 4, 2, 8, 20, 3, Arrays.asList("31 à 35 dommages Terre", "-3 PM"), Arrays.asList("37 à 42 dommages Terre", "-3 PM")));
        add(RankData(22035, 22, "Boliche", 1, 70, 3, 1, 4, 25, 3, Arrays.asList("Avance de 3 case", "23 à 25 dommages Eau", "Repousse de 3 case"), Arrays.asList("Avance de 3 case", "27 à 30 dommages Eau", "Repousse de 3 case")));
        add(RankData(22035, 22, "Boliche", 2, 137, 3, 1, 5, 25, 3, Arrays.asList("Avance de 4 case", "29 à 32 dommages Eau", "Repousse de 3 case"), Arrays.asList("Avance de 4 case", "35 à 38 dommages Eau", "Repousse de 3 case")));
        add(RankData(22037, 22, "Fougue", 1, 75, 2, 0, 5, 0, 0, Arrays.asList("État 96", "État 76"), Collections.emptyList()));
        add(RankData(22037, 22, "Fougue", 2, 142, 2, 0, 6, 0, 0, Arrays.asList("État 96", "État 76"), Collections.emptyList()));
        add(RankData(22039, 22, "Transe", 1, 80, 3, 0, 1, 25, 0, Arrays.asList("-75% PV", "Bouclier : 450% du niveau", "Bouclier : 225% du niveau"), Arrays.asList("-75% PV", "Bouclier : 600% du niveau", "Bouclier : 300% du niveau")));
        add(RankData(22039, 22, "Transe", 2, 147, 3, 0, 1, 25, 0, Arrays.asList("-70% PV", "Bouclier : 450% du niveau", "Bouclier : 225% du niveau"), Arrays.asList("-70% PV", "Bouclier : 600% du niveau", "Bouclier : 300% du niveau")));
        add(RankData(22041, 22, "Grimace", 1, 85, 3, 1, 1, 0, 0, Arrays.asList("Invoque : Masque Grimaçant", "Bouclier : 120% du niveau", "Attire de 2 case", "2 PM", "Repousse de 2 case", "Grimace : relance fixée à 2 tour(s)", "Téléporte sur la case ciblée"), Collections.emptyList()));
        add(RankData(22041, 22, "Grimace", 2, 152, 3, 1, 1, 0, 0, Arrays.asList("Invoque : Masque Grimaçant", "Bouclier : 120% du niveau", "Attire de 2 case", "2 PM", "Repousse de 2 case", "Grimace : relance fixée à 2 tour(s)", "Téléporte sur la case ciblée"), Collections.emptyList()));
        add(RankData(22043, 22, "Carnavalo", 1, 90, 3, 1, 3, 15, 0, Arrays.asList("Bouclier : 100% du niveau", "Bouclier : 300% du niveau", "19 à 23 dommages du meilleur élément", "29 à 33 dommages du meilleur élément", "Repousse de 1 case", "Repousse de 4 case"), Arrays.asList("Bouclier : 100% du niveau", "Bouclier : 300% du niveau", "24 à 28 dommages du meilleur élément", "34 à 38 dommages du meilleur élément", "Repousse de 1 case", "Repousse de 4 case")));
        add(RankData(22043, 22, "Carnavalo", 2, 157, 3, 1, 3, 15, 0, Arrays.asList("Bouclier : 100% du niveau", "Bouclier : 300% du niveau", "24 à 28 dommages du meilleur élément", "39 à 43 dommages du meilleur élément", "Repousse de 1 case", "Repousse de 4 case"), Arrays.asList("Bouclier : 100% du niveau", "Bouclier : 300% du niveau", "29 à 34 dommages du meilleur élément", "45 à 50 dommages du meilleur élément", "Repousse de 1 case", "Repousse de 4 case")));
    }

    private fun registerSteamer() {
        add(RankData(23026, 23, "Longue-vue", 1, 1, 3, 0, 4, 10, 3, Arrays.asList("15 à 17 dommages Eau", "Marée Basse :", "3 Portée", "Marée Haute :", "-2 PM"), Arrays.asList("18 à 21 dommages Eau", "Marée Basse :", "3 Portée", "Marée Haute :", "-2 PM")));
        add(RankData(23026, 23, "Longue-vue", 2, 66, 3, 0, 5, 10, 3, Arrays.asList("20 à 23 dommages Eau", "Marée Basse :", "3 Portée", "Marée Haute :", "-2 PM"), Arrays.asList("24 à 27 dommages Eau", "Marée Basse :", "3 Portée", "Marée Haute :", "-2 PM")));
        add(RankData(23026, 23, "Longue-vue", 3, 132, 3, 0, 6, 10, 3, Arrays.asList("25 à 29 dommages Eau", "Marée Basse :", "3 Portée", "Marée Haute :", "-2 PM"), Arrays.asList("30 à 35 dommages Eau", "Marée Basse :", "3 Portée", "Marée Haute :", "-2 PM")));
        add(RankData(23002, 23, "Amarrage", 1, 1, 2, 1, 5, 5, 3, Arrays.asList("Rembourse 1 PA", "11 à 13 dommages Terre", "Attire de 2 case"), Arrays.asList("Rembourse 1 PA", "14 à 16 dommages Terre", "Attire de 2 case")));
        add(RankData(23002, 23, "Amarrage", 2, 67, 2, 1, 6, 5, 3, Arrays.asList("Rembourse 1 PA", "14 à 16 dommages Terre", "Attire de 2 case"), Arrays.asList("Rembourse 1 PA", "17 à 20 dommages Terre", "Attire de 2 case")));
        add(RankData(23002, 23, "Amarrage", 3, 133, 2, 1, 7, 5, 3, Arrays.asList("Rembourse 1 PA", "16 à 18 dommages Terre", "Attire de 2 case"), Arrays.asList("Rembourse 1 PA", "19 à 22 dommages Terre", "Attire de 2 case")));
        add(RankData(23042, 23, "Torpille", 1, 1, 3, 1, 4, 10, 3, Arrays.asList("15 à 17 dommages Air", "Repousse de 2 case"), Arrays.asList("18 à 21 dommages Air", "Repousse de 2 case")));
        add(RankData(23042, 23, "Torpille", 2, 68, 3, 1, 5, 10, 3, Arrays.asList("20 à 23 dommages Air", "Repousse de 2 case"), Arrays.asList("24 à 28 dommages Air", "Repousse de 2 case")));
        add(RankData(23042, 23, "Torpille", 3, 134, 3, 1, 6, 10, 3, Arrays.asList("25 à 29 dommages Air", "Repousse de 3 case"), Arrays.asList("30 à 35 dommages Air", "Repousse de 3 case")));
        add(RankData(23033, 23, "Sabotage", 1, 1, 3, 0, 4, 10, 2, Arrays.asList("Sabotage : +3 dégâts de base", "13 à 15 dommages Feu", "-10 Dommage", "-1 Évolution"), Arrays.asList("Sabotage : +3 dégâts de base", "16 à 18 dommages Feu", "-10 Dommage", "-1 Évolution")));
        add(RankData(23033, 23, "Sabotage", 2, 69, 3, 0, 5, 10, 2, Arrays.asList("Sabotage : +6 dégâts de base", "18 à 21 dommages Feu", "-20 Dommage", "-1 Évolution"), Arrays.asList("Sabotage : +6 dégâts de base", "22 à 25 dommages Feu", "-20 Dommage", "-1 Évolution")));
        add(RankData(23033, 23, "Sabotage", 3, 136, 3, 0, 6, 10, 2, Arrays.asList("Sabotage : +9 dégâts de base", "22 à 25 dommages Feu", "-30 Dommage", "-1 Évolution"), Arrays.asList("Sabotage : +9 dégâts de base", "26 à 30 dommages Feu", "-30 Dommage", "-1 Évolution")));
        add(RankData(23025, 23, "Harponneuse", 1, 5, 2, 1, 7, 0, 1, Arrays.asList("Invoque : Harponneuse", "Évolutions Harponneuse"), Collections.emptyList()));
        add(RankData(23025, 23, "Harponneuse", 2, 72, 2, 1, 7, 0, 1, Arrays.asList("Invoque : Harponneuse", "Évolutions Harponneuse"), Collections.emptyList()));
        add(RankData(23025, 23, "Harponneuse", 3, 139, 2, 1, 7, 0, 1, Arrays.asList("Invoque : Harponneuse", "Évolutions Harponneuse"), Collections.emptyList()));
        add(RankData(23018, 23, "Évolution", 1, 10, 1, 1, 5, 0, 1, Arrays.asList("+1 Évolution", "Soin : 50% des PV max", "Soin : 25% des PV max", "40 Puissance"), Collections.emptyList()));
        add(RankData(23018, 23, "Évolution", 2, 77, 1, 1, 6, 0, 1, Arrays.asList("+1 Évolution", "Soin : 50% des PV max", "Soin : 25% des PV max", "70 Puissance"), Collections.emptyList()));
        add(RankData(23018, 23, "Évolution", 3, 144, 1, 1, 7, 0, 1, Arrays.asList("+1 Évolution", "Soin : 50% des PV max", "Soin : 25% des PV max", "100 Puissance"), Collections.emptyList()));
        add(RankData(23022, 23, "Gardienne", 1, 15, 2, 1, 7, 0, 1, Arrays.asList("Invoque : Combinaison Élémentaire", "Évolutions Gardienne"), Collections.emptyList()));
        add(RankData(23022, 23, "Gardienne", 2, 82, 2, 1, 7, 0, 1, Arrays.asList("Invoque : Combinaison Élémentaire", "Évolutions Gardienne"), Collections.emptyList()));
        add(RankData(23022, 23, "Gardienne", 3, 149, 2, 1, 7, 0, 1, Arrays.asList("Invoque : Combinaison Élémentaire", "Évolutions Gardienne"), Collections.emptyList()));
        add(RankData(23004, 23, "Aspiration", 1, 20, 2, 2, 6, 0, 1, Arrays.asList("Avance de 3 case", "Avance de 6 case"), Collections.emptyList()));
        add(RankData(23004, 23, "Aspiration", 2, 87, 2, 2, 7, 0, 1, Arrays.asList("Avance de 3 case", "Avance de 6 case"), Collections.emptyList()));
        add(RankData(23004, 23, "Aspiration", 3, 154, 2, 2, 8, 0, 2, Arrays.asList("Avance de 3 case", "Avance de 6 case"), Collections.emptyList()));
        add(RankData(23027, 23, "Marée", 1, 25, 3, 0, 3, 15, 1, Arrays.asList("21 à 24 dommages Eau"), Arrays.asList("26 à 29 dommages Eau")));
        add(RankData(23027, 23, "Marée", 2, 92, 3, 0, 3, 15, 1, Arrays.asList("27 à 31 dommages Eau"), Arrays.asList("33 à 37 dommages Eau")));
        add(RankData(23027, 23, "Marée", 3, 159, 3, 0, 3, 15, 1, Arrays.asList("34 à 38 dommages Eau"), Arrays.asList("41 à 46 dommages Eau")));
        add(RankData(23043, 23, "Turbine", 1, 30, 3, 0, 5, 10, 2, Arrays.asList("17 à 20 dommages Feu", "Attire de 3 case", "+1 Évolution"), Arrays.asList("21 à 24 dommages Feu", "Attire de 3 case", "+1 Évolution")));
        add(RankData(23043, 23, "Turbine", 2, 97, 3, 0, 6, 10, 2, Arrays.asList("22 à 25 dommages Feu", "Attire de 3 case", "+1 Évolution"), Arrays.asList("26 à 30 dommages Feu", "Attire de 3 case", "+1 Évolution")));
        add(RankData(23043, 23, "Turbine", 3, 164, 3, 0, 7, 10, 2, Arrays.asList("27 à 31 dommages Feu", "Attire de 3 case", "+1 Évolution"), Arrays.asList("32 à 37 dommages Feu", "Attire de 3 case", "+1 Évolution")));
        add(RankData(23041, 23, "Tactirelle", 1, 35, 2, 1, 7, 0, 1, Arrays.asList("Invoque : Rune Eau", "Évolutions Tactirelle"), Collections.emptyList()));
        add(RankData(23041, 23, "Tactirelle", 2, 102, 2, 1, 7, 0, 1, Arrays.asList("Invoque : Rune Eau", "Évolutions Tactirelle"), Collections.emptyList()));
        add(RankData(23041, 23, "Tactirelle", 3, 169, 2, 1, 7, 0, 1, Arrays.asList("Invoque : Rune Eau", "Évolutions Tactirelle"), Collections.emptyList()));
        add(RankData(23035, 23, "Scaphandre", 1, 40, 3, 0, 0, 20, 0, Arrays.asList("Bouclier : 100% du niveau", "Bouclier : 75% du niveau", "État 96"), Arrays.asList("Bouclier : 150% du niveau", "Bouclier : 100% du niveau", "État 96")));
        add(RankData(23035, 23, "Scaphandre", 2, 107, 3, 0, 0, 20, 0, Arrays.asList("Bouclier : 150% du niveau", "Bouclier : 100% du niveau", "État 96"), Arrays.asList("Bouclier : 200% du niveau", "Bouclier : 125% du niveau", "État 96")));
        add(RankData(23035, 23, "Scaphandre", 3, 174, 3, 0, 0, 20, 0, Arrays.asList("Bouclier : 200% du niveau", "Bouclier : 125% du niveau", "État 96"), Arrays.asList("Bouclier : 250% du niveau", "Bouclier : 150% du niveau", "État 96")));
        add(RankData(23020, 23, "Foène", 1, 45, 3, 1, 4, 10, 2, Arrays.asList("18 à 20 dommages Air", "Repousse de 2 case"), Arrays.asList("21 à 24 dommages Air", "Repousse de 2 case")));
        add(RankData(23020, 23, "Foène", 2, 112, 3, 1, 5, 10, 2, Arrays.asList("23 à 26 dommages Air", "Repousse de 2 case"), Arrays.asList("28 à 32 dommages Air", "Repousse de 2 case")));
        add(RankData(23020, 23, "Foène", 3, 174, 3, 1, 6, 10, 2, Arrays.asList("28 à 32 dommages Air", "Repousse de 2 case"), Arrays.asList("34 à 38 dommages Air", "Repousse de 2 case")));
        add(RankData(23032, 23, "Ressac", 1, 50, 3, 1, 5, 10, 3, Arrays.asList("Rembourse 2 PA", "15 à 17 dommages Terre", "Repousse de 2 case"), Arrays.asList("Rembourse 2 PA", "18 à 20 dommages Terre", "Repousse de 2 case")));
        add(RankData(23032, 23, "Ressac", 2, 117, 3, 1, 6, 10, 3, Arrays.asList("Rembourse 2 PA", "20 à 23 dommages Terre", "Repousse de 2 case"), Arrays.asList("Rembourse 2 PA", "24 à 27 dommages Terre", "Repousse de 2 case")));
        add(RankData(23032, 23, "Ressac", 3, 184, 3, 1, 7, 10, 3, Arrays.asList("Rembourse 2 PA", "23 à 27 dommages Terre", "Repousse de 2 case"), Arrays.asList("Rembourse 2 PA", "28 à 32 dommages Terre", "Repousse de 2 case")));
        add(RankData(23037, 23, "Sonar", 1, 55, 3, 1, 4, 10, 2, Arrays.asList("Spécial : Armada", "5 à 7 dommages du meilleur élément", "Repousse de 2 case"), Arrays.asList("Spécial : Armada", "8 à 10 dommages du meilleur élément", "Repousse de 2 case")));
        add(RankData(23037, 23, "Sonar", 2, 122, 3, 1, 4, 10, 2, Arrays.asList("Spécial : Armada", "Spécial : Excavation", "8 à 10 dommages du meilleur élément", "Repousse de 2 case"), Arrays.asList("Spécial : Armada", "Spécial : Excavation", "11 à 13 dommages du meilleur élément", "Repousse de 2 case")));
        add(RankData(23037, 23, "Sonar", 3, 189, 3, 1, 4, 10, 2, Arrays.asList("Spécial : Armada", "Spécial : Excavation", "11 à 13 dommages du meilleur élément", "Repousse de 2 case"), Arrays.asList("Spécial : Armada", "Spécial : Excavation", "14 à 16 dommages du meilleur élément", "Repousse de 2 case")));
        add(RankData(23014, 23, "Courant", 1, 60, 3, 1, 4, 10, 3, Arrays.asList("22 à 25 dommages Eau", "Marée Basse :", "Attire de 6 case", "Marée Haute :", "Repousse de 4 case"), Arrays.asList("26 à 30 dommages Eau", "Marée Basse :", "Attire de 6 case", "Marée Haute :", "Repousse de 4 case")));
        add(RankData(23014, 23, "Courant", 2, 127, 3, 1, 4, 10, 3, Arrays.asList("27 à 30 dommages Eau", "Marée Basse :", "Attire de 6 case", "Marée Haute :", "Repousse de 4 case"), Arrays.asList("32 à 36 dommages Eau", "Marée Basse :", "Attire de 6 case", "Marée Haute :", "Repousse de 4 case")));
        add(RankData(23014, 23, "Courant", 3, 194, 3, 1, 4, 10, 3, Arrays.asList("30 à 34 dommages Eau", "Marée Basse :", "Attire de 6 case", "Marée Haute :", "Repousse de 4 case"), Arrays.asList("36 à 41 dommages Eau", "Marée Basse :", "Attire de 6 case", "Marée Haute :", "Repousse de 4 case")));
        add(RankData(23036, 23, "Secourisme", 1, 65, 3, 1, 4, 10, 2, Arrays.asList("Spécial : Intervention", "Spécial : Décompression", "18 à 21 soins du meilleur élément"), Arrays.asList("Spécial : Intervention", "Spécial : Décompression", "22 à 25 soins du meilleur élément")));
        add(RankData(23036, 23, "Secourisme", 2, 131, 3, 1, 5, 10, 2, Arrays.asList("Spécial : Intervention", "Spécial : Décompression", "22 à 26 soins du meilleur élément"), Arrays.asList("Spécial : Intervention", "Spécial : Décompression", "27 à 31 soins du meilleur élément")));
        add(RankData(23036, 23, "Secourisme", 3, 198, 3, 1, 6, 10, 2, Arrays.asList("Spécial : Intervention", "Spécial : Décompression", "25 à 29 soins du meilleur élément"), Arrays.asList("Spécial : Intervention", "Spécial : Décompression", "30 à 35 soins du meilleur élément")));
        add(RankData(23003, 23, "Ancrage", 1, 70, 4, 0, 7, 15, 2, Arrays.asList("Rembourse 1 PA", "27 à 30 dommages Terre", "-3 PM"), Arrays.asList("Rembourse 1 PA", "33 à 36 dommages Terre", "-3 PM")));
        add(RankData(23003, 23, "Ancrage", 2, 137, 4, 0, 7, 15, 2, Arrays.asList("Rembourse 1 PA", "35 à 38 dommages Terre", "-3 PM"), Arrays.asList("Rembourse 1 PA", "42 à 46 dommages Terre", "-3 PM")));
        add(RankData(23030, 23, "Plongée", 1, 75, 3, 0, 5, 0, 2, Arrays.asList("Spécial : Écoutille", "Spécial : Mortier", "-3 PM"), Collections.emptyList()));
        add(RankData(23030, 23, "Plongée", 2, 142, 3, 0, 6, 0, 2, Arrays.asList("Spécial : Écoutille", "Spécial : Mortier", "-3 PM"), Collections.emptyList()));
        add(RankData(23012, 23, "Compas", 1, 80, 2, 0, 7, 0, 1, Collections.emptyList(), Collections.emptyList()));
        add(RankData(23012, 23, "Compas", 2, 147, 2, 0, 8, 0, 1, Collections.emptyList(), Collections.emptyList()));
        add(RankData(23005, 23, "Assistance", 1, 85, 2, 1, 7, 0, 0, Arrays.asList("Téléporte sur la case ciblée", "Soin : 25% des PV max"), Collections.emptyList()));
        add(RankData(23005, 23, "Assistance", 2, 152, 2, 1, 8, 0, 0, Arrays.asList("Téléporte sur la case ciblée", "Soin : 25% des PV max"), Collections.emptyList()));
        add(RankData(23009, 23, "Brise l'Âme", 1, 90, 3, 1, 6, 0, 0, Arrays.asList("État 5294", "Soin : 25% des PV max"), Collections.emptyList()));
        add(RankData(23009, 23, "Brise l'Âme", 2, 157, 3, 1, 7, 0, 0, Arrays.asList("État 5294", "Soin : 25% des PV max"), Collections.emptyList()));
    }

    private fun registerEliotrope() {
        add(RankData(24002, 24, "Affront", 1, 1, 3, 1, 5, 10, 2, Arrays.asList("15 à 17 dommages Air", "Repousse de 2 case"), Arrays.asList("18 à 20 dommages Air", "Repousse de 2 case")));
        add(RankData(24002, 24, "Affront", 2, 66, 3, 1, 5, 10, 2, Arrays.asList("20 à 22 dommages Air", "Repousse de 2 case"), Arrays.asList("24 à 26 dommages Air", "Repousse de 2 case")));
        add(RankData(24002, 24, "Affront", 3, 132, 3, 1, 5, 10, 2, Arrays.asList("26 à 28 dommages Air", "Repousse de 2 case"), Arrays.asList("31 à 34 dommages Air", "Repousse de 2 case")));
        add(RankData(24004, 24, "Audace", 1, 1, 3, 1, 5, 10, 3, Arrays.asList("Avance de 2 case", "15 à 17 dommages Eau"), Arrays.asList("Avance de 2 case", "19 à 21 dommages Eau")));
        add(RankData(24004, 24, "Audace", 2, 67, 3, 1, 5, 10, 3, Arrays.asList("Avance de 2 case", "20 à 23 dommages Eau"), Arrays.asList("Avance de 2 case", "24 à 27 dommages Eau")));
        add(RankData(24004, 24, "Audace", 3, 133, 3, 1, 5, 10, 3, Arrays.asList("Avance de 2 case", "26 à 29 dommages Eau"), Arrays.asList("Avance de 2 case", "31 à 35 dommages Eau")));
        add(RankData(24011, 24, "Commotion", 1, 1, 3, 0, 6, 10, 2, Arrays.asList("14 à 16 dommages Terre", "Attire de 1 case"), Arrays.asList("17 à 19 dommages Terre", "Attire de 1 case")));
        add(RankData(24011, 24, "Commotion", 2, 68, 3, 0, 6, 10, 2, Arrays.asList("18 à 20 dommages Terre", "Attire de 1 case"), Arrays.asList("21 à 24 dommages Terre", "Attire de 1 case")));
        add(RankData(24011, 24, "Commotion", 3, 134, 3, 0, 6, 10, 2, Arrays.asList("23 à 26 dommages Terre", "Attire de 1 case"), Arrays.asList("28 à 31 dommages Terre", "Attire de 1 case")));
        add(RankData(24033, 24, "Rayon de Wakfu", 1, 1, 3, 1, 5, 10, 2, Arrays.asList("15 à 17 soins Feu", "15 à 17 dommages Feu"), Arrays.asList("18 à 20 soins Feu", "18 à 20 dommages Feu")));
        add(RankData(24033, 24, "Rayon de Wakfu", 2, 69, 3, 1, 5, 10, 2, Arrays.asList("21 à 23 soins Feu", "21 à 23 dommages Feu"), Arrays.asList("25 à 27 soins Feu", "25 à 27 dommages Feu")));
        add(RankData(24033, 24, "Rayon de Wakfu", 3, 136, 3, 1, 5, 10, 2, Arrays.asList("26 à 28 soins Feu", "26 à 28 dommages Feu"), Arrays.asList("31 à 34 soins Feu", "31 à 34 dommages Feu")));
        add(RankData(24031, 24, "Portail", 1, 5, 1, 1, 4, 0, 2, Arrays.asList("Pose un portail (+0% dommages, +2% dommages par case d'éloignement entre 2 portails)", "2% Dommages finaux", "2% Soins finaux"), Collections.emptyList()));
        add(RankData(24031, 24, "Portail", 2, 72, 1, 1, 5, 0, 2, Arrays.asList("Pose un portail (+0% dommages, +2% dommages par case d'éloignement entre 2 portails)", "2% Dommages finaux", "2% Soins finaux"), Collections.emptyList()));
        add(RankData(24031, 24, "Portail", 3, 139, 1, 1, 6, 0, 2, Arrays.asList("Pose un portail (+0% dommages, +2% dommages par case d'éloignement entre 2 portails)", "2% Dommages finaux", "2% Soins finaux"), Collections.emptyList()));
        add(RankData(24024, 24, "Neutral", 1, 10, 1, 0, 6, 0, 2, Arrays.asList("Rembourse 1 PA"), Collections.emptyList()));
        add(RankData(24024, 24, "Neutral", 2, 77, 1, 0, 7, 0, 2, Arrays.asList("Rembourse 1 PA"), Collections.emptyList()));
        add(RankData(24024, 24, "Neutral", 3, 144, 1, 0, 8, 0, 2, Arrays.asList("Rembourse 1 PA"), Collections.emptyList()));
        add(RankData(24029, 24, "Persiflage", 1, 15, 3, 1, 4, 15, 3, Arrays.asList("-3 Portée", "Vole 3 Portée", "16 à 18 dommages Terre"), Arrays.asList("-3 Portée", "Vole 3 Portée", "19 à 22 dommages Terre")));
        add(RankData(24029, 24, "Persiflage", 2, 82, 3, 1, 5, 15, 3, Arrays.asList("-3 Portée", "Vole 3 Portée", "20 à 23 dommages Terre"), Arrays.asList("-3 Portée", "Vole 3 Portée", "24 à 28 dommages Terre")));
        add(RankData(24029, 24, "Persiflage", 3, 149, 3, 1, 6, 15, 3, Arrays.asList("-3 Portée", "Vole 3 Portée", "25 à 29 dommages Terre"), Arrays.asList("-3 Portée", "Vole 3 Portée", "30 à 35 dommages Terre")));
        add(RankData(24009, 24, "Cicatrisation", 1, 20, 3, 0, 2, 15, 1, Arrays.asList("Soin : 6% des PV max"), Arrays.asList("Soin : 8% des PV max")));
        add(RankData(24009, 24, "Cicatrisation", 2, 87, 3, 0, 2, 15, 1, Arrays.asList("Soin : 7% des PV max"), Arrays.asList("Soin : 9% des PV max")));
        add(RankData(24009, 24, "Cicatrisation", 3, 154, 3, 0, 2, 15, 1, Arrays.asList("Soin : 8% des PV max"), Arrays.asList("Soin : 10% des PV max")));
        add(RankData(24028, 24, "Outrage", 1, 25, 3, 1, 5, 15, 2, Arrays.asList("15 à 18 dommages Feu", "1 Portée"), Arrays.asList("19 à 22 dommages Feu", "1 Portée")));
        add(RankData(24028, 24, "Outrage", 2, 92, 3, 1, 6, 15, 2, Arrays.asList("19 à 23 dommages Feu", "1 Portée"), Arrays.asList("24 à 28 dommages Feu", "1 Portée")));
        add(RankData(24028, 24, "Outrage", 3, 159, 3, 1, 7, 15, 2, Arrays.asList("24 à 28 dommages Feu", "1 Portée"), Arrays.asList("29 à 34 dommages Feu", "1 Portée")));
        add(RankData(24025, 24, "Odyssée", 1, 30, 1, 1, 2, 0, 2, Arrays.asList("Recule de 1 case", "Attire de 1 case", "Repousse de 1 case", "Avance de 1 case"), Collections.emptyList()));
        add(RankData(24025, 24, "Odyssée", 2, 97, 1, 1, 3, 0, 2, Arrays.asList("Recule de 1 case", "Attire de 1 case", "Repousse de 1 case", "Avance de 1 case"), Collections.emptyList()));
        add(RankData(24025, 24, "Odyssée", 3, 164, 1, 1, 4, 0, 2, Arrays.asList("Recule de 1 case", "Attire de 1 case", "Repousse de 1 case", "Avance de 1 case"), Collections.emptyList()));
        add(RankData(24021, 24, "Insolence", 1, 35, 3, 1, 6, 10, 3, Arrays.asList("Recule de 2 case", "16 à 18 dommages Eau"), Arrays.asList("Recule de 2 case", "19 à 21 dommages Eau")));
        add(RankData(24021, 24, "Insolence", 2, 102, 3, 1, 6, 10, 3, Arrays.asList("Recule de 2 case", "20 à 23 dommages Eau"), Arrays.asList("Recule de 2 case", "24 à 27 dommages Eau")));
        add(RankData(24021, 24, "Insolence", 3, 169, 3, 1, 6, 10, 3, Arrays.asList("Recule de 2 case", "25 à 28 dommages Eau"), Arrays.asList("Recule de 2 case", "30 à 34 dommages Eau")));
        add(RankData(24006, 24, "Cabale", 1, 40, 2, 0, 4, 0, 1, Arrays.asList("50 Puissance", "1 PM", "100 Puissance", "2 PM"), Collections.emptyList()));
        add(RankData(24006, 24, "Cabale", 2, 107, 2, 0, 5, 0, 1, Arrays.asList("75 Puissance", "1 PM", "150 Puissance", "2 PM"), Collections.emptyList()));
        add(RankData(24006, 24, "Cabale", 3, 174, 2, 0, 6, 0, 1, Arrays.asList("100 Puissance", "1 PM", "200 Puissance", "2 PM"), Collections.emptyList()));
        add(RankData(24005, 24, "Brimade", 1, 45, 3, 0, 4, 10, 2, Arrays.asList("14 à 16 dommages Air", "Repousse de 2 case"), Arrays.asList("17 à 19 dommages Air", "Repousse de 2 case")));
        add(RankData(24005, 24, "Brimade", 2, 112, 3, 0, 5, 10, 2, Arrays.asList("18 à 20 dommages Air", "Repousse de 2 case"), Arrays.asList("22 à 24 dommages Air", "Repousse de 2 case")));
        add(RankData(24005, 24, "Brimade", 3, 179, 3, 0, 6, 10, 2, Arrays.asList("23 à 25 dommages Air", "Repousse de 2 case"), Arrays.asList("28 à 30 dommages Air", "Repousse de 2 case")));
        add(RankData(24038, 24, "Sillage", 1, 50, 3, 1, 3, 0, 0, Arrays.asList("Pose un portail (+0% dommages, +2% dommages par case d'éloignement entre 2 portails)", "Téléporte sur la case ciblée"), Collections.emptyList()));
        add(RankData(24038, 24, "Sillage", 2, 117, 3, 1, 3, 0, 0, Arrays.asList("Pose un portail (+0% dommages, +2% dommages par case d'éloignement entre 2 portails)", "Téléporte sur la case ciblée"), Collections.emptyList()));
        add(RankData(24038, 24, "Sillage", 3, 184, 3, 1, 4, 0, 0, Arrays.asList("Pose un portail (+0% dommages, +2% dommages par case d'éloignement entre 2 portails)", "Téléporte sur la case ciblée"), Collections.emptyList()));
        add(RankData(24041, 24, "Thérapie", 1, 55, 3, 1, 5, 10, 3, Arrays.asList("15 à 17 vol Terre", "15 à 17 soins Terre", "Attire de 2 case"), Arrays.asList("18 à 20 vol Terre", "18 à 20 soins Terre", "Attire de 2 case")));
        add(RankData(24041, 24, "Thérapie", 2, 122, 3, 1, 6, 10, 3, Arrays.asList("20 à 22 vol Terre", "20 à 22 soins Terre", "Attire de 2 case"), Arrays.asList("24 à 26 vol Terre", "24 à 26 soins Terre", "Attire de 2 case")));
        add(RankData(24041, 24, "Thérapie", 3, 189, 3, 1, 7, 10, 3, Arrays.asList("23 à 25 vol Terre", "23 à 25 soins Terre", "Attire de 2 case"), Arrays.asList("28 à 30 vol Terre", "28 à 30 soins Terre", "Attire de 2 case")));
        add(RankData(24014, 24, "Distribution", 1, 60, 2, 0, 4, 0, 0, Arrays.asList("Soin : 15% des dommages occasionnés"), Collections.emptyList()));
        add(RankData(24014, 24, "Distribution", 2, 127, 2, 0, 5, 0, 0, Arrays.asList("Soin : 20% des dommages occasionnés"), Collections.emptyList()));
        add(RankData(24014, 24, "Distribution", 3, 194, 2, 0, 6, 0, 0, Arrays.asList("Soin : 25% des dommages occasionnés"), Collections.emptyList()));
        add(RankData(24001, 24, "Affliction", 1, 65, 4, 1, 4, 20, 3, Arrays.asList("14 à 16 vol Eau", "14 à 16 dommages Eau", "14 à 16 soins Eau", "14 à 16 soins Eau"), Arrays.asList("17 à 19 vol Eau", "17 à 19 dommages Eau", "17 à 19 soins Eau", "17 à 19 soins Eau")));
        add(RankData(24001, 24, "Affliction", 2, 131, 4, 1, 5, 20, 3, Arrays.asList("18 à 21 vol Eau", "18 à 21 dommages Eau", "18 à 21 soins Eau", "18 à 21 soins Eau"), Arrays.asList("22 à 25 vol Eau", "22 à 25 dommages Eau", "22 à 25 soins Eau", "22 à 25 soins Eau")));
        add(RankData(24001, 24, "Affliction", 3, 198, 4, 1, 6, 20, 3, Arrays.asList("23 à 26 vol Eau", "23 à 26 dommages Eau", "23 à 26 soins Eau", "23 à 26 soins Eau"), Arrays.asList("28 à 32 vol Eau", "28 à 32 dommages Eau", "28 à 32 soins Eau", "28 à 32 soins Eau")));
        add(RankData(24042, 24, "Transcendance", 1, 70, 2, 0, 0, 0, 0, Arrays.asList("État 96", "Portail : +1 lancer(s) par tour", "Errance : +2 Portée maximale"), Collections.emptyList()));
        add(RankData(24042, 24, "Transcendance", 2, 137, 2, 0, 0, 0, 0, Arrays.asList("État 96", "Portail : +1 lancer(s) par tour", "Errance : +2 Portée maximale"), Collections.emptyList()));
        add(RankData(24032, 24, "Raillerie", 1, 75, 4, 1, 5, 20, 3, Arrays.asList("26 à 29 dommages Air", "-3 PM"), Arrays.asList("31 à 35 dommages Air", "-3 PM")));
        add(RankData(24032, 24, "Raillerie", 2, 142, 4, 1, 6, 20, 3, Arrays.asList("32 à 36 dommages Air", "-3 PM"), Arrays.asList("38 à 43 dommages Air", "-3 PM")));
        add(RankData(24035, 24, "Résonance", 1, 80, 2, 0, 5, 0, 0, Arrays.asList("État 6251", "Pose un portail (+0% dommages, +2% dommages par case d'éloignement entre 2 portails)"), Collections.emptyList()));
        add(RankData(24035, 24, "Résonance", 2, 147, 2, 0, 6, 0, 0, Arrays.asList("État 6251", "Pose un portail (+0% dommages, +2% dommages par case d'éloignement entre 2 portails)"), Collections.emptyList()));
        add(RankData(24019, 24, "Extinction", 1, 85, 5, 1, 4, 25, 2, Arrays.asList("26 à 28 dommages Feu", "26 à 28 dommages Feu"), Arrays.asList("31 à 34 dommages Feu", "31 à 34 dommages Feu")));
        add(RankData(24019, 24, "Extinction", 2, 152, 5, 1, 5, 25, 2, Arrays.asList("32 à 35 dommages Feu", "32 à 35 dommages Feu"), Arrays.asList("38 à 42 dommages Feu", "38 à 42 dommages Feu")));
        add(RankData(24015, 24, "Entraide", 1, 90, 2, 0, 0, 0, 0, Arrays.asList("État 6252", "1 PA", "Soin : 3% des PV max"), Collections.emptyList()));
        add(RankData(24015, 24, "Entraide", 2, 157, 2, 0, 0, 0, 0, Arrays.asList("État 6252", "1 PA", "Soin : 3% des PV max"), Collections.emptyList()));
    }

    private fun registerHuppermage() {
        add(RankData(25015, 25, "Éther", 1, 1, 3, 1, 5, 10, 3, Arrays.asList("Pose une rune", "15 à 17 dommages Air", "État 293", "-2 Portée"), Arrays.asList("Pose une rune", "18 à 20 dommages Air", "État 293", "-2 Portée")));
        add(RankData(25015, 25, "Éther", 2, 66, 3, 1, 6, 10, 3, Arrays.asList("Pose une rune", "20 à 22 dommages Air", "État 293", "-2 Portée"), Arrays.asList("Pose une rune", "23 à 26 dommages Air", "État 293", "-2 Portée")));
        add(RankData(25015, 25, "Éther", 3, 132, 3, 1, 7, 10, 3, Arrays.asList("Pose une rune", "25 à 28 dommages Air", "État 293", "-2 Portée"), Arrays.asList("Pose une rune", "30 à 34 dommages Air", "État 293", "-2 Portée")));
        add(RankData(25025, 25, "Onde Sismique", 1, 1, 3, 1, 6, 10, 3, Arrays.asList("Pose une rune", "15 à 17 dommages Terre", "État 292", "-2 PM"), Arrays.asList("Pose une rune", "18 à 20 dommages Terre", "État 292", "-2 PM")));
        add(RankData(25025, 25, "Onde Sismique", 2, 67, 3, 1, 7, 10, 3, Arrays.asList("Pose une rune", "20 à 22 dommages Terre", "État 292", "-2 PM"), Arrays.asList("Pose une rune", "23 à 26 dommages Terre", "État 292", "-2 PM")));
        add(RankData(25025, 25, "Onde Sismique", 3, 133, 3, 1, 8, 10, 3, Arrays.asList("Pose une rune", "25 à 28 dommages Terre", "État 292", "-2 PM"), Arrays.asList("Pose une rune", "30 à 34 dommages Terre", "État 292", "-2 PM")));
        add(RankData(25019, 25, "Lance-flamme", 1, 1, 3, 1, 4, 10, 3, Arrays.asList("Pose une rune", "15 à 17 dommages Feu", "État 290", "-2 PA"), Arrays.asList("Pose une rune", "19 à 21 dommages Feu", "État 290", "-2 PA")));
        add(RankData(25019, 25, "Lance-flamme", 2, 68, 3, 1, 5, 10, 3, Arrays.asList("Pose une rune", "20 à 23 dommages Feu", "État 290", "-2 PA"), Arrays.asList("Pose une rune", "24 à 27 dommages Feu", "État 290", "-2 PA")));
        add(RankData(25019, 25, "Lance-flamme", 3, 134, 3, 1, 6, 10, 3, Arrays.asList("Pose une rune", "26 à 29 dommages Feu", "État 290", "-2 PA"), Arrays.asList("Pose une rune", "31 à 35 dommages Feu", "État 290", "-2 PA")));
        add(RankData(25035, 25, "Stalagmite", 1, 1, 3, 1, 4, 10, 3, Arrays.asList("Pose une rune", "17 à 19 dommages Eau", "État 291", "-4% Dommages finaux"), Arrays.asList("Pose une rune", "21 à 23 dommages Eau", "État 291", "-4% Dommages finaux")));
        add(RankData(25035, 25, "Stalagmite", 2, 69, 3, 1, 4, 10, 3, Arrays.asList("Pose une rune", "23 à 25 dommages Eau", "État 291", "-4% Dommages finaux"), Arrays.asList("Pose une rune", "27 à 30 dommages Eau", "État 291", "-4% Dommages finaux")));
        add(RankData(25035, 25, "Stalagmite", 3, 136, 3, 1, 4, 10, 3, Arrays.asList("Pose une rune", "29 à 32 dommages Eau", "État 291", "-4% Dommages finaux"), Arrays.asList("Pose une rune", "35 à 38 dommages Eau", "État 291", "-4% Dommages finaux")));
        add(RankData(25033, 25, "Runification", 1, 5, 2, 0, 6, 0, 2, Arrays.asList("9 vol Terre", "9 vol Feu", "9 vol Eau", "9 vol Air", "Soin : 4% des PV max", "30 Force", "30 Intelligence", "30 Chance", "30 Agilité", "État 292", "État 290", "État 291", "État 293"), Collections.emptyList()));
        add(RankData(25033, 25, "Runification", 2, 72, 2, 0, 7, 0, 2, Arrays.asList("12 vol Terre", "12 vol Feu", "12 vol Eau", "12 vol Air", "Soin : 5% des PV max", "40 Force", "40 Intelligence", "40 Chance", "40 Agilité", "État 292", "État 290", "État 291", "État 293"), Collections.emptyList()));
        add(RankData(25033, 25, "Runification", 3, 139, 2, 0, 8, 0, 2, Arrays.asList("15 vol Terre", "15 vol Feu", "15 vol Eau", "15 vol Air", "Soin : 6% des PV max", "50 Force", "50 Intelligence", "50 Chance", "50 Agilité", "État 292", "État 290", "État 291", "État 293"), Collections.emptyList()));
        add(RankData(25013, 25, "Drain Élémentaire", 1, 10, 2, 1, 4, 10, 3, Arrays.asList("Vole 60 Force", "14 à 16 vol Terre", "Vole 60 Intelligence", "14 à 16 vol Feu", "Vole 60 Chance", "14 à 16 vol Eau", "Vole 60 Agilité", "14 à 16 vol Air"), Arrays.asList("Vole 60 Force", "17 à 19 vol Terre", "Vole 60 Intelligence", "17 à 19 vol Feu", "Vole 60 Chance", "17 à 19 vol Eau", "Vole 60 Agilité", "17 à 19 vol Air")));
        add(RankData(25013, 25, "Drain Élémentaire", 2, 77, 2, 1, 4, 10, 3, Arrays.asList("Vole 120 Force", "19 à 21 vol Terre", "Vole 120 Intelligence", "19 à 21 vol Feu", "Vole 120 Chance", "19 à 21 vol Eau", "Vole 120 Agilité", "19 à 21 vol Air"), Arrays.asList("Vole 120 Force", "22 à 25 vol Terre", "Vole 120 Intelligence", "22 à 25 vol Feu", "Vole 120 Chance", "22 à 25 vol Eau", "Vole 120 Agilité", "22 à 25 vol Air")));
        add(RankData(25013, 25, "Drain Élémentaire", 3, 144, 2, 1, 4, 10, 3, Arrays.asList("Vole 200 Force", "23 à 26 vol Terre", "Vole 200 Intelligence", "23 à 26 vol Feu", "Vole 200 Chance", "23 à 26 vol Eau", "Vole 200 Agilité", "23 à 26 vol Air"), Arrays.asList("Vole 200 Force", "28 à 31 vol Terre", "Vole 200 Intelligence", "28 à 31 vol Feu", "Vole 200 Chance", "28 à 31 vol Eau", "Vole 200 Agilité", "28 à 31 vol Air")));
        add(RankData(25023, 25, "Météore", 1, 15, 3, 2, 5, 10, 2, Arrays.asList("Repousse de 2 case", "Pose une rune", "17 à 19 dommages Terre", "État 292"), Arrays.asList("Repousse de 2 case", "Pose une rune", "20 à 23 dommages Terre", "État 292")));
        add(RankData(25023, 25, "Météore", 2, 82, 3, 2, 6, 10, 2, Arrays.asList("Repousse de 2 case", "Pose une rune", "22 à 24 dommages Terre", "État 292"), Arrays.asList("Repousse de 2 case", "Pose une rune", "26 à 29 dommages Terre", "État 292")));
        add(RankData(25023, 25, "Météore", 3, 149, 3, 2, 7, 10, 2, Arrays.asList("Repousse de 2 case", "Pose une rune", "27 à 30 dommages Terre", "État 292"), Arrays.asList("Repousse de 2 case", "Pose une rune", "32 à 36 dommages Terre", "État 292")));
        add(RankData(25018, 25, "Lame Astrale", 1, 20, 3, 1, 4, 10, 2, Arrays.asList("Pose une rune", "18 à 20 dommages Air", "État 293"), Arrays.asList("Pose une rune", "22 à 24 dommages Air", "État 293")));
        add(RankData(25018, 25, "Lame Astrale", 2, 87, 3, 1, 4, 10, 2, Arrays.asList("Pose une rune", "23 à 26 dommages Air", "État 293"), Arrays.asList("Pose une rune", "28 à 31 dommages Air", "État 293")));
        add(RankData(25018, 25, "Lame Astrale", 3, 154, 3, 1, 4, 10, 2, Arrays.asList("Pose une rune", "29 à 32 dommages Air", "État 293"), Arrays.asList("Pose une rune", "35 à 38 dommages Air", "État 293")));
        add(RankData(25010, 25, "Cycle Élémentaire", 1, 25, 1, 1, 6, 0, 2, Arrays.asList("État 292", "État 291", "État 290", "État 293", "Rembourse 1 PA"), Collections.emptyList()));
        add(RankData(25010, 25, "Cycle Élémentaire", 2, 92, 1, 1, 7, 0, 3, Arrays.asList("État 292", "État 291", "État 290", "État 293", "Rembourse 1 PA"), Collections.emptyList()));
        add(RankData(25010, 25, "Cycle Élémentaire", 3, 159, 1, 1, 8, 0, 4, Arrays.asList("État 292", "État 291", "État 290", "État 293", "Rembourse 1 PA"), Collections.emptyList()));
        add(RankData(25020, 25, "Lance Solaire", 1, 30, 3, 1, 4, 10, 2, Arrays.asList("Pose une rune", "18 à 20 dommages Feu", "État 290"), Arrays.asList("Pose une rune", "22 à 24 dommages Feu", "État 290")));
        add(RankData(25020, 25, "Lance Solaire", 2, 97, 3, 1, 4, 10, 2, Arrays.asList("Pose une rune", "23 à 26 dommages Feu", "État 290"), Arrays.asList("Pose une rune", "28 à 31 dommages Feu", "État 290")));
        add(RankData(25020, 25, "Lance Solaire", 3, 164, 3, 1, 4, 10, 2, Arrays.asList("Pose une rune", "29 à 32 dommages Feu", "État 290"), Arrays.asList("Pose une rune", "35 à 38 dommages Feu", "État 290")));
        add(RankData(25012, 25, "Déluge", 1, 35, 3, 1, 5, 10, 2, Arrays.asList("Avance de 4 case", "Pose une rune", "17 à 19 dommages Eau", "État 291"), Arrays.asList("Avance de 4 case", "Pose une rune", "20 à 23 dommages Eau", "État 291")));
        add(RankData(25012, 25, "Déluge", 2, 102, 3, 1, 5, 10, 2, Arrays.asList("Avance de 4 case", "Pose une rune", "22 à 24 dommages Eau", "État 291"), Arrays.asList("Avance de 4 case", "Pose une rune", "26 à 29 dommages Eau", "État 291")));
        add(RankData(25012, 25, "Déluge", 3, 169, 3, 1, 5, 10, 2, Arrays.asList("Avance de 4 case", "Pose une rune", "27 à 30 dommages Eau", "État 291"), Arrays.asList("Avance de 4 case", "Pose une rune", "32 à 36 dommages Eau", "État 291")));
        add(RankData(25042, 25, "Traversée", 1, 40, 3, 2, 5, 20, 0, Arrays.asList("Téléporte sur la case ciblée", "19 à 21 dommages Terre", "19 à 21 dommages Feu", "19 à 21 dommages Eau", "19 à 21 dommages Air"), Arrays.asList("Téléporte sur la case ciblée", "23 à 25 dommages Terre", "23 à 25 dommages Feu", "23 à 25 dommages Eau", "23 à 25 dommages Air")));
        add(RankData(25042, 25, "Traversée", 2, 107, 3, 2, 5, 20, 0, Arrays.asList("Téléporte sur la case ciblée", "24 à 27 dommages Terre", "24 à 27 dommages Feu", "24 à 27 dommages Eau", "24 à 27 dommages Air"), Arrays.asList("Téléporte sur la case ciblée", "29 à 32 dommages Terre", "29 à 32 dommages Feu", "29 à 32 dommages Eau", "29 à 32 dommages Air")));
        add(RankData(25042, 25, "Traversée", 3, 174, 3, 2, 5, 20, 0, Arrays.asList("Téléporte sur la case ciblée", "30 à 33 dommages Terre", "30 à 33 dommages Feu", "30 à 33 dommages Eau", "30 à 33 dommages Air"), Arrays.asList("Téléporte sur la case ciblée", "36 à 40 dommages Terre", "36 à 40 dommages Feu", "36 à 40 dommages Eau", "36 à 40 dommages Air")));
        add(RankData(25007, 25, "Contribution", 1, 45, 2, 0, 5, 0, 0, Arrays.asList("Pose une rune", "1 PM", "Bouclier : 200% du niveau", "150 Puissance", "1 PA"), Collections.emptyList()));
        add(RankData(25007, 25, "Contribution", 2, 112, 2, 0, 6, 0, 0, Arrays.asList("Pose une rune", "1 PM", "Bouclier : 200% du niveau", "150 Puissance", "1 PA"), Collections.emptyList()));
        add(RankData(25007, 25, "Contribution", 3, 179, 2, 0, 7, 0, 0, Arrays.asList("Pose une rune", "1 PM", "Bouclier : 200% du niveau", "150 Puissance", "1 PA"), Collections.emptyList()));
        add(RankData(25041, 25, "Trait Ardent", 1, 50, 4, 1, 4, 20, 1, Arrays.asList("Repousse de 1 case", "Pose une rune", "21 à 23 dommages Feu", "État 290"), Arrays.asList("Repousse de 1 case", "Pose une rune", "25 à 28 dommages Feu", "État 290")));
        add(RankData(25041, 25, "Trait Ardent", 2, 117, 4, 1, 5, 20, 1, Arrays.asList("Repousse de 1 case", "Pose une rune", "28 à 31 dommages Feu", "État 290"), Arrays.asList("Repousse de 1 case", "Pose une rune", "34 à 38 dommages Feu", "État 290")));
        add(RankData(25041, 25, "Trait Ardent", 3, 184, 4, 1, 6, 20, 1, Arrays.asList("Repousse de 1 case", "Pose une rune", "33 à 37 dommages Feu", "État 290"), Arrays.asList("Repousse de 1 case", "Pose une rune", "40 à 44 dommages Feu", "État 290")));
        add(RankData(25017, 25, "Glacier", 1, 55, 4, 0, 0, 20, 1, Arrays.asList("Attire de 2 case", "Pose une rune", "21 à 24 vol Eau", "État 291"), Arrays.asList("Attire de 2 case", "Pose une rune", "25 à 28 vol Eau", "État 291")));
        add(RankData(25017, 25, "Glacier", 2, 122, 4, 0, 0, 20, 1, Arrays.asList("Attire de 2 case", "Pose une rune", "28 à 32 vol Eau", "État 291"), Arrays.asList("Attire de 2 case", "Pose une rune", "33 à 37 vol Eau", "État 291")));
        add(RankData(25017, 25, "Glacier", 3, 189, 4, 0, 0, 20, 1, Arrays.asList("Attire de 2 case", "Pose une rune", "32 à 36 vol Eau", "État 291"), Arrays.asList("Attire de 2 case", "Pose une rune", "38 à 43 vol Eau", "État 291")));
        add(RankData(25031, 25, "Rafale", 1, 60, 4, 0, 4, 20, 1, Arrays.asList("Pose une rune", "21 à 24 vol Air", "État 293"), Arrays.asList("Pose une rune", "25 à 29 vol Air", "État 293")));
        add(RankData(25031, 25, "Rafale", 2, 127, 4, 0, 4, 20, 1, Arrays.asList("Pose une rune", "26 à 30 vol Air", "État 293"), Arrays.asList("Pose une rune", "31 à 35 vol Air", "État 293")));
        add(RankData(25031, 25, "Rafale", 3, 194, 4, 0, 4, 20, 1, Arrays.asList("Pose une rune", "29 à 33 vol Air", "État 293"), Arrays.asList("Pose une rune", "35 à 40 vol Air", "État 293")));
        add(RankData(25026, 25, "Orage", 1, 65, 4, 0, 4, 20, 1, Arrays.asList("Repousse de 1 case", "Pose une rune", "24 à 27 dommages Terre", "État 292"), Arrays.asList("Repousse de 1 case", "Pose une rune", "29 à 32 dommages Terre", "État 292")));
        add(RankData(25026, 25, "Orage", 2, 132, 4, 0, 5, 20, 1, Arrays.asList("Repousse de 1 case", "Pose une rune", "29 à 32 dommages Terre", "État 292"), Arrays.asList("Repousse de 1 case", "Pose une rune", "34 à 38 dommages Terre", "État 292")));
        add(RankData(25026, 25, "Orage", 3, 199, 4, 0, 6, 20, 1, Arrays.asList("Repousse de 1 case", "Pose une rune", "32 à 36 dommages Terre", "État 292"), Arrays.asList("Repousse de 1 case", "Pose une rune", "38 à 43 dommages Terre", "État 292")));
        add(RankData(25003, 25, "Bouclier Élémentaire", 1, 70, 2, 0, 5, 0, 0, Arrays.asList("20% Résistance", "État 3645", "-4% Résistance Neutre", "-4% Résistance Terre", "-4% Résistance Feu", "-4% Résistance Eau", "-4% Résistance Air", "État 292", "État 290", "État 291", "État 293"), Collections.emptyList()));
        add(RankData(25003, 25, "Bouclier Élémentaire", 2, 137, 2, 0, 6, 0, 0, Arrays.asList("25% Résistance", "État 3645", "-5% Résistance Neutre", "-5% Résistance Terre", "-5% Résistance Feu", "-5% Résistance Eau", "-5% Résistance Air", "État 292", "État 290", "État 291", "État 293"), Collections.emptyList()));
        add(RankData(25028, 25, "Polarité", 1, 75, 1, 1, 3, 0, 2, Arrays.asList("Repousse de 2 case", "Attire de 2 case"), Collections.emptyList()));
        add(RankData(25028, 25, "Polarité", 2, 142, 1, 1, 4, 0, 2, Arrays.asList("Repousse de 3 case", "Attire de 3 case"), Collections.emptyList()));
        add(RankData(25038, 25, "Surcharge Runique", 1, 80, 3, 0, 5, 0, 1, Arrays.asList("7 dommages Eau", "7 dommages Feu", "7 dommages Air", "7 dommages Terre", "Soin : 3% des PV max"), Collections.emptyList()));
        add(RankData(25038, 25, "Surcharge Runique", 2, 147, 3, 0, 6, 0, 1, Arrays.asList("10 dommages Eau", "10 dommages Feu", "10 dommages Air", "10 dommages Terre", "Soin : 4% des PV max"), Collections.emptyList()));
        add(RankData(25030, 25, "Propagation", 1, 85, 1, 1, 6, 0, 2, Arrays.asList("-30 Résistance Poussée", "État 292", "-10% Critique", "État 290", "-10 Fuite", "État 291", "-10 Tacle", "État 293"), Collections.emptyList()));
        add(RankData(25030, 25, "Propagation", 2, 152, 1, 1, 8, 0, 2, Arrays.asList("-40 Résistance Poussée", "État 292", "-15% Critique", "État 290", "-20 Fuite", "État 291", "-20 Tacle", "État 293"), Collections.emptyList()));
        add(RankData(25037, 25, "Supernova", 1, 90, 3, 0, 5, 10, 2, Arrays.asList("Durée des effets : -1", "Pose une rune", "15 à 17 dommages du meilleur élément", "7 à 9 dommages du pire élément", "État 292", "État 290", "État 291", "État 293"), Arrays.asList("Durée des effets : -1", "Pose une rune", "18 à 20 dommages du meilleur élément", "10 à 12 dommages du pire élément", "État 292", "État 290", "État 291", "État 293")));
        add(RankData(25037, 25, "Supernova", 2, 157, 3, 0, 6, 10, 2, Arrays.asList("Durée des effets : -1", "Pose une rune", "19 à 21 dommages du meilleur élément", "9 à 11 dommages du pire élément", "État 292", "État 290", "État 291", "État 293"), Arrays.asList("Durée des effets : -1", "Pose une rune", "23 à 25 dommages du meilleur élément", "12 à 14 dommages du pire élément", "État 292", "État 290", "État 291", "État 293")));
    }

    private fun registerOuginak() {
        add(RankData(26029, 26, "Molosse", 1, 1, 3, 1, 2, 20, 3, Arrays.asList("18 à 20 dommages Terre", "Dommages subis x90%", "+1 Rage"), Arrays.asList("22 à 24 dommages Terre", "Dommages subis x90%", "+1 Rage")));
        add(RankData(26029, 26, "Molosse", 2, 66, 3, 1, 2, 20, 3, Arrays.asList("24 à 27 dommages Terre", "Dommages subis x90%", "+1 Rage"), Arrays.asList("29 à 32 dommages Terre", "Dommages subis x90%", "+1 Rage")));
        add(RankData(26029, 26, "Molosse", 3, 132, 3, 1, 2, 20, 3, Arrays.asList("31 à 34 dommages Terre", "Dommages subis x90%", "+1 Rage"), Arrays.asList("37 à 41 dommages Terre", "Dommages subis x90%", "+1 Rage")));
        add(RankData(26032, 26, "Os à Moelle", 1, 1, 3, 1, 6, 10, 3, Arrays.asList("12 à 14 dommages Eau", "Os à Moelle : +4 dégâts de base"), Arrays.asList("15 à 17 dommages Eau", "Os à Moelle : +4 dégâts de base")));
        add(RankData(26032, 26, "Os à Moelle", 2, 67, 3, 1, 7, 10, 3, Arrays.asList("16 à 19 dommages Eau", "Os à Moelle : +5 dégâts de base"), Arrays.asList("20 à 22 dommages Eau", "Os à Moelle : +5 dégâts de base")));
        add(RankData(26032, 26, "Os à Moelle", 3, 133, 3, 1, 8, 10, 3, Arrays.asList("21 à 24 dommages Eau", "Os à Moelle : +6 dégâts de base"), Arrays.asList("25 à 29 dommages Eau", "Os à Moelle : +6 dégâts de base")));
        add(RankData(26014, 26, "Charogne", 1, 1, 3, 1, 4, 20, 3, Arrays.asList("10% Érosion", "18 à 20 dommages Air", "+1 Rage"), Arrays.asList("10% Érosion", "22 à 24 dommages Air", "+1 Rage")));
        add(RankData(26014, 26, "Charogne", 2, 68, 3, 1, 4, 20, 3, Arrays.asList("10% Érosion", "25 à 27 dommages Air", "+1 Rage"), Arrays.asList("10% Érosion", "30 à 33 dommages Air", "+1 Rage")));
        add(RankData(26014, 26, "Charogne", 3, 134, 3, 1, 4, 20, 3, Arrays.asList("10% Érosion", "29 à 32 dommages Air", "+1 Rage"), Arrays.asList("10% Érosion", "35 à 38 dommages Air", "+1 Rage")));
        add(RankData(26043, 26, "Traque", 1, 1, 3, 1, 6, 10, 2, Arrays.asList("Avance de 5 case", "19 à 21 dommages Feu"), Arrays.asList("Avance de 5 case", "22 à 25 dommages Feu")));
        add(RankData(26043, 26, "Traque", 2, 69, 3, 1, 6, 10, 2, Arrays.asList("Avance de 5 case", "25 à 28 dommages Feu"), Arrays.asList("Avance de 5 case", "30 à 34 dommages Feu")));
        add(RankData(26043, 26, "Traque", 3, 136, 3, 1, 6, 10, 2, Arrays.asList("Avance de 5 case", "31 à 35 dommages Feu"), Arrays.asList("Avance de 5 case", "37 à 42 dommages Feu")));
        add(RankData(26037, 26, "Proie", 1, 5, 1, 1, 6, 0, 0, Arrays.asList("État 516", "Soin sur l'attaquant : 0% des dommages"), Collections.emptyList()));
        add(RankData(26037, 26, "Proie", 2, 72, 1, 1, 6, 0, 0, Arrays.asList("État 516", "Soin sur l'attaquant : 0% des dommages"), Collections.emptyList()));
        add(RankData(26037, 26, "Proie", 3, 139, 1, 1, 6, 0, 0, Arrays.asList("État 516", "Soin sur l'attaquant : 0% des dommages"), Collections.emptyList()));
        add(RankData(26016, 26, "Convergence", 1, 10, 2, 1, 4, 0, 2, Arrays.asList("Avance de 3 case", "Attire de 3 case"), Collections.emptyList()));
        add(RankData(26016, 26, "Convergence", 2, 77, 2, 1, 5, 0, 2, Arrays.asList("Avance de 4 case", "Attire de 4 case"), Collections.emptyList()));
        add(RankData(26016, 26, "Convergence", 3, 144, 2, 1, 6, 0, 2, Arrays.asList("Avance de 5 case", "Attire de 5 case"), Collections.emptyList()));
        add(RankData(26026, 26, "Lance-roquet", 1, 15, 3, 1, 3, 0, 0, Arrays.asList("Invoque : Écrasement du Ronronchon"), Collections.emptyList()));
        add(RankData(26026, 26, "Lance-roquet", 2, 82, 3, 1, 3, 0, 0, Arrays.asList("Invoque : Écrasement du Ronronchon"), Collections.emptyList()));
        add(RankData(26026, 26, "Lance-roquet", 3, 149, 3, 1, 3, 0, 0, Arrays.asList("Invoque : Écrasement du Ronronchon"), Collections.emptyList()));
        add(RankData(26005, 26, "Amarok", 1, 20, 3, 0, 3, 10, 2, Arrays.asList("10% Résistance mêlée", "18 à 20 dommages Terre"), Arrays.asList("10% Résistance mêlée", "21 à 23 dommages Terre")));
        add(RankData(26005, 26, "Amarok", 2, 87, 3, 0, 3, 10, 2, Arrays.asList("10% Résistance mêlée", "23 à 25 dommages Terre"), Arrays.asList("10% Résistance mêlée", "27 à 30 dommages Terre")));
        add(RankData(26005, 26, "Amarok", 3, 154, 3, 0, 3, 10, 2, Arrays.asList("10% Résistance mêlée", "28 à 31 dommages Terre"), Arrays.asList("10% Résistance mêlée", "34 à 37 dommages Terre")));
        add(RankData(26017, 26, "Cubitus", 1, 25, 2, 1, 8, 5, 4, Arrays.asList("10 à 12 vol Eau", "1 PM"), Arrays.asList("13 à 15 vol Eau", "1 PM")));
        add(RankData(26017, 26, "Cubitus", 2, 92, 2, 1, 9, 5, 4, Arrays.asList("14 à 16 vol Eau", "1 PM"), Arrays.asList("17 à 19 vol Eau", "1 PM")));
        add(RankData(26017, 26, "Cubitus", 3, 159, 2, 1, 10, 5, 4, Arrays.asList("16 à 18 vol Eau", "1 PM"), Arrays.asList("19 à 22 vol Eau", "1 PM")));
        add(RankData(26008, 26, "Arcanin", 1, 30, 1, 0, 0, 0, 1, Arrays.asList("50 Puissance", "- 1 Rage"), Collections.emptyList()));
        add(RankData(26008, 26, "Arcanin", 2, 97, 1, 0, 0, 0, 1, Arrays.asList("70 Puissance", "- 1 Rage"), Collections.emptyList()));
        add(RankData(26008, 26, "Arcanin", 3, 164, 1, 0, 0, 0, 1, Arrays.asList("100 Puissance", "- 1 Rage"), Collections.emptyList()));
        add(RankData(26038, 26, "Rabattage", 1, 35, 3, 1, 4, 10, 3, Arrays.asList("Vole 2 PM", "18 à 20 vol Feu"), Arrays.asList("Vole 2 PM", "22 à 24 vol Feu")));
        add(RankData(26038, 26, "Rabattage", 2, 102, 3, 1, 4, 10, 3, Arrays.asList("Vole 2 PM", "23 à 25 vol Feu"), Arrays.asList("Vole 2 PM", "28 à 30 vol Feu")));
        add(RankData(26038, 26, "Rabattage", 3, 169, 3, 1, 4, 10, 3, Arrays.asList("Vole 2 PM", "29 à 31 vol Feu"), Arrays.asList("Vole 2 PM", "35 à 37 vol Feu")));
        add(RankData(26012, 26, "Carcasse", 1, 40, 2, 1, 6, 5, 4, Arrays.asList("5 à 7 dommages Air", "Carcasse : +4 dégâts de base"), Arrays.asList("8 à 10 dommages Air", "Carcasse : +4 dégâts de base")));
        add(RankData(26012, 26, "Carcasse", 2, 107, 2, 1, 7, 5, 4, Arrays.asList("7 à 9 dommages Air", "Carcasse : +5 dégâts de base"), Arrays.asList("10 à 12 dommages Air", "Carcasse : +5 dégâts de base")));
        add(RankData(26012, 26, "Carcasse", 3, 174, 2, 1, 8, 5, 4, Arrays.asList("9 à 11 dommages Air", "Carcasse : +6 dégâts de base"), Arrays.asList("12 à 14 dommages Air", "Carcasse : +6 dégâts de base")));
        add(RankData(26034, 26, "Pelage Protecteur", 1, 45, 3, 0, 3, 0, 0, Arrays.asList("Bouclier : 120% du niveau", "Bouclier : 120% du niveau", "État 4144", "Enlève les effets du sort", "+1 Rage"), Collections.emptyList()));
        add(RankData(26034, 26, "Pelage Protecteur", 2, 112, 3, 0, 3, 0, 0, Arrays.asList("Bouclier : 180% du niveau", "Bouclier : 180% du niveau", "État 4144", "Enlève les effets du sort", "+1 Rage"), Collections.emptyList()));
        add(RankData(26034, 26, "Pelage Protecteur", 3, 179, 3, 0, 3, 0, 0, Arrays.asList("Bouclier : 240% du niveau", "Bouclier : 240% du niveau", "État 4144", "Enlève les effets du sort", "+1 Rage"), Collections.emptyList()));
        add(RankData(26015, 26, "Chasse", 1, 50, 4, 1, 4, 15, 3, Arrays.asList("Avance de 3 case", "25 à 28 dommages Feu", "Repousse de 4 case"), Arrays.asList("Avance de 3 case", "30 à 33 dommages Feu", "Repousse de 4 case")));
        add(RankData(26015, 26, "Chasse", 2, 117, 4, 1, 4, 15, 3, Arrays.asList("Avance de 3 case", "33 à 37 dommages Feu", "Repousse de 4 case"), Arrays.asList("Avance de 3 case", "40 à 45 dommages Feu", "Repousse de 4 case")));
        add(RankData(26015, 26, "Chasse", 3, 184, 4, 1, 4, 15, 3, Arrays.asList("Avance de 3 case", "39 à 44 dommages Feu", "Repousse de 4 case"), Arrays.asList("Avance de 3 case", "47 à 53 dommages Feu", "Repousse de 4 case")));
        add(RankData(26042, 26, "Tibia", 1, 55, 4, 0, 0, 25, 2, Arrays.asList("25 à 28 dommages Eau", "Repousse de 2 case", "+1 Rage"), Arrays.asList("30 à 34 dommages Eau", "Repousse de 2 case", "+1 Rage")));
        add(RankData(26042, 26, "Tibia", 2, 122, 4, 0, 0, 25, 2, Arrays.asList("32 à 36 dommages Eau", "Repousse de 2 case", "+1 Rage"), Arrays.asList("39 à 43 dommages Eau", "Repousse de 2 case", "+1 Rage")));
        add(RankData(26042, 26, "Tibia", 3, 189, 4, 0, 0, 25, 2, Arrays.asList("40 à 45 dommages Eau", "Repousse de 2 case", "+1 Rage"), Arrays.asList("48 à 54 dommages Eau", "Repousse de 2 case", "+1 Rage")));
        add(RankData(26006, 26, "Apaisement", 1, 60, 3, 0, 4, 0, 0, Arrays.asList("Soin : 11% des PV max", "- 1 Rage", "Retire la Forme Bestiale"), Collections.emptyList()));
        add(RankData(26006, 26, "Apaisement", 2, 127, 3, 0, 4, 0, 0, Arrays.asList("Soin : 13% des PV max", "- 1 Rage", "Retire la Forme Bestiale"), Collections.emptyList()));
        add(RankData(26006, 26, "Apaisement", 3, 194, 3, 0, 4, 0, 0, Arrays.asList("Soin : 15% des PV max", "- 1 Rage", "Retire la Forme Bestiale"), Collections.emptyList()));
        add(RankData(26020, 26, "Dogue", 1, 65, 2, 1, 2, 5, 4, Arrays.asList("10 à 12 vol Terre", "-10 Fuite"), Arrays.asList("13 à 15 vol Terre", "-10 Fuite")));
        add(RankData(26020, 26, "Dogue", 2, 131, 2, 1, 2, 5, 4, Arrays.asList("13 à 15 vol Terre", "-20 Fuite"), Arrays.asList("16 à 18 vol Terre", "-20 Fuite")));
        add(RankData(26020, 26, "Dogue", 3, 198, 2, 1, 2, 5, 4, Arrays.asList("17 à 19 vol Terre", "-30 Fuite"), Arrays.asList("20 à 23 vol Terre", "-30 Fuite")));
        add(RankData(26033, 26, "Panique", 1, 70, 2, 0, 5, 0, 1, Arrays.asList("Repousse de 2 case", "-2 PM", "-20 Fuite"), Collections.emptyList()));
        add(RankData(26033, 26, "Panique", 2, 137, 2, 0, 6, 0, 1, Arrays.asList("Repousse de 2 case", "-2 PM", "-40 Fuite"), Collections.emptyList()));
        add(RankData(26002, 26, "Aboiement", 1, 75, 2, 0, 3, 0, 0, Arrays.asList("2 PM", "État 157", "État 4145", "Enlève les effets du sort", "+1 Rage"), Collections.emptyList()));
        add(RankData(26002, 26, "Aboiement", 2, 142, 2, 0, 4, 0, 0, Arrays.asList("2 PM", "État 157", "État 4145", "Enlève les effets du sort", "+1 Rage"), Collections.emptyList()));
        add(RankData(26027, 26, "Limier", 1, 80, 3, 1, 3, 10, 3, Arrays.asList("Attire de 2 case", "23 à 25 dommages Air"), Arrays.asList("Attire de 2 case", "27 à 30 dommages Air")));
        add(RankData(26027, 26, "Limier", 2, 147, 3, 1, 3, 10, 3, Arrays.asList("Attire de 2 case", "28 à 31 dommages Air"), Arrays.asList("Attire de 2 case", "34 à 37 dommages Air")));
        add(RankData(26022, 26, "Flair", 1, 85, 3, 1, 63, 0, 0, Arrays.asList("Téléporte sur la case ciblée", "- 1 Rage"), Collections.emptyList()));
        add(RankData(26022, 26, "Flair", 2, 152, 3, 1, 63, 0, 0, Arrays.asList("Téléporte sur la case ciblée", "- 1 Rage"), Collections.emptyList()));
        add(RankData(26007, 26, "Appel de la Meute", 1, 90, 2, 0, 5, 0, 0, Arrays.asList("Lance-roquet : -1 tour(s) de relance", "Attire de 2 case", "10% Érosion", "Attire de 4 case"), Collections.emptyList()));
        add(RankData(26007, 26, "Appel de la Meute", 2, 157, 2, 0, 6, 0, 0, Arrays.asList("Lance-roquet : -1 tour(s) de relance", "Attire de 2 case", "10% Érosion", "Attire de 4 case"), Collections.emptyList()));
    }

    private fun registerForgelance() {
        add(RankData(27041, 27, "Trident de la Mer", 1, 1, 3, 1, 6, 10, 2, Arrays.asList("13 à 15 dommages Eau", "Attire de 2 case"), Arrays.asList("16 à 18 dommages Eau", "Attire de 2 case")));
        add(RankData(27041, 27, "Trident de la Mer", 2, 66, 3, 1, 7, 10, 2, Arrays.asList("17 à 19 dommages Eau", "Attire de 2 case"), Arrays.asList("20 à 23 dommages Eau", "Attire de 2 case")));
        add(RankData(27041, 27, "Trident de la Mer", 3, 132, 3, 1, 8, 10, 2, Arrays.asList("21 à 24 dommages Eau", "Attire de 2 case"), Arrays.asList("25 à 29 dommages Eau", "Attire de 2 case")));
        add(RankData(27007, 27, "Effondrement", 1, 1, 3, 0, 3, 15, 1, Arrays.asList("13 à 15 dommages Terre", "Attire de 3 case"), Arrays.asList("16 à 18 dommages Terre", "Attire de 3 case")));
        add(RankData(27007, 27, "Effondrement", 2, 67, 3, 0, 3, 15, 1, Arrays.asList("16 à 18 dommages Terre", "Attire de 3 case"), Arrays.asList("19 à 21 dommages Terre", "Attire de 3 case")));
        add(RankData(27007, 27, "Effondrement", 3, 133, 3, 0, 3, 15, 1, Arrays.asList("20 à 22 dommages Terre", "Attire de 3 case"), Arrays.asList("24 à 26 dommages Terre", "Attire de 3 case")));
        add(RankData(27011, 27, "Estoc Brûlant", 1, 1, 3, 1, 3, 10, 2, Arrays.asList("17 à 19 dommages Feu", "Repousse de 2 case"), Arrays.asList("20 à 23 dommages Feu", "Repousse de 2 case")));
        add(RankData(27011, 27, "Estoc Brûlant", 2, 68, 3, 1, 3, 10, 2, Arrays.asList("22 à 25 dommages Feu", "Repousse de 2 case"), Arrays.asList("26 à 30 dommages Feu", "Repousse de 2 case")));
        add(RankData(27011, 27, "Estoc Brûlant", 3, 134, 3, 1, 3, 10, 2, Arrays.asList("28 à 32 dommages Feu", "Repousse de 3 case"), Arrays.asList("34 à 38 dommages Feu", "Repousse de 3 case")));
        add(RankData(27043, 27, "Volée d'Airain", 1, 1, 3, 1, 5, 10, 2, Arrays.asList("14 à 16 dommages Air", "Repousse de 2 case"), Arrays.asList("17 à 19 dommages Air", "Repousse de 2 case")));
        add(RankData(27043, 27, "Volée d'Airain", 2, 69, 3, 1, 6, 10, 2, Arrays.asList("18 à 20 dommages Air", "Repousse de 2 case"), Arrays.asList("21 à 24 dommages Air", "Repousse de 2 case")));
        add(RankData(27043, 27, "Volée d'Airain", 3, 136, 3, 1, 7, 10, 2, Arrays.asList("22 à 25 dommages Air", "Repousse de 2 case"), Arrays.asList("26 à 30 dommages Air", "Repousse de 2 case")));
        add(RankData(27010, 27, "Épilogue", 1, 5, 1, 1, 6, 0, 1, Arrays.asList("Invoque la Lance Immortelle", "Rappelle la Lance Immortelle"), Collections.emptyList()));
        add(RankData(27010, 27, "Épilogue", 2, 72, 1, 1, 7, 0, 1, Arrays.asList("Invoque la Lance Immortelle", "Rappelle la Lance Immortelle"), Collections.emptyList()));
        add(RankData(27010, 27, "Épilogue", 3, 139, 1, 1, 8, 0, 1, Arrays.asList("Invoque la Lance Immortelle", "Rappelle la Lance Immortelle"), Collections.emptyList()));
        add(RankData(27002, 27, "Charge Héroïque", 1, 10, 3, 1, 3, 20, 0, Arrays.asList("Rappelle la Lance Immortelle", "Avance de 2 case", "17 à 20 dommages du meilleur élément", "Repousse de 1 case", "Repousse de 3 case"), Arrays.asList("Rappelle la Lance Immortelle", "Avance de 2 case", "21 à 24 dommages du meilleur élément", "Repousse de 1 case", "Repousse de 3 case")));
        add(RankData(27002, 27, "Charge Héroïque", 2, 77, 3, 1, 4, 20, 0, Arrays.asList("Rappelle la Lance Immortelle", "Avance de 3 case", "23 à 27 dommages du meilleur élément", "Repousse de 1 case", "Repousse de 4 case"), Arrays.asList("Rappelle la Lance Immortelle", "Avance de 3 case", "28 à 32 dommages du meilleur élément", "Repousse de 1 case", "Repousse de 4 case")));
        add(RankData(27002, 27, "Charge Héroïque", 3, 144, 3, 1, 5, 20, 0, Arrays.asList("Rappelle la Lance Immortelle", "Avance de 4 case", "29 à 33 dommages du meilleur élément", "Repousse de 1 case", "Repousse de 5 case"), Arrays.asList("Rappelle la Lance Immortelle", "Avance de 4 case", "35 à 40 dommages du meilleur élément", "Repousse de 1 case", "Repousse de 5 case")));
        add(RankData(27023, 27, "Lance du Lac", 1, 15, 3, 1, 4, 10, 2, Arrays.asList("13 à 15 dommages Eau", "Invoque la Lance Immortelle"), Arrays.asList("16 à 18 dommages Eau", "Invoque la Lance Immortelle")));
        add(RankData(27023, 27, "Lance du Lac", 2, 82, 3, 1, 4, 10, 2, Arrays.asList("17 à 20 dommages Eau", "Invoque la Lance Immortelle"), Arrays.asList("21 à 23 dommages Eau", "Invoque la Lance Immortelle")));
        add(RankData(27023, 27, "Lance du Lac", 3, 149, 3, 1, 4, 10, 2, Arrays.asList("22 à 25 dommages Eau", "Invoque la Lance Immortelle"), Arrays.asList("26 à 30 dommages Eau", "Invoque la Lance Immortelle")));
        add(RankData(27024, 27, "Lance-pierre", 1, 20, 3, 1, 3, 10, 2, Arrays.asList("15 à 17 dommages Terre", "Invoque la Lance Immortelle"), Arrays.asList("18 à 20 dommages Terre", "Invoque la Lance Immortelle")));
        add(RankData(27024, 27, "Lance-pierre", 2, 87, 3, 1, 4, 10, 2, Arrays.asList("19 à 21 dommages Terre", "Invoque la Lance Immortelle"), Arrays.asList("22 à 25 dommages Terre", "Invoque la Lance Immortelle")));
        add(RankData(27024, 27, "Lance-pierre", 3, 154, 3, 1, 5, 10, 2, Arrays.asList("25 à 28 dommages Terre", "Invoque la Lance Immortelle"), Arrays.asList("30 à 34 dommages Terre", "Invoque la Lance Immortelle")));
        add(RankData(27033, 27, "Phalange", 1, 25, 3, 0, 0, 0, 0, Arrays.asList("Bouclier : 250% du niveau", "60 Résistance Poussée"), Collections.emptyList()));
        add(RankData(27033, 27, "Phalange", 2, 92, 3, 0, 0, 0, 0, Arrays.asList("Bouclier : 280% du niveau", "80 Résistance Poussée"), Collections.emptyList()));
        add(RankData(27033, 27, "Phalange", 3, 159, 3, 0, 0, 0, 0, Arrays.asList("Bouclier : 300% du niveau", "100 Résistance Poussée"), Collections.emptyList()));
        add(RankData(27021, 27, "Lance à Incendie", 1, 30, 3, 0, 6, 10, 3, Arrays.asList("11 à 13 dommages Feu", "Lance à Incendie : +3 dégâts de base", "Invoque la Lance Immortelle"), Arrays.asList("14 à 17 dommages Feu", "Lance à Incendie : +3 dégâts de base", "Invoque la Lance Immortelle")));
        add(RankData(27021, 27, "Lance à Incendie", 2, 97, 3, 0, 7, 10, 3, Arrays.asList("14 à 17 dommages Feu", "Lance à Incendie : +4 dégâts de base", "Invoque la Lance Immortelle"), Arrays.asList("18 à 21 dommages Feu", "Lance à Incendie : +4 dégâts de base", "Invoque la Lance Immortelle")));
        add(RankData(27021, 27, "Lance à Incendie", 3, 164, 3, 0, 8, 10, 3, Arrays.asList("18 à 21 dommages Feu", "Lance à Incendie : +5 dégâts de base", "Invoque la Lance Immortelle"), Arrays.asList("22 à 26 dommages Feu", "Lance à Incendie : +5 dégâts de base", "Invoque la Lance Immortelle")));
        add(RankData(27017, 27, "Javeline de Myr", 1, 35, 3, 1, 4, 10, 2, Arrays.asList("16 à 18 dommages Air", "Repousse de 2 case", "Invoque la Lance Immortelle"), Arrays.asList("19 à 21 dommages Air", "Repousse de 2 case", "Invoque la Lance Immortelle")));
        add(RankData(27017, 27, "Javeline de Myr", 2, 102, 3, 1, 5, 10, 2, Arrays.asList("21 à 24 dommages Air", "Repousse de 2 case", "Invoque la Lance Immortelle"), Arrays.asList("25 à 29 dommages Air", "Repousse de 2 case", "Invoque la Lance Immortelle")));
        add(RankData(27017, 27, "Javeline de Myr", 3, 169, 3, 1, 6, 10, 2, Arrays.asList("26 à 30 dommages Air", "Repousse de 2 case", "Invoque la Lance Immortelle"), Arrays.asList("31 à 36 dommages Air", "Repousse de 2 case", "Invoque la Lance Immortelle")));
        add(RankData(27001, 27, "Balestra", 1, 40, 3, 1, 3, 15, 1, Arrays.asList("Téléporte sur la case ciblée", "Recule de 2 case", "18 à 20 dommages Eau"), Arrays.asList("Téléporte sur la case ciblée", "Recule de 2 case", "21 à 23 dommages Eau")));
        add(RankData(27001, 27, "Balestra", 2, 107, 3, 1, 4, 15, 1, Arrays.asList("Téléporte sur la case ciblée", "Recule de 2 case", "23 à 25 dommages Eau"), Arrays.asList("Téléporte sur la case ciblée", "Recule de 2 case", "27 à 30 dommages Eau")));
        add(RankData(27001, 27, "Balestra", 3, 174, 3, 1, 5, 15, 1, Arrays.asList("Téléporte sur la case ciblée", "Recule de 2 case", "28 à 31 dommages Eau"), Arrays.asList("Téléporte sur la case ciblée", "Recule de 2 case", "34 à 37 dommages Eau")));
        add(RankData(27039, 27, "Talon d'Argile", 1, 45, 2, 1, 4, 5, 2, Arrays.asList("Rappelle la Lance Immortelle", "Avance de 3 case", "8 à 10 dommages Terre"), Arrays.asList("Rappelle la Lance Immortelle", "Avance de 3 case", "11 à 13 dommages Terre")));
        add(RankData(27039, 27, "Talon d'Argile", 2, 112, 2, 1, 4, 5, 2, Arrays.asList("Rappelle la Lance Immortelle", "Avance de 3 case", "11 à 13 dommages Terre"), Arrays.asList("Rappelle la Lance Immortelle", "Avance de 3 case", "14 à 16 dommages Terre")));
        add(RankData(27039, 27, "Talon d'Argile", 3, 179, 2, 1, 4, 5, 2, Arrays.asList("Rappelle la Lance Immortelle", "Avance de 3 case", "14 à 16 dommages Terre"), Arrays.asList("Rappelle la Lance Immortelle", "Avance de 3 case", "17 à 19 dommages Terre")));
        add(RankData(27020, 27, "Kyrja", 1, 50, 3, 2, 3, 25, 0, Arrays.asList("Rappelle la Lance Immortelle", "Téléporte sur la case ciblée", "18 à 20 vol du meilleur élément", "-10% Dommages finaux"), Arrays.asList("Rappelle la Lance Immortelle", "Téléporte sur la case ciblée", "21 à 24 vol du meilleur élément", "-10% Dommages finaux")));
        add(RankData(27020, 27, "Kyrja", 2, 117, 3, 2, 4, 25, 0, Arrays.asList("Rappelle la Lance Immortelle", "Téléporte sur la case ciblée", "24 à 27 vol du meilleur élément", "-10% Dommages finaux"), Arrays.asList("Rappelle la Lance Immortelle", "Téléporte sur la case ciblée", "29 à 33 vol du meilleur élément", "-10% Dommages finaux")));
        add(RankData(27020, 27, "Kyrja", 3, 184, 3, 2, 5, 25, 0, Arrays.asList("Rappelle la Lance Immortelle", "Téléporte sur la case ciblée", "28 à 32 vol du meilleur élément", "-10% Dommages finaux"), Arrays.asList("Rappelle la Lance Immortelle", "Téléporte sur la case ciblée", "34 à 38 vol du meilleur élément", "-10% Dommages finaux")));
        add(RankData(27028, 27, "Muspel", 1, 55, 4, 1, 63, 25, 0, Arrays.asList("Muspel : +8 dégâts de base", "18 à 21 dommages Feu", "Rappelle la Lance Immortelle"), Arrays.asList("Muspel : +8 dégâts de base", "22 à 25 dommages Feu", "Rappelle la Lance Immortelle")));
        add(RankData(27028, 27, "Muspel", 2, 122, 4, 1, 63, 25, 0, Arrays.asList("Muspel : +10 dégâts de base", "24 à 28 dommages Feu", "Rappelle la Lance Immortelle"), Arrays.asList("Muspel : +10 dégâts de base", "29 à 33 dommages Feu", "Rappelle la Lance Immortelle")));
        add(RankData(27028, 27, "Muspel", 3, 189, 4, 1, 63, 25, 0, Arrays.asList("Muspel : +12 dégâts de base", "28 à 32 dommages Feu", "Rappelle la Lance Immortelle"), Arrays.asList("Muspel : +12 dégâts de base", "34 à 38 dommages Feu", "Rappelle la Lance Immortelle")));
        add(RankData(27036, 27, "Prélude au Fer", 1, 60, 2, 0, 2, 0, 0, Arrays.asList("Durée des effets : -1", "100 Puissance"), Collections.emptyList()));
        add(RankData(27036, 27, "Prélude au Fer", 2, 127, 2, 0, 2, 0, 0, Arrays.asList("Durée des effets : -1", "150 Puissance"), Collections.emptyList()));
        add(RankData(27036, 27, "Prélude au Fer", 3, 194, 2, 0, 2, 0, 0, Arrays.asList("Durée des effets : -1", "200 Puissance"), Collections.emptyList()));
        add(RankData(27040, 27, "Terre du Milieu", 1, 65, 3, 0, 0, 15, 1, Arrays.asList("30 Puissance", "22 à 25 dommages Terre"), Arrays.asList("30 Puissance", "27 à 30 dommages Terre")));
        add(RankData(27040, 27, "Terre du Milieu", 2, 131, 3, 0, 0, 15, 1, Arrays.asList("40 Puissance", "27 à 30 dommages Terre"), Arrays.asList("40 Puissance", "32 à 36 dommages Terre")));
        add(RankData(27040, 27, "Terre du Milieu", 3, 198, 3, 0, 0, 15, 1, Arrays.asList("50 Puissance", "30 à 34 dommages Terre"), Arrays.asList("50 Puissance", "36 à 41 dommages Terre")));
        add(RankData(27003, 27, "Chevalerie", 1, 70, 2, 0, 0, 0, 0, Arrays.asList("Soin : 5% des PV max", "2 PM", "Rappelle la Lance Immortelle"), Collections.emptyList()));
        add(RankData(27003, 27, "Chevalerie", 2, 137, 2, 0, 0, 0, 0, Arrays.asList("Soin : 7% des PV max", "2 PM", "Rappelle la Lance Immortelle"), Collections.emptyList()));
        add(RankData(27019, 27, "Jormun", 1, 75, 3, 0, 8, 15, 1, Arrays.asList("24 à 27 dommages Eau", "21 à 24 dommages Eau", "Rappelle la Lance Immortelle"), Arrays.asList("29 à 33 dommages Eau", "25 à 29 dommages Eau", "Rappelle la Lance Immortelle")));
        add(RankData(27019, 27, "Jormun", 2, 142, 3, 0, 9, 15, 1, Arrays.asList("30 à 34 dommages Eau", "26 à 30 dommages Eau", "Rappelle la Lance Immortelle"), Arrays.asList("36 à 41 dommages Eau", "31 à 36 dommages Eau", "Rappelle la Lance Immortelle")));
        add(RankData(27035, 27, "Poinçon", 1, 80, 2, 0, 3, 0, 0, Arrays.asList("Rappelle la Lance Immortelle", "Invoque la Lance Immortelle", "État 6023", "100 Tacle", "100% Vitalité", "État 97"), Collections.emptyList()));
        add(RankData(27035, 27, "Poinçon", 2, 147, 2, 0, 4, 0, 0, Arrays.asList("Rappelle la Lance Immortelle", "Invoque la Lance Immortelle", "État 6023", "100 Tacle", "100% Vitalité", "État 97"), Collections.emptyList()));
        add(RankData(27029, 27, "Noa", 1, 85, 4, 0, 6, 25, 0, Arrays.asList("19 à 21 dommages Air", "État 3929", "21 à 23 dommages Air"), Arrays.asList("22 à 25 dommages Air", "État 3929", "25 à 28 dommages Air")));
        add(RankData(27029, 27, "Noa", 2, 152, 4, 0, 6, 25, 0, Arrays.asList("23 à 26 dommages Air", "État 6990", "26 à 29 dommages Air"), Arrays.asList("28 à 31 dommages Air", "État 6990", "31 à 35 dommages Air")));
        add(RankData(27006, 27, "Éclipse", 1, 90, 5, 0, 8, 25, 0, Arrays.asList("Rappelle la Lance Immortelle", "État 6993", "Bouclier : 200% du niveau", "-6 Portée", "Croissant de Mani", "Disque de Sigel"), Arrays.asList("Rappelle la Lance Immortelle", "État 6993", "Bouclier : 200% du niveau", "-6 Portée", "Croissant de Mani", "Disque de Sigel")));
        add(RankData(27006, 27, "Éclipse", 2, 157, 5, 0, 10, 25, 0, Arrays.asList("Rappelle la Lance Immortelle", "État 6994", "Bouclier : 200% du niveau", "-6 Portée", "Croissant de Mani", "Disque de Sigel"), Arrays.asList("Rappelle la Lance Immortelle", "État 6994", "Bouclier : 200% du niveau", "-6 Portée", "Croissant de Mani", "Disque de Sigel")));
    }

    private fun add(data: RankData) {
        var grades: MutableMap<Int, RankData>? = RANKS[data.alias]
        if (grades == null) {
            grades = LinkedHashMap()
            RANKS[data.alias] = grades
            CLASS_BY_ALIAS[data.alias] = data.classId
            NAME_BY_ALIAS[data.alias] = data.spellName
        }
        if (grades.put(data.grade, data) != null) {
            throw IllegalStateException("Grade Portal dupliqué pour l'alias " + data.alias + " rang " + data.grade + ".")
        }
    }

    private fun validate() {
        if (RANKS.size != EXPECTED_SPELLS) {
            throw IllegalStateException("Catalogue Portal runtime invalide : " + RANKS.size + " sorts au lieu de " + EXPECTED_SPELLS + ".")
        }
        var grades = 0
        val classes = LinkedHashSet<Int>()
        for (spell in RANKS.entries) {
            val classId = CLASS_BY_ALIAS[spell.key]
            if (classId != null) classes.add(classId)
            var expected = 1
            for (grade in spell.value.keys) {
                if (grade != expected) {
                    throw IllegalStateException("Grades Portal non contigus pour l'alias " + spell.key + ".")
                }
                expected++
                grades++
            }
            val count = spell.value.size
            if (count != 2 && count != 3) {
                throw IllegalStateException("Nombre de grades Portal inattendu pour l'alias " + spell.key + " : " + count + ".")
            }
        }
        if (grades != EXPECTED_GRADES) {
            throw IllegalStateException("Catalogue Portal runtime invalide : " + grades + " grades au lieu de " + EXPECTED_GRADES + ".")
        }
        if (classes.size != EXPECTED_CLASSES) {
            throw IllegalStateException("Catalogue Portal runtime invalide : " + classes.size + " classes au lieu de " + EXPECTED_CLASSES + ".")
        }
    }

    @JvmStatic
    fun isPortalAlias(alias: Int): Boolean {
        return RANKS.containsKey(alias)
    }

    @JvmStatic
    fun classId(alias: Int): Int {
        val value = CLASS_BY_ALIAS[alias]
        return value ?: -1
    }

    @JvmStatic
    fun spellName(alias: Int): String? {
        return NAME_BY_ALIAS[alias]
    }

    @JvmStatic
    fun rank(alias: Int, grade: Int): RankData? {
        val grades = RANKS[alias]
        if (grades == null || grades.isEmpty()) return uncheckedCast(null)
        // Un grado ausente de Portal queda ausente : ningún tercero grado no es extrapolé a salir del último rango physique.
        return uncheckedCast(grades[grade])
    }

    @Suppress("UNCHECKED_CAST")
    private fun <T> uncheckedCast(v: Any?): T = v as T

    @JvmStatic
    fun aliases(): Set<Int> {
        return Collections.unmodifiableSet(RANKS.keys)
    }

    @JvmStatic
    fun spellCount(): Int {
        return RANKS.size
    }

    @JvmStatic
    fun gradeCount(): Int {
        var count = 0
        for (grades in RANKS.values) count += grades.size
        return count
    }

    @JvmStatic
    fun gradesPerClass(): Map<Int, Int> {
        val result = LinkedHashMap<Int, Int>()
        for (entry in RANKS.entries) {
            val classId = classId(entry.key)
            val count = result[classId]
            result[classId] = (count ?: 0) + entry.value.size
        }
        return result
    }

    class RankData internal constructor(@JvmField val alias: Int, @JvmField val classId: Int, @JvmField val spellName: String,
                                        @JvmField val grade: Int, @JvmField val unlockLevel: Int, @JvmField val apCost: Int,
                                        @JvmField val rangeMin: Int, @JvmField val rangeMax: Int, @JvmField val criticalRate: Int,
                                        @JvmField val castsPerTurn: Int, normalEffects: List<String>, criticalEffects: List<String>) {
        @JvmField
        val normalEffects: List<String> = Collections.unmodifiableList(ArrayList(normalEffects))

        @JvmField
        val criticalEffects: List<String> = Collections.unmodifiableList(ArrayList(criticalEffects))

        fun effects(critical: Boolean): List<String> {
            if (critical && criticalEffects.isNotEmpty()) return criticalEffects
            return normalEffects
        }
    }
}
