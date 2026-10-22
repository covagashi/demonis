package area.map;

import java.io.BufferedReader;
import java.io.BufferedWriter;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.PrintWriter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.TreeSet;

/**
 * Arnés de referencia del sprint 17 (T3b): métodos puros del servidor Demonis 1.8.102 copiados de
 * `Demonis/02-game/src` (solo lectura) con el mínimo de andamiaje para ejecutarlos sin `World`,
 * `GameMap` ni `Fighter` reales. El cuerpo de cada método es el del Java original, con la cita de
 * fichero y líneas; lo que cambia se marca con «CAMBIO».
 *
 * Va en el paquete `area.map` para leer `ModernTerrainData` (paquete privado), que NO se copia:
 * `tools/rules-ref/generate.ts` compila este fichero junto con el original
 * `../Demonis/02-game/src/area/map/ModernTerrainData.java`.
 *
 * Entrada por stdin, una orden por línea; salida por stdout, una línea por orden:
 *   M id fecha w h mapData   mapa de pelea (copia de `GameMap.getMapCopy`) -> "ok <admitido 0|1>"
 *   L from to occ,occ,...     `checkView` con luchadores visibles en `occ` -> "T|F|N celda..."
 *                              (N = NullPointerException en el Java; la traza llega hasta la celda)
 *   Z zona centro lanzador    `getCellListFromAreaString` -> "R id|n ..." (n = null) o "N"
 *   H                         altura (`Double.toString` del `Float`) y caminable moderno de pelea
 *                              (1, 0 o - si no hay terreno moderno) de cada celda del mapa actual
 *   D                         por cada mapa de `ModernTerrainData`: "id revisión hash", con
 *                              `Arrays.hashCode` de los enteros (suelo, flags) de sus 595 celdas
 */
public final class RulesRef {
    private RulesRef() { }

    // ---- Andamiaje -----------------------------------------------------------------------------

    static final char[] HASH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_".toCharArray();

    /** `CryptManager.getIntByHashedValue` (`common/CryptManager.java`). */
    static int getIntByHashedValue(char c) {
        for (int a = 0; a < HASH.length; a++) if (HASH[a] == c) return a;
        return -1;
    }

    static final List<Integer> TRACE = new ArrayList<>();

    /** `GameCase.Coord` (`area/map/GameCase.java`). */
    static final class Coord {
        int x, y, z;
        Coord(int x, int y) { this.x = x; this.y = y; this.z = 0; }
    }

    /** Lo único que la LdV mira de un `Fighter`: si está oculto. */
    static final class Fighter {
        boolean hide;
        boolean isHide() { return hide; }
    }

    /** `GameMap` mínimo: id, fecha, ancho, alto y celdas. */
    static final class Map {
        int id; String date; byte w, h;
        final List<Cell> cases = new ArrayList<>();
        int getId() { return id; }
        String getDate() { return date; }
        byte getW() { return w; }
        byte getH() { return h; }
        /** `GameMap.getCase` (`area/map/GameMap.java:670-675`). */
        Cell getCase(int id) {
            for (Cell gameCase : this.cases) if (gameCase.getId() == (id)) return gameCase;
            return null;
        }
    }

    /** `GameCase` reducido a lo que usan la LdV y las zonas. */
    static final class Cell {
        int id; boolean loS; Boolean activate; Byte level, slope; Float height;
        Boolean modernFightWalkable;
        ArrayList<Fighter> fighters;

        /** Constructor de `GameCase` (`area/map/GameCase.java:59-97`), solo altura y terreno moderno. */
        Cell(Map map, int id, boolean loS, Byte level, Byte slope, Boolean activate) {
            this.id = id; this.loS = loS; this.level = level; this.slope = slope; this.activate = activate;
            float a = 0F;
            if ((int) slope == 1) {
                a = 0F;
            } else {
                a = 0.5f;
            }
            int b = level - 7;
            height = a + b;
            TerrainCell terrain = terrainCell(map, id);
            if (terrain != null) {
                modernFightWalkable = terrain.fight;
                // CAMBIO: `this.walkable = ...` se omite (la LdV y las zonas no lo usan).
                this.height = terrain.floor * 27f / 860f;
            }
        }
        int getId() { return id; }
        Float getHeight() { return height; }
        boolean isLoS() { return loS; }
        Boolean isActivate() { return activate; }

