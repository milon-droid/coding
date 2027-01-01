package app.tarelka.diary

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.widget.RemoteViews
import java.time.LocalDate
import java.util.Locale
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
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
        if (s.optString("date") != day) s.put("date", day).put("eaten", 0).put("left", s.optInt("goal", 2000)).put("water", 0)
        return s.put("water", s.optInt("water") + pending(c).optInt(day))
    }
}

class WidgetProvider : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) = refresh(c)

    override fun onReceive(c: Context, i: Intent) {
        if (i.action == DRINK) { WidgetData.drink(c); refresh(c); TarelochnikPlugin.drunk() } else super.onReceive(c, i)
    }

    companion object {
        private const val DRINK = "app.tarelka.diary.DRINK"

        fun refresh(c: Context) {
            val m = AppWidgetManager.getInstance(c) ?: return
            val me = ComponentName(c, WidgetProvider::class.java)
            if (m.getAppWidgetIds(me).isNotEmpty()) m.updateAppWidget(me, views(c))
        }

        private fun open(c: Context, go: String?, code: Int): PendingIntent {
            val i = Intent(c, MainActivity::class.java).setAction("widget.$code").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            if (go != null) i.putExtra("go", go)
            return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }

        fun views(c: Context): RemoteViews {
            val s = WidgetData.state(c)
            val cup = max(1, s.optInt("cup", 250))
            val cups = s.optInt("water") / cup.toDouble()
            val need = max(1, (s.optInt("waterGoal", 2000) / cup.toDouble()).roundToInt())
            val n = if (abs(cups - cups.roundToInt()) < 0.05) "${cups.roundToInt()}" else String.format(Locale("ru"), "%.1f", cups)
            val left = s.optInt("left", 2000)
            return RemoteViews(c.packageName, R.layout.widget).apply {
                setInt(R.id.root, "setBackgroundResource", if (s.optBoolean("fest")) R.drawable.w_bg_fest else R.drawable.w_bg)
                setImageViewBitmap(R.id.plate, plate(left, s.optInt("eaten"), max(1, s.optInt("goal", 2000))))
                setContentDescription(R.id.plate, if (left >= 0) "Осталось $left ккал" else "Сверх нормы ${-left} ккал")
                setTextViewText(R.id.water, "Вода $n из $need")
                setOnClickPendingIntent(R.id.root, open(c, null, 1))
                setOnClickPendingIntent(R.id.food, open(c, "food", 2))
                setOnClickPendingIntent(R.id.cup, PendingIntent.getBroadcast(c, 3, Intent(c, WidgetProvider::class.java).setAction(DRINK).addFlags(Intent.FLAG_RECEIVER_FOREGROUND), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
            }
        }

        private fun plate(left: Int, eaten: Int, goal: Int): Bitmap {
            val b = Bitmap.createBitmap(300, 300, Bitmap.Config.ARGB_8888)
            val g = Canvas(b)
            val p = Paint(Paint.ANTI_ALIAS_FLAG)
            p.color = Color.WHITE; g.drawCircle(150f, 150f, 148f, p)
            p.style = Paint.Style.STROKE; p.strokeWidth = 24f
            val r = RectF(26f, 26f, 274f, 274f)
            p.color = Color.parseColor("#F1DFE5"); g.drawArc(r, 0f, 360f, false, p)
            p.strokeCap = Paint.Cap.ROUND
            p.color = Color.parseColor(if (left < 0) "#C2185B" else "#FF7A1A")
            if (eaten > 0) g.drawArc(r, -90f, 360f * min(1f, eaten / goal.toFloat()), false, p)
            p.style = Paint.Style.FILL; p.color = Color.parseColor("#2A0B17")
            g.drawOval(RectF(122f, 72f, 134f, 90f), p); g.drawOval(RectF(166f, 72f, 178f, 90f), p)
            p.style = Paint.Style.STROKE; p.strokeWidth = 6f; g.drawArc(RectF(136f, 78f, 164f, 102f), 20f, 140f, false, p)
            p.style = Paint.Style.FILL; p.textAlign = Paint.Align.CENTER; p.typeface = Typeface.DEFAULT_BOLD
            val t = "%,d".format(Locale.US, abs(left)).replace(',', ' ')
            p.textSize = if (t.length > 5) 58f else 68f; g.drawText(t, 150f, 172f, p)
            p.typeface = Typeface.DEFAULT; p.textSize = 29f; p.color = Color.parseColor("#6F4A58")
            g.drawText(if (left >= 0) "осталось" else "сверх", 150f, 208f, p)
            return b
        }
    }
}
