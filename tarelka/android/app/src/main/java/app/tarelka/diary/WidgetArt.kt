package app.tarelka.diary

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import androidx.core.content.res.ResourcesCompat
import androidx.core.graphics.PathParser
import java.time.LocalDateTime
import java.util.Locale
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import org.json.JSONObject

/** Сегодняшний день глазами виджета. Правила те же, что в src/lib/care.ts: виджет живёт и когда приложение закрыто. */
class Day(s: JSONObject, val now: LocalDateTime = LocalDateTime.now()) {
    val goal = max(1, s.optInt("goal", 2000)); val eaten = s.optInt("eaten"); val left = s.optInt("left", goal)
    val water = s.optInt("water"); val waterGoal = max(1, s.optInt("waterGoal", 2000)); val cup = max(1, s.optInt("cup", 250))
    val min = s.optInt("min"); val fest = s.optBoolean("fest"); val has = s.optBoolean("has", eaten > 0)
    val parts: List<Pair<Int, Float>> = s.optJSONArray("parts")?.let { a -> (0 until a.length()).map { a.getJSONObject(it) }.map { Color.parseColor(it.getString("c")) to it.getDouble("k").toFloat() } } ?: emptyList()
    private val wake = mins(s.optString("wake", "07:00")); private val bed = mins(s.optString("bed", "23:00"))
    private val at = now.hour * 60 + now.minute
    private val waterAt: List<Int> = s.optJSONArray("waterAt")?.let { a -> (0 until a.length()).map { mins(a.getString(it)) } } ?: emptyList()

    private fun mins(t: String) = t.split(":").let { (it[0].toIntOrNull() ?: 0) * 60 + (it.getOrNull(1)?.toIntOrNull() ?: 0) }
    private fun since(t: Int) = (t - wake + 1440) % 1440
    private fun asleep(t: Int) = wake != bed && since(t) >= since(bed)

    val night = asleep(at)
    val dark = night || now.hour < 6 || now.hour >= 20
    val cold = now.monthValue > 10 || now.monthValue < 4
    private val seed = !has && water == 0 && min == 0
    private val over = has && eaten > goal * 1.1f
    val dry = water + cup < waterGoal * (waterAt.count { it <= at && !asleep(it) } / max(1, waterAt.size).toFloat()) * .9f
    private val cups = ((water / cup.toFloat()) * 10).roundToInt() / 10f
    val need = max(1, (waterGoal / cup.toFloat()).roundToInt())
    /** Норма воды выполнена только целиком: 8 из 8. */
    val full = cups >= need
    private val more = max(1, ceil(need - cups).toInt())
    private val joy = has && !over && full && min > 0
    val look = when { night -> "sleep"; seed -> "l"; joy -> "joy"; else -> ((if (over) "o" else "") + (if (dry) "d" else "") + (if (min > 0) "" else "l")).ifEmpty { "calm" } }

    val cupsText: String = (water / cup.toFloat()).let { if (abs(it - it.roundToInt()) < .05f) "${it.roundToInt()}" else String.format(Locale.forLanguageTag("ru"), "%.1f", it) }

    fun says(long: Boolean): String = when {
        night -> if (long) "Спит. И вам спокойной ночи" else "Спит"
        seed -> if (long) "Проснулся и ждёт завтрак" else "Ждёт завтрак"
        over -> if (long) "Объелся. Давайте прогуляемся" else "Объелся"
        dry -> if (long) "Хочет пить. Ещё ${more} бок." else "Хочет пить"
        min == 0 -> if (long) "Засиделся. Разомнитесь с ним" else "Засиделся"
        !has -> if (long) "Ждёт, что вы съедите" else "Ждёт вас"
        full -> if (long) "Счастлив! Всё сделано" else "Счастлив!"
        else -> if (long) "Молодцы! Осталось воды: ${more} бок." else "Осталась вода"
    }
}