        /** `GameCase.blockLoS` (`area/map/GameCase.java:153-161`). */
        boolean blockLoS() {
            if (this.fighters == null)
                return this.loS;
            boolean hide = true;
            for (Fighter fighter : this.fighters)
                if (!fighter.isHide())
                    hide = false;
            return this.loS && hide;
        }

        /** `GameCase.isEmpty` (`area/map/GameCase.java:269-278`). */
        Fighter isEmpty() {
            if (this.fighters != null) {
                for (Fighter fighter : this.fighters) {
                    if (fighter != null && !fighter.isHide()) return fighter;
                }
            }
            return null;
        }
    }

    // ---- Terreno moderno (`area/map/ModernTerrainCells.java:6-22`) -----------------------------

    static final class TerrainCell {
        final int floor;
        final boolean roleplay, fight;
        TerrainCell(int floor, boolean roleplay, boolean fight) {
            this.floor = floor; this.roleplay = roleplay; this.fight = fight;
        }
    }

    /** `ModernTerrainCells.admits` (`ModernTerrainCells.java:13-16`). */
    static boolean admits(Map map) {
        return map != null && map.getW() == 15 && map.getH() == 21
            && ModernTerrainData.REVISION.getOrDefault((int) map.getId(), "").equals(map.getDate()) && ModernTerrainData.DATA.containsKey((int) map.getId());
    }

    /** `ModernTerrainCells.cell` (`ModernTerrainCells.java:17-22`). */
    static TerrainCell terrainCell(Map map, int id) {
        if (!admits(map) || id < 0 || id >= 595) return null;
        String encoded = ModernTerrainData.DATA.get((int) map.getId());
        int floor = encoded.charAt(id * 2) - 2048, flags = encoded.charAt(id * 2 + 1) - 256;
        return new TerrainCell(floor, (flags & 1) != 0, (flags & 2) != 0);
    }

    /** `CryptManager.decompileMapData` (`common/CryptManager.java:78-118`), solo los campos usados. */
    static Map decompile(int id, String date, int w, int h, String data) {
        Map map = new Map();
        map.id = id; map.date = date; map.w = (byte) w; map.h = (byte) h;
        for (int f = 0; f < data.length(); f += 10) {
            String mapData = data.substring(f, f + 10);
            List<Byte> cellInfos = new ArrayList<>();
            for (int i = 0; i < mapData.length(); i++)
                cellInfos.add((byte) getIntByHashedValue(mapData.charAt(i)));
            boolean los = (cellInfos.get(0) & 1) != 0;
            Byte level = Byte.parseByte(String.valueOf(cellInfos.get(1) & 15));
            Byte slope = Byte.parseByte(String.valueOf((cellInfos.get(4) & 60) >> 2));
            boolean activo = ((cellInfos.get(0) & 32) >> 5) != 0;
            map.cases.add(new Cell(map, (short) (f / 10), los, level, slope, activo));
        }
        return map;
    }

    // ---- Línea de visión -----------------------------------------------------------------------

    /** `GameCase.getCaseCoordonnee` (`area/map/GameCase.java:238-249`). */
    public static Coord getCaseCoordonnee(Map mapHandler, int cellID) {
        int mapWidth = mapHandler.getW();

        int row = (int) Math.floor(cellID / (mapWidth * 2 - 1));
        int column = cellID - row * (mapWidth * 2 - 1);
        int adjustedColumn = column % mapWidth;

        int y = row - adjustedColumn;
        int x = (cellID - (mapWidth - 1) * y) / mapWidth;

        Coord coordinates = new Coord(x, y);
        return coordinates;
    }

