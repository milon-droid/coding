package app.tarelka.diary

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.util.Base64
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.io.FileInputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.channels.FileChannel
import java.util.concurrent.Executors
import org.tensorflow.lite.Interpreter

/** Те же модели, что и на странице, но на всех быстрых ядрах телефона: LiteRT для еды, ONNX Runtime для надписей. */
@CapacitorPlugin(name = "Eyes")
class EyesPlugin : Plugin() {
    private val work = Executors.newSingleThreadExecutor()
    private val threads = (Runtime.getRuntime().availableProcessors() / 2).coerceIn(2, 4)
    private var eye: Interpreter? = null
    private var env: OrtEnvironment? = null
    private val readers = HashMap<String, OrtSession>()

    /** В установочном файле модель сжата, поэтому после установки или обновления один раз распаковываем её. */
    private fun model(): File {
        val at = context.packageManager.getPackageInfo(context.packageName, 0).lastUpdateTime
        val f = File(context.noBackupFilesDir, "eye-$at.bin"); if (f.exists()) return f
        context.noBackupFilesDir.listFiles { x -> x.name.startsWith("eye-") }?.forEach { it.delete() }
        val part = File(context.noBackupFilesDir, "eye-part")
        context.assets.open("public/model/eye.bin").use { i -> part.outputStream().use { o -> i.copyTo(o, 1 shl 16) } }
        if (!part.renameTo(f)) throw java.io.IOException("не хватило места для модели")
        return f
    }

    private fun eye(): Interpreter = eye ?: FileInputStream(model()).use { s ->
        Interpreter(s.channel.map(FileChannel.MapMode.READ_ONLY, 0, s.channel.size()), Interpreter.Options().setNumThreads(threads)).also { eye = it }
    }

    private var spot: OrtSession? = null
    private fun spotter(): OrtSession = spot ?: run {
        val e = env ?: OrtEnvironment.getEnvironment().also { env = it }
        val bytes = context.assets.open("public/model/spot.bin").use { it.readBytes() }
        OrtSession.SessionOptions().use { o -> o.setIntraOpNumThreads(threads); e.createSession(bytes, o) }.also { spot = it }
    }

    private fun reader(name: String): OrtSession = readers.getOrPut(name) {
        val e = env ?: OrtEnvironment.getEnvironment().also { env = it }
        val bytes = context.assets.open("public/ocr/$name.onnx").use { it.readBytes() }
        OrtSession.SessionOptions().use { o -> o.setIntraOpNumThreads(threads); e.createSession(bytes, o) }
    }

    private fun run(call: PluginCall, job: () -> JSObject) {
        try { work.execute { try { call.resolve(job()) } catch (e: Throwable) { call.reject(e.toString()) } } } catch (e: Exception) { call.reject(e.toString()) }
    }

    /** Загрузить заранее, пока человек наводит камеру. */
    @PluginMethod
    fun warm(call: PluginCall) = run(call) { eye(); spotter(); reader("det"); reader("rec"); JSObject() }

    /** Снимок 224×224, RGB по байту, → отпечаток. */
    @PluginMethod
    fun look(call: PluginCall) = run(call) {
        val px = Base64.decode(call.getString("px")!!, Base64.DEFAULT)
        val input = ByteBuffer.allocateDirect(px.size * 4).order(ByteOrder.nativeOrder())
        for (b in px) input.putFloat((b.toInt() and 255).toFloat())
        input.rewind()
        val m = eye()
        val out = List(2) { ByteBuffer.allocateDirect(m.getOutputTensor(it).numBytes()).order(ByteOrder.LITTLE_ENDIAN) }
        m.runForMultipleInputsOutputs(arrayOf(input), mapOf(0 to out[0], 1 to out[1]))
        fun pack(b: ByteBuffer) = Base64.encodeToString(ByteArray(b.capacity()).also { b.rewind(); b.get(it) }, Base64.NO_WRAP)
        val r = JSObject().put("vec", pack(out[0]))
        // Приметы клеток нужны редко, а весят много: отдаём, только когда просят.
        if (call.getBoolean("cells") == true) r.put("cells", pack(out[1]))
        r
    }

