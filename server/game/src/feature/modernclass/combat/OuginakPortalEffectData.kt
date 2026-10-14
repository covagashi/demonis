package feature.modernclass.combat
import java.util.*
/** Primary numbers with complementary masks/zonas/durations, never foreign persistent Ids. */
object OuginakPortalEffectData {
    private val DATA = HashMap<String, Array<Entry>>()
    init {
        put(26029,1,false,arrayOf(Entry(97,18,20,0,"A",'P',1,0,10,4,1),Entry(1163,90,90,1,"C",'P',1,0,10,4,1)));
        put(26029,1,true,arrayOf(Entry(97,22,24,0,"A",'P',1,0,10,4,1),Entry(1163,90,90,1,"C",'P',1,0,10,4,1)));
        put(26029,2,false,arrayOf(Entry(97,24,27,0,"A",'P',1,0,10,4,1),Entry(1163,90,90,1,"C",'P',1,0,10,4,1)));
        put(26029,2,true,arrayOf(Entry(97,29,32,0,"A",'P',1,0,10,4,1),Entry(1163,90,90,1,"C",'P',1,0,10,4,1)));
        put(26029,3,false,arrayOf(Entry(97,31,34,0,"A",'P',1,0,10,4,1),Entry(1163,90,90,1,"C",'P',1,0,10,4,1)));
        put(26029,3,true,arrayOf(Entry(97,37,41,0,"A",'P',1,0,10,4,1),Entry(1163,90,90,1,"C",'P',1,0,10,4,1)));
        put(26032,1,false,arrayOf(Entry(96,12,14,0,"a,A",'P',1,0,10,4,4),Entry(293,4,4,3,"C",'P',1,0,10,4,4)));
        put(26032,1,true,arrayOf(Entry(96,15,17,0,"a,A",'P',1,0,10,4,4),Entry(293,4,4,3,"C",'P',1,0,10,4,4)));
        put(26032,2,false,arrayOf(Entry(96,16,19,0,"a,A",'P',1,0,10,4,4),Entry(293,5,5,3,"C",'P',1,0,10,4,4)));
        put(26032,2,true,arrayOf(Entry(96,20,22,0,"a,A",'P',1,0,10,4,4),Entry(293,5,5,3,"C",'P',1,0,10,4,4)));
        put(26032,3,false,arrayOf(Entry(96,21,24,0,"a,A",'P',1,0,10,4,4),Entry(293,6,6,3,"C",'P',1,0,10,4,4)));
        put(26032,3,true,arrayOf(Entry(96,25,29,0,"a,A",'P',1,0,10,4,4),Entry(293,6,6,3,"C",'P',1,0,10,4,4)));
        put(26014,1,false,arrayOf(Entry(776,10,10,2,"a,A",'P',1,0,10,4,2),Entry(98,18,20,0,"a,A",'P',1,0,10,4,2)));
        put(26014,1,true,arrayOf(Entry(776,10,10,2,"a,A",'P',1,0,10,4,2),Entry(98,22,24,0,"a,A",'P',1,0,10,4,2)));
        put(26014,2,false,arrayOf(Entry(776,10,10,2,"a,A",'P',1,0,10,4,2),Entry(98,25,27,0,"a,A",'P',1,0,10,4,2)));
        put(26014,2,true,arrayOf(Entry(776,10,10,2,"a,A",'P',1,0,10,4,2),Entry(98,30,33,0,"a,A",'P',1,0,10,4,2)));
        put(26014,3,false,arrayOf(Entry(776,10,10,2,"a,A",'P',1,0,10,4,2),Entry(98,29,32,0,"a,A",'P',1,0,10,4,2)));
        put(26014,3,true,arrayOf(Entry(776,10,10,2,"a,A",'P',1,0,10,4,2),Entry(98,35,38,0,"a,A",'P',1,0,10,4,2)));
        put(26043,1,false,arrayOf(Entry(1042,5,5,0,"A,E516",'P',1,0,10,4,-1),Entry(99,19,21,0,"a,A",'P',1,0,10,4,-1)));
        put(26043,1,true,arrayOf(Entry(1042,5,5,0,"A,E516",'P',1,0,10,4,-1),Entry(99,22,25,0,"a,A",'P',1,0,10,4,-1)));
        put(26043,2,false,arrayOf(Entry(1042,5,5,0,"A,E516",'P',1,0,10,4,-1),Entry(99,25,28,0,"a,A",'P',1,0,10,4,-1)));
        put(26043,2,true,arrayOf(Entry(1042,5,5,0,"A,E516",'P',1,0,10,4,-1),Entry(99,30,34,0,"a,A",'P',1,0,10,4,-1)));
        put(26043,3,false,arrayOf(Entry(1042,5,5,0,"A,E516",'P',1,0,10,4,-1),Entry(99,31,35,0,"a,A",'P',1,0,10,4,-1)));
        put(26043,3,true,arrayOf(Entry(1042,5,5,0,"A,E516",'P',1,0,10,4,-1),Entry(99,37,42,0,"a,A",'P',1,0,10,4,-1)));
        put(26016,1,false,arrayOf(Entry(1042,3,3,0,"a",'P',1,0,10,4,-1),Entry(6,3,3,0,"A",'P',1,0,10,4,-1)));
        put(26016,1,true,arrayOf(Entry(1042,3,3,0,"a",'P',1,0,10,4,-1),Entry(6,3,3,0,"A",'P',1,0,10,4,-1)));
        put(26016,2,false,arrayOf(Entry(1042,4,4,0,"a",'P',1,0,10,4,-1),Entry(6,4,4,0,"A",'P',1,0,10,4,-1)));
        put(26016,2,true,arrayOf(Entry(1042,4,4,0,"a",'P',1,0,10,4,-1),Entry(6,4,4,0,"A",'P',1,0,10,4,-1)));
        put(26016,3,false,arrayOf(Entry(1042,5,5,0,"a",'P',1,0,10,4,-1),Entry(6,5,5,0,"A",'P',1,0,10,4,-1)));
        put(26016,3,true,arrayOf(Entry(1042,5,5,0,"a",'P',1,0,10,4,-1),Entry(6,5,5,0,"A",'P',1,0,10,4,-1)));
        put(26005,1,false,arrayOf(Entry(2803,10,10,1,"C,a",'X',1,0,0,4,1),Entry(97,18,20,0,"A",'X',1,0,0,4,1)));
        put(26005,1,true,arrayOf(Entry(2803,10,10,1,"C,a",'X',1,0,0,4,1),Entry(97,21,23,0,"A",'X',1,0,0,4,1)));
        put(26005,2,false,arrayOf(Entry(2803,10,10,1,"C,a",'X',1,0,0,4,1),Entry(97,23,25,0,"A",'X',1,0,0,4,1)));
        put(26005,2,true,arrayOf(Entry(2803,10,10,1,"C,a",'X',1,0,0,4,1),Entry(97,27,30,0,"A",'X',1,0,0,4,1)));
        put(26005,3,false,arrayOf(Entry(2803,10,10,1,"C,a",'X',1,0,0,4,1),Entry(97,28,31,0,"A",'X',1,0,0,4,1)));
        put(26005,3,true,arrayOf(Entry(2803,10,10,1,"C,a",'X',1,0,0,4,1),Entry(97,34,37,0,"A",'X',1,0,0,4,1)));
        put(26017,1,false,arrayOf(Entry(91,10,12,0,"a,A",'P',1,0,10,4,-1),Entry(128,1,1,1,"C",'P',1,0,10,4,-1)));
        put(26017,1,true,arrayOf(Entry(91,13,15,0,"a,A",'P',1,0,10,4,-1),Entry(128,1,1,1,"C",'P',1,0,10,4,-1)));
        put(26017,2,false,arrayOf(Entry(91,14,16,0,"a,A",'P',1,0,10,4,-1),Entry(128,1,1,1,"C",'P',1,0,10,4,-1)));
        put(26017,2,true,arrayOf(Entry(91,17,19,0,"a,A",'P',1,0,10,4,-1),Entry(128,1,1,1,"C",'P',1,0,10,4,-1)));
        put(26017,3,false,arrayOf(Entry(91,16,18,0,"a,A",'P',1,0,10,4,-1),Entry(128,1,1,1,"C",'P',1,0,10,4,-1)));
        put(26017,3,true,arrayOf(Entry(91,19,22,0,"a,A",'P',1,0,10,4,-1),Entry(128,1,1,1,"C",'P',1,0,10,4,-1)));
        put(26008,1,false,arrayOf(Entry(138,50,50,3,"C",'P',1,0,10,4,2)));
        put(26008,1,true,arrayOf(Entry(138,50,50,3,"C",'P',1,0,10,4,2)));
        put(26008,2,false,arrayOf(Entry(138,70,70,3,"C",'P',1,0,10,4,2)));
        put(26008,2,true,arrayOf(Entry(138,70,70,3,"C",'P',1,0,10,4,2)));
        put(26008,3,false,arrayOf(Entry(138,100,100,3,"C",'P',1,0,10,4,2)));
        put(26008,3,true,arrayOf(Entry(138,100,100,3,"C",'P',1,0,10,4,2)));
        put(26038,1,false,arrayOf(Entry(77,2,2,1,"A,E516",'P',1,0,10,4,2),Entry(94,18,20,0,"a,A",'P',1,0,10,4,2)));
        put(26038,1,true,arrayOf(Entry(77,2,2,1,"A,E516",'P',1,0,10,4,2),Entry(94,22,24,0,"a,A",'P',1,0,10,4,2)));
        put(26038,2,false,arrayOf(Entry(77,2,2,1,"A,E516",'P',1,0,10,4,2),Entry(94,23,25,0,"a,A",'P',1,0,10,4,2)));
        put(26038,2,true,arrayOf(Entry(77,2,2,1,"A,E516",'P',1,0,10,4,2),Entry(94,28,30,0,"a,A",'P',1,0,10,4,2)));
        put(26038,3,false,arrayOf(Entry(77,2,2,1,"A,E516",'P',1,0,10,4,2),Entry(94,29,31,0,"a,A",'P',1,0,10,4,2)));
        put(26038,3,true,arrayOf(Entry(77,2,2,1,"A,E516",'P',1,0,10,4,2),Entry(94,35,37,0,"a,A",'P',1,0,10,4,2)));
        put(26012,1,false,arrayOf(Entry(98,5,7,0,"a,A",'P',1,0,10,4,4),Entry(293,4,4,3,"C",'P',1,0,10,4,4)));
        put(26012,1,true,arrayOf(Entry(98,8,10,0,"a,A",'P',1,0,10,4,4),Entry(293,4,4,3,"C",'P',1,0,10,4,4)));
        put(26012,2,false,arrayOf(Entry(98,7,9,0,"a,A",'P',1,0,10,4,4),Entry(293,5,5,3,"C",'P',1,0,10,4,4)));
        put(26012,2,true,arrayOf(Entry(98,10,12,0,"a,A",'P',1,0,10,4,4),Entry(293,5,5,3,"C",'P',1,0,10,4,4)));
        put(26012,3,false,arrayOf(Entry(98,9,11,0,"a,A",'P',1,0,10,4,4),Entry(293,6,6,3,"C",'P',1,0,10,4,4)));
        put(26012,3,true,arrayOf(Entry(98,12,14,0,"a,A",'P',1,0,10,4,4),Entry(293,6,6,3,"C",'P',1,0,10,4,4)));
        put(26015,1,false,arrayOf(Entry(1042,3,3,0,"A,E516",'P',1,0,10,4,-1),Entry(99,25,28,0,"A",'P',1,0,10,4,-1),Entry(5,4,4,0,"a,A",'P',1,0,10,4,-1)));
        put(26015,1,true,arrayOf(Entry(1042,3,3,0,"A,E516",'P',1,0,10,4,-1),Entry(99,30,33,0,"A",'P',1,0,10,4,-1),Entry(5,4,4,0,"a,A",'P',1,0,10,4,-1)));
        put(26015,2,false,arrayOf(Entry(1042,3,3,0,"A,E516",'P',1,0,10,4,-1),Entry(99,33,37,0,"A",'P',1,0,10,4,-1),Entry(5,4,4,0,"a,A",'P',1,0,10,4,-1)));
        put(26015,2,true,arrayOf(Entry(1042,3,3,0,"A,E516",'P',1,0,10,4,-1),Entry(99,40,45,0,"A",'P',1,0,10,4,-1),Entry(5,4,4,0,"a,A",'P',1,0,10,4,-1)));
        put(26015,3,false,arrayOf(Entry(1042,3,3,0,"A,E516",'P',1,0,10,4,-1),Entry(99,39,44,0,"A",'P',1,0,10,4,-1),Entry(5,4,4,0,"a,A",'P',1,0,10,4,-1)));
        put(26015,3,true,arrayOf(Entry(1042,3,3,0,"A,E516",'P',1,0,10,4,-1),Entry(99,47,53,0,"A",'P',1,0,10,4,-1),Entry(5,4,4,0,"a,A",'P',1,0,10,4,-1)));
        put(26042,1,false,arrayOf(Entry(96,25,28,0,"A",'C',2,1,0,0,-1),Entry(5,2,2,0,"a,A",'C',2,1,0,0,-1)));
        put(26042,1,true,arrayOf(Entry(96,30,34,0,"A",'C',2,1,0,0,-1),Entry(5,2,2,0,"a,A",'C',2,1,0,0,-1)));
        put(26042,2,false,arrayOf(Entry(96,32,36,0,"A",'C',2,1,0,0,-1),Entry(5,2,2,0,"a,A",'C',2,1,0,0,-1)));
        put(26042,2,true,arrayOf(Entry(96,39,43,0,"A",'C',2,1,0,0,-1),Entry(5,2,2,0,"a,A",'C',2,1,0,0,-1)));
        put(26042,3,false,arrayOf(Entry(96,40,45,0,"A",'C',2,1,0,0,-1),Entry(5,2,2,0,"a,A",'C',2,1,0,0,-1)));
        put(26042,3,true,arrayOf(Entry(96,48,54,0,"A",'C',2,1,0,0,-1),Entry(5,2,2,0,"a,A",'C',2,1,0,0,-1)));
        put(26020,1,false,arrayOf(Entry(92,10,12,0,"a,A",'P',1,0,10,4,2),Entry(754,10,10,2,"A,E516",'P',1,0,10,4,2)));
        put(26020,1,true,arrayOf(Entry(92,13,15,0,"a,A",'P',1,0,10,4,2),Entry(754,10,10,2,"A,E516",'P',1,0,10,4,2)));
        put(26020,2,false,arrayOf(Entry(92,13,15,0,"a,A",'P',1,0,10,4,2),Entry(754,20,20,2,"A,E516",'P',1,0,10,4,2)));
        put(26020,2,true,arrayOf(Entry(92,16,18,0,"a,A",'P',1,0,10,4,2),Entry(754,20,20,2,"A,E516",'P',1,0,10,4,2)));
        put(26020,3,false,arrayOf(Entry(92,17,19,0,"a,A",'P',1,0,10,4,2),Entry(754,30,30,2,"A,E516",'P',1,0,10,4,2)));
        put(26020,3,true,arrayOf(Entry(92,20,23,0,"a,A",'P',1,0,10,4,2),Entry(754,30,30,2,"A,E516",'P',1,0,10,4,2)));
        put(26033,1,false,arrayOf(Entry(5,2,2,0,"a,A",'C',3,1,10,4,1),Entry(1080,2,2,1,"A,E516",'C',3,0,10,4,1),Entry(754,20,20,1,"A,E516",'C',3,0,10,4,1)));
        put(26033,1,true,arrayOf(Entry(5,2,2,0,"a,A",'C',3,1,10,4,1),Entry(1080,2,2,1,"A,E516",'C',3,0,10,4,1),Entry(754,20,20,1,"A,E516",'C',3,0,10,4,1)));
        put(26033,2,false,arrayOf(Entry(5,2,2,0,"a,A",'C',3,1,10,4,1),Entry(1080,2,2,1,"A,E516",'C',3,0,10,4,1),Entry(754,40,40,1,"A,E516",'C',3,0,10,4,1)));
        put(26033,2,true,arrayOf(Entry(5,2,2,0,"a,A",'C',3,1,10,4,1),Entry(1080,2,2,1,"A,E516",'C',3,0,10,4,1),Entry(754,40,40,1,"A,E516",'C',3,0,10,4,1)));
        put(26027,1,false,arrayOf(Entry(6,2,2,0,"a,A",'Q',3,0,10,4,-1),Entry(98,23,25,0,"a,A",'P',1,0,10,4,-1)));
        put(26027,1,true,arrayOf(Entry(6,2,2,0,"a,A",'Q',3,0,10,4,-1),Entry(98,27,30,0,"a,A",'P',1,0,10,4,-1)));
        put(26027,2,false,arrayOf(Entry(6,2,2,0,"a,A",'Q',3,0,10,4,-1),Entry(98,28,31,0,"a,A",'P',1,0,10,4,-1)));
        put(26027,2,true,arrayOf(Entry(6,2,2,0,"a,A",'Q',3,0,10,4,-1),Entry(98,34,37,0,"a,A",'P',1,0,10,4,-1)))
    }

    private fun put(a: Int, r: Int, c: Boolean, e: Array<Entry>) {
        DATA["$a:$r:$c"] = e
    }

    @JvmStatic
    fun rank(a: Int, r: Int, c: Boolean): Array<Entry>? {
        return DATA["$a:$r:$c"]
    }

    class Entry(val id: Int, val min: Int, val max: Int, val duration: Int, val target: String, val shape: Char,
                val radius: Int, val minimum: Int, val decrease: Int, val cap: Int, val stack: Int)
}
