package app.tarelka.diary

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.speech.RecognizerIntent
import android.speech.tts.TextToSpeech
import android.view.WindowManager
import androidx.activity.result.ActivityResult
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.time.Instant
import java.util.Locale
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/** Всё, чего нет у веб-страницы: виджет, голос, шаги, измерение камерой. */
@CapacitorPlugin(name = "Tarelochnik")
class TarelochnikPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val wanted = setOf(HealthPermission.getReadPermission(StepsRecord::class), HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class))
    private var ask: ActivityResultLauncher<Set<String>>? = null
    private var asking: PluginCall? = null

    override fun load() {
        ask = bridge.registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { got ->
            asking?.resolve(JSObject().put("granted", got.contains(HealthPermission.getReadPermission(StepsRecord::class))))
            asking = null
        }
    }

    override fun handleOnDestroy() { if (front === this) front = null; tts?.shutdown(); tts = null; scope.cancel() }

    // Страница не всегда узнаёт, что приложение снова на экране, поэтому сообщаем ей сами.
    override fun handleOnResume() { front = this; notifyListeners("wake", JSObject()) }

    override fun handleOnPause() { if (front === this) front = null }

    companion object {
        @Volatile private var front: TarelochnikPlugin? = null

        /** На виджете отметили воду, а приложение уже открыто. */
        fun drunk() { front?.notifyListeners("wake", JSObject()) }
    }

    /** Куда нажали на виджете или ярлыке и сколько воды отметили, пока приложение было закрыто. */
    @PluginMethod
    fun start(call: PluginCall) {
        val out = JSObject()
        activity.intent?.let {
            val go = it.getStringExtra("go")
            if (go != null && it.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY == 0) out.put("go", go)
            it.removeExtra("go")
        }
        val water = JSArray()
        for ((date, ml) in WidgetData.drain(context)) water.put(JSObject().put("date", date).put("ml", ml))
        call.resolve(out.put("water", water))
    }

    @PluginMethod
    fun widget(call: PluginCall) {
        WidgetData.save(context, call.data)
        Board.refresh(context)
        call.resolve()
    }

    @PluginMethod
    fun pin(call: PluginCall) {
        val m = AppWidgetManager.getInstance(context)
        val ok = m.isRequestPinAppWidgetSupported && m.requestPinAppWidget(ComponentName(context, Board.ALL[call.getString("which")] ?: WidgetProvider::class.java), null, null)
        call.resolve(JSObject().put("ok", ok))
    }

    @PluginMethod
    fun listen(call: PluginCall) {
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ru-RU")
            .putExtra(RecognizerIntent.EXTRA_PROMPT, "Что вы съели?")
        try {
            startActivityForResult(call, i, "heard")
        } catch (e: ActivityNotFoundException) {
            call.reject("На телефоне нет голосового ввода. Установите приложение Google или напишите текстом")
        }
    }

    @ActivityCallback
    private fun heard(call: PluginCall?, r: ActivityResult) {
        val t = if (r.resultCode == Activity.RESULT_OK) r.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull() else null
        call?.resolve(JSObject().put("text", t ?: ""))
    }

    private var tts: TextToSpeech? = null
    private var voice: Boolean? = null // null — ещё не знаем
    private val queue = mutableListOf<PluginCall>()

    /** Голос тренера: системный синтез речи, встроенный в телефон. */
    @PluginMethod
    fun speak(call: PluginCall) {
        activity.runOnUiThread {
            when (voice) {
                true -> say(call)
                false -> call.resolve(JSObject().put("ok", false))
                null -> {
                    queue.add(call)
                    if (tts == null) tts = TextToSpeech(context) { st -> activity?.runOnUiThread { ready(st) } }
                }
            }
        }
    }

    private fun ready(status: Int) {
        voice = status == TextToSpeech.SUCCESS && (tts?.setLanguage(Locale.forLanguageTag("ru-RU")) ?: -2) >= TextToSpeech.LANG_AVAILABLE
        // Пока голос просыпался, могло накопиться несколько фраз: нужна только последняя.
        queue.dropLast(1).forEach { it.resolve(JSObject().put("ok", voice)) }
        queue.lastOrNull()?.let { if (voice == true) say(it) else it.resolve(JSObject().put("ok", false)) }
        queue.clear()
        if (voice == false) { tts?.shutdown(); tts = null; voice = null }
    }

    private fun say(call: PluginCall) {
        val r = tts?.speak(call.getString("text") ?: "", TextToSpeech.QUEUE_FLUSH, null, "coach")
        call.resolve(JSObject().put("ok", r == TextToSpeech.SUCCESS))
    }

    @PluginMethod
    fun hush(call: PluginCall) {
        activity.runOnUiThread { tts?.stop() }
        call.resolve()
    }

    @PluginMethod
    fun awake(call: PluginCall) {
        val on = call.getBoolean("on", false) == true
        activity.runOnUiThread { if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
        call.resolve()
    }

    @PluginMethod
    fun measure(call: PluginCall) = startActivityForResult(call, Intent(context, MeasureActivity::class.java).putExtra("title", call.getString("title")), "measured")

    @ActivityCallback
    private fun measured(call: PluginCall?, r: ActivityResult) {
        val why = r.data?.getStringExtra("error")
        if (why != null) { call?.reject(why); return }
        val out = JSObject()
        if (r.resultCode == Activity.RESULT_OK) r.data?.getIntExtra("ml", 0)?.takeIf { it > 0 }?.let { out.put("ml", it) }
        call?.resolve(out)
    }

    @PluginMethod
    fun healthState(call: PluginCall) {
        scope.launch {
            val s = HealthConnectClient.getSdkStatus(context)
            val out = JSObject().put("state", when (s) {
                HealthConnectClient.SDK_AVAILABLE -> "ok"
                HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update"
                else -> "none"
            })
            val granted = s == HealthConnectClient.SDK_AVAILABLE && runCatching { HealthConnectClient.getOrCreate(context).permissionController.getGrantedPermissions().any { it in wanted } }.getOrDefault(false)
            call.resolve(out.put("granted", granted))
        }
    }

    @PluginMethod
    fun healthAsk(call: PluginCall) {
        if (HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_AVAILABLE) { call.reject("Сначала установите или обновите Health Connect"); return }
        asking?.resolve(JSObject().put("granted", false))
        asking = call
        try { ask!!.launch(wanted) } catch (e: Exception) { asking = null; call.reject("Health Connect не открылся") }
    }

    @PluginMethod
    fun healthRead(call: PluginCall) {
        scope.launch {
            try {
                val c = HealthConnectClient.getOrCreate(context)
                val may = c.permissionController.getGrantedPermissions()
                val metrics = buildSet {
                    if (HealthPermission.getReadPermission(StepsRecord::class) in may) add(StepsRecord.COUNT_TOTAL)
                    if (HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class) in may) add(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL)
                }
                if (metrics.isEmpty()) { call.reject("Нет доступа к шагам"); return@launch }
                val range = TimeRangeFilter.between(Instant.ofEpochMilli(call.data.optLong("from")), Instant.ofEpochMilli(call.data.optLong("to")))
                val r = c.aggregate(AggregateRequest(metrics, range))
                call.resolve(JSObject().put("steps", r[StepsRecord.COUNT_TOTAL] ?: 0L).put("kcal", r[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories ?: 0.0))
            } catch (e: Exception) {
                call.reject("Не получилось прочитать шаги")
            }
        }
    }
}