    /** Снимок 640×640, RGB → сотня самых уверенных предметов: середина, размеры, уверенность, вид. */
    @PluginMethod
    fun spot(call: PluginCall) = run(call) {
        val px = Base64.decode(call.getString("px")!!, Base64.DEFAULT); val n = px.size / 3; val s = spotter()
        val x = ByteBuffer.allocateDirect(px.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer()
        for (c in 0..2) for (i in 0 until n) x.put((px[i * 3 + c].toInt() and 255) / 255f)
        x.rewind()
        OnnxTensor.createTensor(env, x, longArrayOf(1, 3, 640, 640)).use { t ->
            s.run(mapOf("pixel_values" to t)).use { r ->
                val logits = r.get("logits").get() as OnnxTensor; val a = logits.floatBuffer; val b = (r.get("pred_boxes").get() as OnnxTensor).floatBuffer
                val rows = logits.info.shape[1].toInt(); val k = logits.info.shape[2].toInt()
                val kind = IntArray(rows) { i -> (0 until k).maxByOrNull { a.get(i * k + it) }!! }
                val top = (0 until rows).sortedByDescending { a.get(it * k + kind[it]) }.take(100)
                val out = ByteBuffer.allocate(top.size * 24).order(ByteOrder.LITTLE_ENDIAN)
                for (i in top) { for (j in 0..3) out.putFloat(b.get(i * 4 + j)); out.putFloat((1 / (1 + Math.exp(-a.get(i * k + kind[i]).toDouble()))).toFloat()); out.putFloat(kind[i].toFloat()) }
                JSObject().put("box", Base64.encodeToString(out.array(), Base64.NO_WRAP))
            }
        }
    }

    private fun planes(px: ByteArray, w: Int, h: Int, mean: FloatArray, std: FloatArray): OnnxTensor {
        val n = w * h
        val x = ByteBuffer.allocateDirect(n * 12).order(ByteOrder.nativeOrder()).asFloatBuffer()
        // Каналы в порядке BGR, как при обучении.
        for (c in 0..2) for (i in 0 until n) x.put(((px[i * 3 + 2 - c].toInt() and 255) / 255f - mean[c]) / std[c])
        x.rewind()
        return OnnxTensor.createTensor(env, x, longArrayOf(1, 3, h.toLong(), w.toLong()))
    }

    /** Где на снимке строки: карта w×h, по байту на точку. */
    @PluginMethod
    fun find(call: PluginCall) = run(call) {
        val w = call.getInt("w")!!; val h = call.getInt("h")!!; val m = reader("det")
        planes(Base64.decode(call.getString("px")!!, Base64.DEFAULT), w, h, floatArrayOf(0.485f, 0.456f, 0.406f), floatArrayOf(0.229f, 0.224f, 0.225f)).use { t ->
            m.run(mapOf(m.inputNames.first() to t)).use { r ->
                val f = (r[0] as OnnxTensor).floatBuffer
                val map = ByteArray(w * h) { (f.get(it) * 255f + 0.5f).toInt().coerceIn(0, 255).toByte() }
                JSObject().put("map", Base64.encodeToString(map, Base64.NO_WRAP))
            }
        }
    }

    /** Одна строка высотой 48 точек → номера букв и уверенность по шагам. */
    @PluginMethod
    fun read(call: PluginCall) = run(call) {
        val m = reader("rec"); val half = floatArrayOf(0.5f, 0.5f, 0.5f)
        planes(Base64.decode(call.getString("px")!!, Base64.DEFAULT), call.getInt("w")!!, 48, half, half).use { t ->
            m.run(mapOf(m.inputNames.first() to t)).use { r ->
                val o = r[0] as OnnxTensor; val f = o.floatBuffer; val steps = o.info.shape[1].toInt(); val n = o.info.shape[2].toInt()
                val id = JSArray(); val p = JSArray()
                for (s in 0 until steps) {
                    var b = 0
                    for (i in 1 until n) if (f.get(s * n + i) > f.get(s * n + b)) b = i
                    id.put(b); p.put(f.get(s * n + b).toDouble())
                }
                JSObject().put("id", id).put("p", p)
            }
        }
    }

    override fun handleOnDestroy() {
        work.execute { eye?.close(); eye = null; spot?.close(); spot = null; readers.values.forEach { it.close() }; readers.clear() }
        work.shutdown()
    }
}