    /** `PathFinding.checkView` (`common/PathFinding.java:2563-2629`). */
    public static boolean checkView(Map mapHandler, int cellId1, int cellId2) {
        Coord startCoord = getCaseCoordonnee(mapHandler, cellId1);
        Coord endCoord = getCaseCoordonnee(mapHandler, cellId2);
        Cell startCellData = mapHandler.getCase(cellId1);
        Cell endCellData = mapHandler.getCase(cellId2);
        double startHeightModifier = (startCellData.isLoS()) ? 1.5 : 0;
        double endHeightModifier = (endCellData.isLoS()) ? 1.5 : 0;
        startHeightModifier += startCellData.blockLoS() ? 1.5 : 0;
        endHeightModifier += endCellData.blockLoS() ? 1.5 : 0;
        startCoord.z = (int) (startCellData.getHeight() + startHeightModifier);
        endCoord.z = (int) (endCellData.getHeight() + endHeightModifier);
        double heightDifference = endCoord.z - startCoord.z;
        int maxDistance = Math.max(Math.abs(startCoord.y - endCoord.y), Math.abs(startCoord.x - endCoord.x));
        double slope = (double) (startCoord.y - endCoord.y) / (startCoord.x - endCoord.x);
        double intercept = startCoord.y - slope * startCoord.x;
        int xDirection = (endCoord.x - startCoord.x >= 0) ? 1 : -1;
        int yDirection = (endCoord.y - startCoord.y >= 0) ? 1 : -1;
        double currentY = startCoord.y;
        double currentX = startCoord.x;
        int endX = endCoord.x * xDirection;
        int endY = endCoord.y * yDirection;
        double currentXWithOffset = startCoord.x + 0.5 * xDirection;
        while (currentXWithOffset * xDirection <= endX) {
            double currentYOnSlope = slope * currentXWithOffset + intercept;
            double roundUpY;
            double roundDownY;
            if (yDirection > 0) {
                roundUpY = Math.round(currentYOnSlope);
                roundDownY = Math.ceil(currentYOnSlope - 0.5);
            } else {
                roundUpY = Math.ceil(currentYOnSlope - 0.5);
                roundDownY = Math.round(currentYOnSlope);
            }
            double currentYToCheck = currentY;
            while (currentYToCheck * yDirection <= roundDownY * yDirection) {
                if (!checkCellView(mapHandler, currentXWithOffset - ((double) xDirection / 2.0), currentYToCheck, false, startCoord, endCoord, heightDifference, maxDistance)) {
                    return false;
                }
                currentYToCheck += yDirection;
            }
            currentY = roundUpY;
            currentXWithOffset += xDirection;
        }
        double currentYToCheck = currentY;
        while (currentYToCheck * yDirection <= endCoord.y * yDirection) {
            if (!checkCellView(mapHandler, currentXWithOffset - (0.5 * (double) xDirection), currentYToCheck, false, startCoord, endCoord, heightDifference, maxDistance)) {
                return false;
            }
            currentYToCheck += yDirection;
        }
        if (!checkCellView(mapHandler, currentXWithOffset - (0.5 * (double) xDirection), (currentYToCheck - (double) yDirection), true, startCoord, endCoord, heightDifference, maxDistance)) {
            return false;
        }
        return true;
    }

    /** `PathFinding.getCaseByPos` (`common/PathFinding.java:2631-2634`). */
    public static int getCaseByPos(Map mapHandler, int x, int y) {
        int width = mapHandler.getW();
        return x * width + y * (width - 1);
    }

