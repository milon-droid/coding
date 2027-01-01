package app.tarelka.diary

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Bundle
import android.widget.RemoteViews
import java.time.LocalDate
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt
import kotlin.math.roundToInt

/** Последнее, что приложение сообщило виджету, и вода, отмеченная на самом виджете. */
object WidgetData {
    private fun prefs(c: Context) = c.getSharedPreferences("widget", Context.MODE_PRIVATE)
    private fun pending(c: Context) = JSONObject(prefs(c).getString("pending", null) ?: "{}")

    fun save(c: Context, d: JSONObject) = prefs(c).edit().putString("state", d.toString()).apply()

    @Synchronized
    fun drink(c: Context) {
        val p = pending(c)
        val day = LocalDate.now().toString()
        p.put(day, p.optInt(day) + state(c).optInt("cup", 250))
        prefs(c).edit().putString("pending", p.toString()).commit()
    }

    @Synchronized
    fun drain(c: Context): List<Pair<String, Int>> {
        val p = pending(c)
        val list = p.keys().asSequence().map { it to p.getInt(it) }.toList()
        if (list.isNotEmpty()) {
            // Число на виджете не должно прыгнуть назад, пока приложение сохраняет дневник.
            val s = state(c)
            prefs(c).edit().remove("pending").putString("state", s.toString()).commit()
        }
        return list
    }

    /** Состояние на сегодня: после полуночи тарелка снова пустая. */
    fun state(c: Context): JSONObject {
        val s = JSONObject(prefs(c).getString("state", null) ?: "{}")
        val day = LocalDate.now().toString()
        if (s.optString("date") != day) s.put("date", day).put("eaten", 0).put("left", s.optInt("goal", 2000)).put("water", 0).put("min", 0).put("has", false).put("parts", JSONArray())
        return s.put("water", s.optInt("water") + pending(c).optInt(day))
    }
}

