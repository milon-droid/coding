package app.tarelka.diary

import android.content.Context
import android.graphics.Bitmap
import java.io.File
import java.time.LocalDateTime
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** Рисует виджеты настоящим движком Android. OUT — папка, куда сложить картинки. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "xxhdpi")
class WidgetTest {
    private val c = RuntimeEnvironment.getApplication() as Context
    private fun day(eaten: Int, water: Int, min: Int, hour: Int = 15, fest: Boolean = true) = Day(JSONObject("""{"goal":2000,"eaten":$eaten,"left":${2000 - eaten},"has":${eaten > 0},"water":$water,"waterGoal":2000,"cup":250,"min":$min,"fest":$fest,"wake":"07:00","bed":"23:00","waterAt":["07:30","09:30","11:30","13:30","15:30","17:30","19:30","21:30"],"parts":${if (eaten > 0) """[{"c":"#f5b82e","k":${eaten * .3}},{"c":"#e8651a","k":${eaten * .7}}]""" else "[]"}}"""), LocalDateTime.of(2027, 1, 4, hour, 0))

    @Test fun rules() {
        assertEquals("joy", day(1500, 2000, 10).look); assertEquals("calm", day(1500, 1250, 10).look); assertTrue(day(1500, 1250, 10).says(true).contains("Осталось воды: 3")); assertEquals(false, day(1500, 750, 10).full); assertEquals("o", day(2400, 1250, 10).look); assertEquals("d", day(1500, 0, 10).look)
        assertEquals("l", day(1500, 1250, 0).look); assertEquals("odl", day(2400, 0, 0).look); assertEquals("sleep", day(1500, 1250, 10, 23).look); assertEquals("l", day(0, 0, 0, 8).look)
    }

    @Test fun picture() {
        val out = File(System.getenv("OUT") ?: return).apply { mkdirs() }
        fun save(n: String, b: Bitmap) = File(out, "$n.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
        val good = day(1240, 1250, 12); val bad = day(2500, 250, 0, 20); val plain = day(900, 750, 0, 11, false)
        val sizes = mapOf("plate" to listOf(250 to 120, 180 to 110, 330 to 200), "cub" to listOf(160 to 170, 110 to 110, 330 to 330), "day" to listOf(345 to 180, 300 to 130), "water" to listOf(165 to 84, 160 to 170, 110 to 60), "quick" to listOf(345 to 88, 300 to 56))
        for ((n, k) in Board.ALL) { val b = k.getDeclaredConstructor().newInstance()
            sizes[n]!!.forEachIndexed { i, (w, h) -> listOf(good, bad, plain).forEachIndexed { j, d -> save("$n-$i-$j", b.draw(c, d, w, h)) } }
            b.views(c, good, 200, 120).apply(c, null) }
    }
}