    /** `PathFinding.checkCellView` (`common/PathFinding.java:2637-2666`). CAMBIO: anota la celda en `TRACE`. */
    public static boolean checkCellView(Map mapHandler, double x, double y, boolean hasSpriteOnId, Coord startCoord, Coord endCoord, double heightDifference, int maxDistance) {
        int cellNum = getCaseByPos(mapHandler, (int) x, (int) y);
        TRACE.add(cellNum);
        Cell cellData = mapHandler.getCase(cellNum);
        int maxCoordDifference = Math.max(Math.abs(startCoord.y - (int) y), Math.abs(startCoord.x - (int) x));
        double coordRatio = 0;
        try {
            if (maxDistance != 0 && heightDifference != 0) {
                coordRatio = (maxCoordDifference / (double) maxDistance * heightDifference) + startCoord.z;
            } else
                coordRatio = startCoord.z;
        } catch (Exception ignored) {
            coordRatio = 0;
        }
        double cellHeight = cellData.getHeight();

        boolean isBlocked = !(cellData.isEmpty() == null || (maxCoordDifference == 0 || (hasSpriteOnId || endCoord.x == (int) x && endCoord.y == (int) y)));
        if (cellData.isLoS() && cellData.isActivate() && (cellHeight <= coordRatio && !isBlocked)) {
            return true;
        }

        if (hasSpriteOnId) {
            return true;
        }

        return false;
    }

    // ---- Zonas ---------------------------------------------------------------------------------

    /** `PathFinding.isValidCoordinate` (`common/PathFinding.java:126-136`). */
    public static boolean isValidCoordinate(Map map, int X, int Y) {
        int diff = Math.abs(map.getH() - map.getW());
        int maxrange = map.getH() + map.getW();
        if ((X + Y) >= 0 && ((X + Math.abs(Y)) <= (maxrange)) && Y <= X && Y > (-map.getW()) && Y < map.getH()) {
            if (Y <= 0 && (X + Math.abs(Y)) > (maxrange - (diff * 2))) {
                return false;
            }
            return true;
        }
        return false;
    }

    /** `PathFinding.drawCircleBorder` (`common/PathFinding.java:140-212`). */
    public static List<Cell> drawCircleBorder(int rayonduCercle, int cellIDstart, Map map) {
        List<Cell> CircleBorderCase = new ArrayList<>();
        if (rayonduCercle == 0) {
            CircleBorderCase.add(map.getCase(cellIDstart));
            return CircleBorderCase;
        }
        if (rayonduCercle < map.getH() + map.getW()) {
            Coord coord = getCaseCoordonnee(map, cellIDstart);
            int XcircleStart = coord.x - rayonduCercle;
            int YcircleStart = coord.y;
            for (int i = 0; i < rayonduCercle; i++) {
                XcircleStart += 1;
                YcircleStart -= 1;
                if (isValidCoordinate(map, XcircleStart, YcircleStart)) {
                    Cell CaseToAdd = map.getCase(getCaseByPos(map, XcircleStart, YcircleStart));
                    if (CaseToAdd != null) CircleBorderCase.add(CaseToAdd);
                }
            }
            for (int i = 0; i < rayonduCercle; i++) {
                XcircleStart += 1;
                YcircleStart += 1;
                if (isValidCoordinate(map, XcircleStart, YcircleStart)) {
                    Cell CaseToAdd = map.getCase(getCaseByPos(map, XcircleStart, YcircleStart));
                    if (CaseToAdd != null) CircleBorderCase.add(CaseToAdd);
                }
            }
            for (int i = 0; i < rayonduCercle; i++) {
                XcircleStart -= 1;
                YcircleStart += 1;
                if (isValidCoordinate(map, XcircleStart, YcircleStart)) {
                    Cell CaseToAdd = map.getCase(getCaseByPos(map, XcircleStart, YcircleStart));
                    if (CaseToAdd != null) CircleBorderCase.add(CaseToAdd);
                }
            }
            for (int i = 0; i < rayonduCercle; i++) {
                XcircleStart -= 1;
                YcircleStart -= 1;
                if (isValidCoordinate(map, XcircleStart, YcircleStart)) {
                    Cell CaseToAdd = map.getCase(getCaseByPos(map, XcircleStart, YcircleStart));
                    if (CaseToAdd != null) CircleBorderCase.add(CaseToAdd);
                }
            }
        }
        return CircleBorderCase;
    }

