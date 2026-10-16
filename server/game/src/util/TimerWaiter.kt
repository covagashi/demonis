package util

import java.util.concurrent.*
import org.slf4j.LoggerFactory

private val log = LoggerFactory.getLogger("util.TimerWaiter")

object TimerWaiter {

    private const val numberOfThread = 6
    private val scheduler: ScheduledExecutorService =
        Executors.newScheduledThreadPool(numberOfThread) { r -> Thread(r, "TimerWaiter") }

    @JvmStatic
    fun addNext(run: Runnable, time: Long, unit: TimeUnit): ScheduledFuture<*> {
        return TimerWaiter.scheduler.schedule(catchRunnable(run), time, unit)
    }

    /*public static void purge() {
        System.out.println("Purge of schedulers...");
        try {
            mapScheduler.purge();
            clientScheduler.purge();
            fightScheduler.purge();
        } catch (Exception e) {
            e.printStackTrace();
        } finally {
            System.out.println("Purge of schedulers OK !");
        }
    }*/

    @JvmStatic
    fun catchRunnable(run: Runnable): Runnable {
        return Runnable {
            try {
                run.run()
            } catch (e: Exception) {
                // Antes: printStackTrace y `e.cause!!.message`, que lanzaba otra NPE si no había causa.
                log.error("Tarea de TimerWaiter fallida", e)
            }
        }
    }
}