/** Кисти виджетов. Все размеры в dp: холст уже увеличен под экран. */
class Art(private val c: Context, private val g: Canvas) {
    private val p = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val face: Typeface? = ResourcesCompat.getFont(c, R.font.golos)
    private val fat: Typeface? = ResourcesCompat.getFont(c, R.font.golos_bold)

    private fun fill(col: Int) = p.apply { reset(); flags = Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG; style = Paint.Style.FILL; color = col }
    private fun line(col: Int, w: Float) = fill(col).apply { style = Paint.Style.STROKE; strokeWidth = w; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }

    fun text(t: String, x: Float, y: Float, size: Float, col: Int, bold: Boolean = false, mid: Boolean = false, end: Boolean = false, fit: Float = 0f) {
        fill(col); p.typeface = if (bold) fat else face; p.textSize = size; p.textAlign = if (mid) Paint.Align.CENTER else if (end) Paint.Align.RIGHT else Paint.Align.LEFT
        if (fit > 0) { val w = p.measureText(t); if (w > fit) p.textSize = size * fit / w }
        g.drawText(t, x, y, p)
    }
    fun dot(x: Float, y: Float, r: Float, col: Int) { g.drawCircle(x, y, r, fill(col)) }
    fun icon(d: String, x: Float, y: Float, size: Float, col: Int) {
        g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24); g.drawPath(PathParser.createPathFromPathData(d), line(col, 1.9f)); g.restore()
    }
    fun button(l: Float, t: Float, r: Float, b: Float, bg: Int, ink: Int, ic: String) {
        val h = b - t; g.drawRoundRect(l, t, r, b, h / 2, h / 2, fill(bg)); icon(ic, (l + r) / 2, (t + b) / 2, h * .54f, ink)
    }

    fun card(w: Float, h: Float, fest: Boolean) {
        val path = Path().apply { addRoundRect(0f, 0f, w, h, 24f, 24f, Path.Direction.CW) }
        fill(Color.WHITE); p.shader = LinearGradient(0f, 0f, w * .3f, h, 0xFF1F777C.toInt(), 0xFF12555A.toInt(), Shader.TileMode.CLAMP)
        g.drawPath(path, p)
        if (!fest) return
        // Редкий снег: места постоянные, чтобы при обновлении он не прыгал.
        var s = 7L
        repeat((w * h / 1500).roundToInt()) { s = (s * 48271) % 2147483647; val x = s % 1000 / 1000f * w; s = (s * 48271) % 2147483647; dot(x.coerceIn(8f, w - 8f), (s % 1000 / 1000f * h).coerceIn(8f, h - 8f), .6f + s % 7 / 6f, 0x66FFFFFF) }
    }

    fun plate(x: Float, y: Float, r: Float, d: Day) {
        dot(x, y + r * .05f, r * 1.01f, 0x33000000); dot(x, y, r, Color.WHITE); dot(x, y, r * .78f, 0xFFDFE9F1.toInt())
        for (i in 0 until 20) { val a = i * PI / 10; dot(x + (r * .89f * kotlin.math.cos(a)).toFloat(), y + (r * .89f * sin(a)).toFloat(), r * .026f, if (i % 2 == 0) RED else LEAF) }
        val box = RectF(x - r * .78f, y - r * .78f, x + r * .78f, y + r * .78f); var from = -90f; val whole = max(d.goal.toFloat(), d.eaten.toFloat())
        val parts = d.parts.ifEmpty { if (d.eaten > 0) listOf(CARROT to d.eaten.toFloat()) else emptyList() }
        for ((col, k) in parts) { val a = 360f * k / whole; g.drawArc(box, from, max(1f, a - if (parts.size > 1) 2.5f else 0f), true, fill(col)); from += a }
        dot(x, y, r * .53f, Color.WHITE)
        val ink = 0xFF14292C.toInt(); val e = r * .034f; line(ink, r * .035f)
        if (d.night) { g.drawArc(x - r * .2f, y - r * .34f, x - r * .07f, y - r * .25f, 0f, 180f, false, p); g.drawArc(x + r * .07f, y - r * .34f, x + r * .2f, y - r * .25f, 0f, 180f, false, p) }
        else { dot(x - r * .13f, y - r * .3f, e, ink); dot(x + r * .13f, y - r * .3f, e, ink) }
        line(ink, r * .035f); g.drawArc(x - r * .07f, y - r * .3f, x + r * .07f, y - r * .18f, 20f, 140f, false, p)
        text(num(abs(d.left)), x, y + r * .14f, r * .34f, if (d.left < 0) 0xFFC42836.toInt() else ink, bold = true, mid = true, fit = r * .9f)
        text(if (d.left >= 0) "осталось" else "сверх", x, y + r * .32f, r * .155f, 0xFF4D6468.toInt(), mid = true)
        if (d.fest) asset("hat.webp")?.let { val w = r * 1.12f; val h = w * it.height / it.width; g.drawBitmap(it, null, RectF(x - w * .46f, y - r * 1.02f - h * .62f, x + w * .54f, y - r * 1.02f + h * .38f), fill(Color.WHITE)) }
    }

    /** Домик Барсика: горы, дом и он сам. */
    fun den(l: Float, t: Float, r: Float, b: Float, round: Float, d: Day) {
        val w = r - l; val h = b - t
        g.save(); g.clipPath(Path().apply { addRoundRect(l, t, r, b, round, round, Path.Direction.CW) })
        asset((if (d.cold) "winter" else "summer") + (if (d.dark) "-night" else "-day") + ".webp")?.let {
            val k = max(w / it.width, h / it.height) * if (h > w * 1.25f) 1f else 1.12f; val sw = w / k; val sh = h / k; val sx = (it.width - sw) * .3f; val sy = (it.height - sh) * .72f
            g.drawBitmap(it, Rect(sx.roundToInt(), sy.roundToInt(), (sx + sw).roundToInt(), (sy + sh).roundToInt()), RectF(l, t, r, b), fill(Color.WHITE))
        }
        val size = min(w * 1.06f, (h - 34f) * 1.17f); val x = l + (w - size) / 2 + size * .02f
        (asset(d.look + (if (d.fest) "-h" else "") + ".webp") ?: asset(d.look + ".webp"))?.let {
            fill(Color.WHITE); if (d.dark) p.colorFilter = android.graphics.ColorMatrixColorFilter(floatArrayOf(.72f, 0f, 0f, 0f, 0f, 0f, .76f, 0f, 0f, 0f, 0f, 0f, .86f, 0f, 0f, 0f, 0f, 0f, 1f, 0f))
            g.drawBitmap(it, null, RectF(x, b - size * 1.0f, x + size, b), p)
        }
        // Реплика: в тесном виджете короткая.
        val long = w > 210f; val s = d.says(long); val ts = if (long) 15f else 13f; fill(Color.BLACK); p.typeface = fat; p.textSize = ts
        val tw = min(p.measureText(s), w - 36f); val cy = t + 9f + ts * .9f; val cx = l + w / 2
        g.drawRoundRect(cx - tw / 2 - 11f, t + 8f, cx + tw / 2 + 11f, t + 8f + ts * 1.85f, ts, ts, fill(0xF2FFFFFF.toInt()))
        text(s, cx, cy + ts * .4f, ts, 0xFF0F2433.toInt(), bold = true, mid = true, fit = tw)
        g.restore()
    }

    fun row(l: Float, r: Float, t: Float, h: Float, col: Int, name: String, value: String, part: Float, over: Boolean) {
        val ts = min(13.5f, h * .42f); val y = t + ts
        text(name, l, y, ts, SOFT); text(value, r, y, ts, WHITE, bold = true, end = true)
        val bh = min(8f, h * .24f); val by = y + h * .17f
        g.drawRoundRect(l, by, r, by + bh, bh, bh, fill(0x33FFFFFF)); val k = part.coerceIn(0f, 1f)
        if (k > 0) g.drawRoundRect(l, by, l + max(bh, (r - l) * k), by + bh, bh, bh, fill(if (over) 0xFFFF6B6B.toInt() else col))
    }

    fun glass(w: Float, h: Float, d: Day) {
        g.save(); g.clipPath(Path().apply { addRoundRect(0f, 0f, w, h, 24f, 24f, Path.Direction.CW) })
        fill(Color.WHITE); p.shader = LinearGradient(0f, 0f, 0f, h, 0xFF0B2A45.toInt(), 0xFF164E70.toInt(), Shader.TileMode.CLAMP); g.drawRect(0f, 0f, w, h, p)
        val k = (d.water / d.waterGoal.toFloat()).coerceIn(0f, 1f); val top = h * (1f - .1f - k * .78f)
        fun wave(dy: Float, ph: Float, a: Int, b: Int) {
            val path = Path(); path.moveTo(0f, h); var x = 0f
            while (x <= w + 4) { path.lineTo(x, top + dy + sin(x / w * 2 * PI * max(1.2, w / 150.0) + ph).toFloat() * min(5f, h * .05f)); x += 4f }
            path.lineTo(w, h); path.close(); fill(Color.WHITE); p.shader = LinearGradient(0f, top, 0f, h, a, b, Shader.TileMode.CLAMP); g.drawPath(path, p)
        }
        wave(-3f, 2.2f, 0x8857C4E8.toInt(), 0x8857C4E8.toInt()); wave(2f, 0f, 0xFF3FB4DF.toInt(), 0xFF13739F.toInt())
        for ((x, y, r) in listOf(Triple(.14f, .9f, 2.4f), Triple(.3f, .95f, 1.6f), Triple(.47f, .91f, 3f), Triple(.6f, .95f, 1.8f))) if (h * y > top + 8) { line(0x77FFFFFF, 1f); g.drawCircle(w * x, h * y, r, p) }
        val big = min(h * .42f, w * .25f); val y = h * .5f + big * .16f
        text(d.cupsText, 16f, y, big, WHITE, bold = true); p.typeface = fat; p.textSize = big; val tw = p.measureText(d.cupsText)
        text("из ${d.need}", 16f + tw + 5f, y, big * .45f, WHITE); text(if (d.full) "Норма есть!" else "бокалов воды", 16f, y + min(18f, h * .2f), min(13f, h * .14f), WHITE, fit = w * .54f - 16f)
        val r = min(27f, h * .27f); val bx = w - r - 12f; val by = if (h > w * .8f) h - r - 12f else h / 2
        dot(bx, by + 1.5f, r, 0x33000000); dot(bx, by, r, WHITE); icon(CUP, bx, by, r * 1.1f, SEA)
        g.restore()
    }

    private fun asset(n: String): Bitmap? = try { c.assets.open("public/irbis/$n").use { BitmapFactory.decodeStream(it) } } catch (e: java.io.IOException) { null }

    companion object {
        const val WHITE = -1; val SOFT = 0xFFCFE3F1.toInt(); val RED = 0xFFC62835.toInt(); val CARROT = 0xFFF08A2E.toInt(); val AQUA = 0xFF35A9D6.toInt(); val LEAF = 0xFF58A032.toInt(); val VIOLET = 0xFF7B4BC4.toInt(); val SEA = 0xFF124A6B.toInt()
        const val PLUS = "M12 5v14M5 12h14"; const val CAM = "M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"; const val MIC = "M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM6 11.5a6 6 0 0 0 12 0M12 18v3"
        const val CUP = "M5 6h12v8a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 8h1.5a2.5 2.5 0 0 1 0 5H17M9 3v1M13 3v1"; const val RUN = "M14 5.5h.01M7 21l3-5 3 2v4M6 12l4-3.5 4 1.5 1.5 3H19M10 16l1.5-6"; const val TABLE = "M4 10c0-2 3.6-3.5 8-3.5s8 1.5 8 3.5-3.6 3.5-8 3.5S4 12 4 10zM6 13l-1 7M18 13l1 7M12 13.5V20"
        fun num(n: Int): String = "%,d".format(Locale.US, n).replace(',', '\u00A0')
    }
}
