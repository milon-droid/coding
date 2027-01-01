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

    private fun eye(): Interpreter = eye ?: context.assets.openFd("public/model/eye.tflite").use { f ->
        FileInputStream(f.fileDescriptor).use { s ->
            Interpreter(s.channel.map(FileChannel.MapMode.READ_ONLY, f.startOffset, f.declaredLength), Interpreter.Options().setNumThreads(threads)).also { eye = it }
        }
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
    fun warm(call: PluginCall) = run(call) { eye(); reader("det"); reader("rec"); JSObject() }

    /** Снимок 224×224, RGB по байту, → отпечаток. */
    @PluginMethod
    fun look(call: PluginCall) = run(call) {
        val px = Base64.decode(call.getString("px")!!, Base64.DEFAULT)
        val input = ByteBuffer.allocateDirect(px.size * 4).order(ByteOrder.nativeOrder())
        for (b in px) input.putFloat((b.toInt() and 255).toFloat())
        input.rewind()
        val m = eye()
        val out = ByteBuffer.allocateDirect(m.getOutputTensor(0).numBytes()).order(ByteOrder.LITTLE_ENDIAN)
        m.run(input, out)
        JSObject().put("vec", Base64.encodeToString(ByteArray(out.capacity()).also { out.rewind(); out.get(it) }, Base64.NO_WRAP))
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
        work.execute { eye?.close(); eye = null; readers.values.forEach { it.close() }; readers.clear() }
        work.shutdown()
    }
}