    /** `PathFinding.GetCaseIDFromDirrection` (`common/PathFinding.java:706-729`). */
    public static int GetCaseIDFromDirrection(int CaseID, char Direction, Map map, boolean Combat) {
        if (map == null)
            return -1;
        switch (Direction) {
            case 'a': return Combat ? -1 : CaseID + 1;
            case 'b': return CaseID + map.getW();
            case 'c': return Combat ? -1 : CaseID + (map.getW() * 2 - 1);
            case 'd': return CaseID + (map.getW() - 1);
            case 'e': return Combat ? -1 : CaseID - 1;
            case 'f': return CaseID - map.getW();
            case 'g': return Combat ? -1 : CaseID - (map.getW() * 2 - 1);
            case 'h': return CaseID - map.getW() + 1;
        }
        return -1;
    }

    /** `PathFinding.getDirBetweenTwoCase` (`common/PathFinding.java:2004-2026`). */
    public static char getDirBetweenTwoCase(int cell1ID, int cell2ID, Map map, boolean Combat) {
        ArrayList<Character> dirs = new ArrayList<Character>();
        dirs.add('b'); dirs.add('d'); dirs.add('f'); dirs.add('h');
        if (!Combat) { dirs.add('a'); dirs.add('b'); dirs.add('c'); dirs.add('d'); }
        for (char c : dirs) {
            int cell = cell1ID;
            for (int i = 0; i <= 64; i++) {
                if (GetCaseIDFromDirrection(cell, c, map, Combat) == cell2ID) return c;
                cell = GetCaseIDFromDirrection(cell, c, map, Combat);
            }
        }
        return 0;
    }