/** Общее для всех виджетов: картинка во весь размер, а поверх неё невидимые кнопки. */
abstract class Board(private val layout: Int, private val w0: Int, private val h0: Int) : AppWidgetProvider() {
    abstract fun paint(a: Art, d: Day, w: Float, h: Float)
    abstract fun wire(c: Context, v: RemoteViews, d: Day)

    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) = ids.forEach { show(c, m, it) }
    override fun onAppWidgetOptionsChanged(c: Context, m: AppWidgetManager, id: Int, o: Bundle) = show(c, m, id)
    override fun onReceive(c: Context, i: Intent) {
        if (i.action == DRINK) { WidgetData.drink(c); refresh(c); TarelochnikPlugin.drunk() } else super.onReceive(c, i)
    }

    private fun show(c: Context, m: AppWidgetManager, id: Int) {
        val o = m.getAppWidgetOptions(id)
        fun size(k: String, def: Int) = o.getInt(k).let { if (it > 40) it else def }
        val day = Day(WidgetData.state(c))
        // Телефон стоит: ширина наименьшая, высота наибольшая. Лежит — наоборот.
        val up = views(c, day, size(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, w0), size(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, h0))
        val side = views(c, day, size(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, w0), size(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, h0))
        m.updateAppWidget(id, RemoteViews(side, up))
    }

    fun views(c: Context, d: Day, w: Int, h: Int) = RemoteViews(c.packageName, layout).apply { setImageViewBitmap(R.id.pic, draw(c, d, w, h)); wire(c, this, d) }

    fun draw(c: Context, d: Day, w: Int, h: Int): Bitmap {
        // Слишком большую картинку система не примет, поэтому ограничиваем точки.
        val k = min(c.resources.displayMetrics.density, sqrt(700_000f / (w * h)))
        val b = Bitmap.createBitmap((w * k).roundToInt(), (h * k).roundToInt(), Bitmap.Config.ARGB_8888)
        val g = Canvas(b); g.scale(k, k); paint(Art(c, g), d, w.toFloat(), h.toFloat())
        return b
    }

    companion object {
        private const val DRINK = "app.tarelka.diary.DRINK"
        val ALL: Map<String, Class<out Board>> = mapOf("plate" to WidgetProvider::class.java, "cub" to CubWidget::class.java, "day" to DayWidget::class.java, "water" to WaterWidget::class.java, "quick" to QuickWidget::class.java)

        fun refresh(c: Context) {
            val m = AppWidgetManager.getInstance(c) ?: return
            for (k in ALL.values) { val ids = m.getAppWidgetIds(ComponentName(c, k)); if (ids.isNotEmpty()) k.getDeclaredConstructor().newInstance().onUpdate(c, m, ids) }
        }

        fun open(c: Context, go: String?): PendingIntent {
            val i = Intent(c, MainActivity::class.java).setAction("widget.$go").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            if (go != null) i.putExtra("go", go)
            return PendingIntent.getActivity(c, 1, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }

        fun drink(c: Context): PendingIntent = PendingIntent.getBroadcast(c, 3, Intent(c, WidgetProvider::class.java).setAction(DRINK).addFlags(Intent.FLAG_RECEIVER_FOREGROUND), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
}

/** Тарелка дня: сколько осталось, вода и две кнопки. Имя класса прежнее, чтобы уже поставленный виджет не пропал. */
class WidgetProvider : Board(R.layout.w_plate, 250, 120) {
    override fun paint(a: Art, d: Day, w: Float, h: Float) {
        a.card(w, h, d.fest)
        val r = min(h * (if (d.fest) .375f else .44f), w * .235f)
        a.plate(w * .26f, h / 2 + if (d.fest) h * .075f else 0f, r, d)
        val x = w * .52f; val right = w - 12f; val bh = min(52f, h * .4f); val top = h - 12f - bh
        a.text("Вода", x, top * .42f, min(15f, h * .13f), Art.SOFT)
        a.text("${d.cupsText} из ${d.need}", x, top * .42f + min(24f, h * .2f), min(21f, h * .18f), Art.WHITE, bold = true)
        val m = (x + right) / 2
        a.button(x, top, m - 4f, top + bh, if (d.fest) Art.RED else Art.CARROT, Art.WHITE, Art.PLUS); a.button(m + 4f, top, right, top + bh, Art.WHITE, Art.SEA, Art.CUP)
    }
    override fun wire(c: Context, v: RemoteViews, d: Day) {
        v.setContentDescription(R.id.open, if (d.left >= 0) "Осталось ${d.left} ккал" else "Сверх нормы ${-d.left} ккал")
        v.setContentDescription(R.id.info, "Вода ${d.cupsText} из ${d.need}")
        v.setOnClickPendingIntent(R.id.open, open(c, null)); v.setOnClickPendingIntent(R.id.info, open(c, null)); v.setOnClickPendingIntent(R.id.food, open(c, "food")); v.setOnClickPendingIntent(R.id.cup, drink(c))
    }
}

/** Барсик на рабочем столе: меняется вместе с днём. */
class CubWidget : Board(R.layout.w_cub, 160, 160) {
    override fun paint(a: Art, d: Day, w: Float, h: Float) = a.den(0f, 0f, w, h, 24f, d)
    override fun wire(c: Context, v: RemoteViews, d: Day) { v.setContentDescription(R.id.open, "Барсик. ${d.says(true)}"); v.setOnClickPendingIntent(R.id.open, open(c, "irbis")) }
}

/** Всё сразу: Барсик, три дела на сегодня и кнопки. */
class DayWidget : Board(R.layout.w_day, 330, 170) {
    override fun paint(a: Art, d: Day, w: Float, h: Float) {
        a.card(w, h, d.fest); a.den(0f, 0f, w * .4f, h, 24f, d)
        val x = w * .4f + 14f; val right = w - 14f; val bh = min(44f, h * .29f); val top = h - 12f - bh; val step = (top - 12f) / 3
        a.row(x, right, 10f + step * 0, step, Art.CARROT, "Еда", if (d.has) "${Art.num(d.eaten)} из ${Art.num(d.goal)}" else "пока пусто", d.eaten / d.goal.toFloat(), d.eaten > d.goal * 1.1f)
        a.row(x, right, 10f + step, step, Art.AQUA, "Вода", "${d.cupsText} из ${d.need}", d.water / d.waterGoal.toFloat(), false)
        a.row(x, right, 10f + step * 2, step, Art.LEAF, "Движение", if (d.min > 0) "${d.min} мин" else "ждёт вас", d.min / 10f, false)
        val b = (right - x + 8f) / 3
        listOf(Triple(if (d.fest) Art.RED else Art.CARROT, Art.WHITE, Art.PLUS), Triple(Art.WHITE, Art.SEA, Art.CUP), Triple(Art.WHITE, Art.SEA, Art.RUN)).forEachIndexed { i, (bg, ink, ic) -> a.button(x + b * i, top, x + b * (i + 1) - 8f, top + bh, bg, ink, ic) }
    }
    override fun wire(c: Context, v: RemoteViews, d: Day) {
        v.setContentDescription(R.id.cub, "Барсик. ${d.says(true)}"); v.setContentDescription(R.id.open, "Еда ${d.eaten} из ${d.goal} ккал, вода ${d.cupsText} из ${d.need}, движение ${d.min} мин")
        v.setOnClickPendingIntent(R.id.cub, open(c, "irbis")); v.setOnClickPendingIntent(R.id.open, open(c, null)); v.setOnClickPendingIntent(R.id.food, open(c, "food")); v.setOnClickPendingIntent(R.id.cup, drink(c)); v.setOnClickPendingIntent(R.id.move, open(c, "move"))
    }
}

/** Вода: карточка наполняется, как бокал. */
class WaterWidget : Board(R.layout.w_water, 160, 90) {
    override fun paint(a: Art, d: Day, w: Float, h: Float) = a.glass(w, h, d)
    override fun wire(c: Context, v: RemoteViews, d: Day) { v.setContentDescription(R.id.open, "Вода ${d.cupsText} из ${d.need}"); v.setOnClickPendingIntent(R.id.open, open(c, "water")); v.setOnClickPendingIntent(R.id.cup, drink(c)) }
}

/** Ряд быстрых кнопок. */
class QuickWidget : Board(R.layout.w_quick, 330, 80) {
    override fun paint(a: Art, d: Day, w: Float, h: Float) {
        a.card(w, h, d.fest); val s = (w - 12f) / 5; val label = h > 66f; val r = min(s * .36f, h * (if (label) .29f else .38f)); val y = if (label) h * .42f else h / 2
        listOf(Triple(if (d.fest) Art.RED else Art.SEA, Art.CAM, "Фото"), Triple(Art.VIOLET, Art.MIC, "Голос"), Triple(Art.CARROT, Art.TABLE, "Дастархан"), Triple(Art.AQUA, Art.CUP, "+ вода"), Triple(Art.LEAF, Art.RUN, "Зарядка")).forEachIndexed { i, (col, ic, t) ->
            val x = 6f + s * (i + .5f); a.dot(x, y, r, col); a.icon(ic, x, y, r * 1.15f, Art.WHITE); if (label) a.text(t, x, y + r + h * .17f, min(12.5f, s * .18f), Art.WHITE, mid = true)
        }
    }
    override fun wire(c: Context, v: RemoteViews, d: Day) {
        for ((id, go) in listOf(R.id.cam to "cam", R.id.say to "say", R.id.table to "table", R.id.move to "move")) v.setOnClickPendingIntent(id, open(c, go)); v.setOnClickPendingIntent(R.id.cup, drink(c))
    }
}
