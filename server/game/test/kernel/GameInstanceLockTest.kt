package kernel

import java.nio.file.Files
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertFalse
import kotlin.test.assertTrue

// Sprint S08, T1: arreglo de upstream 1.14.8 (GameInstanceLock).
class GameInstanceLockTest {

    private val dir = Files.createTempDirectory("game-lock")

    @AfterTest
    fun limpiar() {
        GameInstanceLock.release()
        dir.toFile().deleteRecursively()
    }

    @Test
    fun `un segundo game sobre la misma instalación no arranca`() {
        val file = dir.resolve("management-control").resolve("game-instance.lock")
        assertTrue(GameInstanceLock.acquire(file))
        assertTrue(Files.exists(file))
        assertFalse(GameInstanceLock.acquire(file))
    }

    @Test
    fun `al soltarse el cerrojo otro game puede arrancar`() {
        val file = dir.resolve("game-instance.lock")
        assertTrue(GameInstanceLock.acquire(file))
        GameInstanceLock.release()
        assertTrue(GameInstanceLock.acquire(file))
    }
}
