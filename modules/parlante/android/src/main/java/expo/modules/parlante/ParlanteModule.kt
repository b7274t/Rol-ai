package expo.modules.parlante

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.util.Base64
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executors
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

private const val TASA = 24000
private const val TROZO = TASA / 1000 * 80 * 2 // 80 ms de PCM mono de 16 bits: cada cuánto se avisa el volumen

/** Reproduce PCM de 16 bits a 24000 Hz a medida que llega. expo-audio solo reproduce archivos ya terminados. */
class ParlanteModule : Module() {
  private class Pista(val track: AudioTrack) { var cuadros = 0 }

  private val hilo = Executors.newSingleThreadExecutor() // todo el sonido pasa en orden por acá
  @Volatile private var sonando: Pista? = null

  override fun definition() = ModuleDefinition {
    Name("Parlante")
    Events("volumen")

    Function("empezar") {
      parar()
      sonando = Pista(nueva())
    }

    Function("agregar") { base64: String ->
      val p = sonando
      hilo.execute { if (p != null) escribir(p, Base64.decode(base64, Base64.DEFAULT)) }
    }

    // Se resuelve cuando terminó de sonar todo.
    AsyncFunction("terminar") { promesa: Promise ->
      val p = sonando
      hilo.execute {
        if (p != null && p === sonando) {
          val falta = (p.cuadros - p.track.playbackHeadPosition) * 1000L / TASA + 120
          p.track.stop() // deja sonar lo que quedó en el búfer
          val hasta = System.currentTimeMillis() + falta
          while (p === sonando && System.currentTimeMillis() < hasta) Thread.sleep(20)
          if (p === sonando) { sonando = null; p.track.release() }
        }
        promesa.resolve(null)
      }
    }

    Function("parar") { parar() }

    OnDestroy {
      parar()
      hilo.shutdown()
    }
  }

  private fun nueva(): AudioTrack {
    val formato = AudioFormat.Builder().setSampleRate(TASA).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build()
    val minimo = AudioTrack.getMinBufferSize(TASA, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)
    return AudioTrack.Builder()
      .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
      .setAudioFormat(formato)
      .setBufferSizeInBytes(max(minimo, TROZO * 3)) // empieza a sonar cuando se llena: un cuarto de segundo de margen
      .setTransferMode(AudioTrack.MODE_STREAM)
      .build().apply { play() }
  }

  private fun escribir(p: Pista, pcm: ByteArray) {
    var i = 0
    while (i < pcm.size && p === sonando) {
      val n = p.track.write(pcm, i, min(TROZO, pcm.size - i))
      if (n <= 0) return // la pararon o falló el audio
      p.cuadros += n / 2
      sendEvent("volumen", mapOf("valor" to volumen(pcm, i, n)))
      i += n
    }
  }

  private fun volumen(pcm: ByteArray, desde: Int, n: Int): Double {
    var suma = 0.0
    for (j in desde until desde + n - 1 step 2) {
      val x = ((pcm[j + 1].toInt() shl 8) or (pcm[j].toInt() and 0xff)) / 32768.0
      suma += x * x
    }
    return min(1.0, sqrt(suma / max(1, n / 2)) * 5)
  }

  private fun parar() {
    val p = sonando ?: return
    sonando = null
    p.track.pause()
    p.track.flush()
    hilo.execute { p.track.release() } // después de lo que esté escribiendo
  }
}