    /** `PathFinding.getCoordByDir` (`common/PathFinding.java:2027-2037`). */
    public static byte[] getCoordByDir(final char c) {
        byte[][] f = { { 1, -1 }, { 1, 0 }, { 1, 1 }, { 0, 1 }, { -1, 1 }, { -1, 0 }, { -1, -1 }, { 0, -1 } };
        byte i = 0;
        char[] allDirs = { 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h' };
        for (char a : allDirs) {
            if (c == a) return f[i];
            i++;
        }
        return null;
    }

    /** `PathFinding.getCellXCoord` / `getCellYCoord` (`common/PathFinding.java:2279-2292`), usados por `casesByLines`. */
    public static int getCellXCoord(Map map, int cellID) {
        if (map == null)
            return 0;
        int w = map.getW();
        return ((cellID - (w - 1) * getCellYCoord(map, cellID)) / w);
    }

    public static int getCellYCoord(Map map, int cellID) {
        int w = map.getW();
        int loc5 = cellID / ((w * 2) - 1);
        int loc6 = cellID - loc5 * ((w * 2) - 1);
        int loc7 = loc6 % w;
        return (loc5 - loc7);
    }

    /** `PathFinding.casesByLines` (`common/PathFinding.java:2039-2057`). */
    private static ArrayList<Short> casesByLines(final Cell caseI, final Map mapI, final int distance, char dir) {
        ArrayList<Short> allCases = new ArrayList<Short>();
        if (dir == 0) return allCases;
        int x = getCellXCoord(mapI, caseI.getId()), y = getCellYCoord(mapI, caseI.getId());
        byte[] b = getCoordByDir(dir);
        for (int x2 = distance; x2 >= 0; x2--) {
            int CellId = getCaseByPos(mapI, (x + (b[0] * x2)), (y + (b[1] * x2)));
            Cell cell = mapI.getCase(CellId);
            if (cell != null) {
                if (!allCases.contains(cell.getId())) allCases.add((short) cell.getId());
            }
        }
        return allCases;
    }

    /** `PathFinding.correctDir` (`common/PathFinding.java:2202-2238`). */
    private static char correctDir(char dir) {
        switch (dir) {
            case 'h' - 8: return 'h'; case 'g' - 8: return 'g'; case 'f' - 8: return 'f'; case 'e' - 8: return 'e';
            case 'd' - 8: return 'd'; case 'c' - 8: return 'c'; case 'b' - 8: return 'b'; case 'a' - 8: return 'a';
            case 'h' + 8: return 'h'; case 'g' + 8: return 'g'; case 'f' + 8: return 'f'; case 'e' + 8: return 'e';
            case 'd' + 8: return 'd'; case 'c' + 8: return 'c'; case 'b' + 8: return 'b'; case 'a' + 8: return 'a';
        }
        return dir;
    }

    /** `PathFinding.casesByDistances` (`common/PathFinding.java:2256-2277`). */
    public static ArrayList<Short> casesByDistances(final Cell caseI, final Map mapI, final int distance) {
        ArrayList<Short> allCases = new ArrayList<Short>();
        Coord coord = getCaseCoordonnee(mapI, caseI.getId());
        int x = coord.x, y = coord.y;
        byte[][] f = { { 1, 1 }, { 1, -1 }, { -1, 1 }, { -1, -1 } };
        for (int x2 = 0; x2 <= distance; x2++) {
            int y2 = distance - x2;
            for (byte[] b : f) {
                int CellId = getCaseByPos(mapI, (x + (b[0] * x2)), (y + (b[1] * y2)));
                Cell cell = mapI.getCase(CellId);
                if (cell != null) {
                    if (!allCases.contains(cell.getId())) allCases.add((short) cell.getId());
                }
            }
        }
        return allCases;
    }

    /**
     * `PathFinding.getCellListFromAreaString` (`common/PathFinding.java:2059-2200`) para `C X D O T L P`.
     * CAMBIO: `A`, `R` y las formas desconocidas lanzan (el cliente no las predice).
     */
    public static ArrayList<Cell> getCellListFromAreaString(Map map, int cellID, int castCellID, String zoneStr) {
        ArrayList<Cell> cases = new ArrayList<Cell>();
        if (map.getCase(cellID) == null)
            return cases;
        int taille = getIntByHashedValue(zoneStr.charAt(1));
        switch (zoneStr.charAt(0)) {
            case 'C': {
                int i = 0;
                while (i <= taille) {
                    cases.addAll(drawCircleBorder(i, cellID, map));
                    i += 1;
                }
                break;
            }
            case 'X': {
                cases.add(map.getCase(cellID));
                char[] dirs = {'b', 'd', 'f', 'h'};
                for (char d : dirs) {
                    int cID = cellID;
                    for (int a = 0; a < taille; a++) {
                        cases.add(map.getCase(GetCaseIDFromDirrection(cID, d, map, true)));
                        cID = GetCaseIDFromDirrection(cID, d, map, true);
                    }
                }
                break;
            }
            case 'D': {
                int pair = taille % 2 == 0 ? 0 : 1;
                while (pair < taille) {
                    cases.addAll(drawCircleBorder(pair, cellID, map));
                    pair += 2;
                }
                break;
            }
            case 'O':
                cases.add(map.getCase(cellID));
                for (final short celda2 : casesByDistances(map.getCase(cellID), map, taille)) {
                    Cell celda = map.getCase(celda2);
                    if (!cases.contains(celda)) {
                        cases.add(celda);
                    }
                }
                break;
            case 'T': {
                cases.add(map.getCase(cellID));
                final char dir2 = getDirBetweenTwoCase((short) castCellID, (short) cellID, map, true);
                for (final short caseII : casesByLines(map.getCase(cellID), map, taille, correctDir((char) (dir2 - 2)))) {
                    Cell caseI = map.getCase(caseII);
                    if (!cases.contains(caseI)) {
                        cases.add(caseI);
                    }
                }
                for (final short celda2 : casesByLines(map.getCase(cellID), map, taille, correctDir((char) (dir2 + 2)))) {
                    Cell caseI = map.getCase(celda2);
                    if (!cases.contains(caseI)) {
                        cases.add(caseI);
                    }
                }
                if (!cases.contains(map.getCase(cellID))) {
                    cases.add(map.getCase(cellID));
                }
                break;
            }
            case 'L': {
                cases.add(map.getCase(cellID));
                char dir = getDirBetweenTwoCase(castCellID, cellID, map, true);
                for (int a = 0; a < taille; a++) {
                    cases.add(map.getCase(GetCaseIDFromDirrection(cellID, dir, map, true)));
                    cellID = GetCaseIDFromDirrection(cellID, dir, map, true);
                }
                break;
            }
            case 'P':
                cases.add(map.getCase(cellID));
                break;
            default:
                throw new IllegalArgumentException("forma no cubierta: " + zoneStr);
        }
        return cases;
    }

    // ---- Órdenes -------------------------------------------------------------------------------

    public static void main(String[] args) throws Exception {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in, "UTF-8"), 1 << 20);
        PrintWriter out = new PrintWriter(new BufferedWriter(new OutputStreamWriter(System.out, "UTF-8"), 1 << 20));
        Map map = null;
        String line;
        while ((line = in.readLine()) != null) {
            if (line.isEmpty()) continue;
            String[] p = line.split(" ", -1);
            switch (p[0]) {
                case "M": {
                    map = decompile(Integer.parseInt(p[1]), p[2], Integer.parseInt(p[3]), Integer.parseInt(p[4]), p[5]);
                    out.println("ok " + (admits(map) ? 1 : 0));
                    break;
                }
                case "L": {
                    int from = Integer.parseInt(p[1]), to = Integer.parseInt(p[2]);
                    for (Cell g : map.cases) g.fighters = null;
                    if (p.length > 3 && !p[3].isEmpty()) {
                        for (String s : p[3].split(",")) {
                            Cell g = map.getCase(Integer.parseInt(s));
                            if (g == null) continue;
                            if (g.fighters == null) g.fighters = new ArrayList<>();
                            g.fighters.add(new Fighter());
                        }
                    }
                    TRACE.clear();
                    String r;
                    try {
                        r = checkView(map, from, to) ? "T" : "F";
                    } catch (NullPointerException e) {
                        r = "N";
                    }
                    StringBuilder sb = new StringBuilder(r);
                    for (int c : TRACE) sb.append(' ').append(c);
                    out.println(sb);
                    break;
                }
                case "Z": {
                    String r;
                    try {
                        ArrayList<Cell> l = getCellListFromAreaString(map, Integer.parseInt(p[2]), Integer.parseInt(p[3]), p[1]);
                        StringBuilder sb = new StringBuilder("R");
                        for (Cell g : l) sb.append(' ').append(g == null ? "n" : String.valueOf(g.getId()));
                        r = sb.toString();
                    } catch (NullPointerException e) {
                        r = "N";
                    }
                    out.println(r);
                    break;
                }
                case "H": {
                    StringBuilder sb = new StringBuilder("H");
                    for (Cell g : map.cases) {
                        sb.append(' ').append(Double.toString((double) g.getHeight())).append(':')
                            .append(g.modernFightWalkable == null ? "-" : (g.modernFightWalkable ? "1" : "0"));
                    }
                    out.println(sb);
                    break;
                }
                case "D": {
                    for (int id : new TreeSet<>(ModernTerrainData.DATA.keySet())) {
                        String encoded = ModernTerrainData.DATA.get(id);
                        int[] v = new int[encoded.length()];
                        for (int i = 0; i < encoded.length(); i += 2) {
                            v[i] = encoded.charAt(i) - 2048;
                            v[i + 1] = encoded.charAt(i + 1) - 256;
                        }
                        out.println(id + " " + ModernTerrainData.REVISION.get(id) + " " + Arrays.hashCode(v));
                    }
                    out.println("end");
                    break;
                }
                default:
                    throw new IllegalArgumentException("orden desconocida: " + p[0]);
            }
        }
        out.flush();
    }
}
