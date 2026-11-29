package si.thebharat.ogtv

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import android.view.animation.PathInterpolator
import android.widget.FrameLayout
import android.widget.ImageView

/**
 * The opening, a plain video over the page while it loads: res/raw/ogtv_intro.mp4 (the website's intro, rendered by
 * scripts/render-tv-intro.mjs), on the TV's own video decoder and drawn by the display hardware on its own layer (a
 * SurfaceView on top), so it plays smoothly however busy the page and YouTube keep the processor (the app's own animated
 * iris lagged on a Fire Stick: about 10 frames a second, by report, 29 Nov 2026).
 *
 * The clip never pauses: OGTV forms, then the clip carries on through a 20 s still of OGTV formed, and as soon as the
 * page's picture is up (pictureReady) it jumps on to the play mark, the press, the flash and the pulse. So OGTV waits
 * formed and the play mark shows once (by request: a pause mid-clip, checked from a busy main thread, landed late and
 * showed the play mark twice). When the clip ends, its last frame (res/drawable-nodpi/ogtv_intro_end.jpg, the same
 * picture) takes over from the video, grows a little and dissolves into the channel itself, with the chime
 * (res/raw/ogtv_chime.ogg): one full-screen picture fading over the video, animated on the render thread. onDone runs
 * when it has gone.
 */
@SuppressLint("ViewConstructor")
class IntroView(context: Context, private val onDone: () -> Unit) : FrameLayout(context), SurfaceHolder.Callback {
    private val end = ImageView(context).apply { scaleType = ImageView.ScaleType.FIT_XY }
    private val video = SurfaceView(context).apply { setZOrderOnTop(true) } // above the page, which loads underneath
    private val tick = Handler(Looper.getMainLooper())
    private var player: MediaPlayer? = null
    private var ready = false
    private var jumped = false
    private var handing = false
    private var finished = false

    init {
        setBackgroundColor(Color.BLACK)
        // the clip's last frame, behind the video until the hand-over (16-bit: a smooth dark picture, half the memory)
        end.setImageBitmap(BitmapFactory.decodeResource(resources, R.drawable.ogtv_intro_end,
            BitmapFactory.Options().apply { inPreferredConfig = Bitmap.Config.RGB_565 }))
        addView(end, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        video.holder.addCallback(this)
        addView(video, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    }

    override fun surfaceCreated(holder: SurfaceHolder) {
        if (finished || player != null) return
        val p = MediaPlayer.create(context, R.raw.ogtv_intro) ?: return finish()
        player = p
        p.setDisplay(holder)
        p.setOnCompletionListener { handOver() }
        p.setOnErrorListener { _, _, _ -> finish(); true }
        p.start()
        tick.post(watch)
    }

    override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {}
    override fun surfaceDestroyed(holder: SurfaceHolder) { if (!handing) finish() } // the app went away mid-opening

    // Once the picture is up, the clip jumps from its still (or from the last moment of the forming, a frame away from
    // it) to the play mark: a late look only means a little more of the same still frame
    private val watch = object : Runnable {
        override fun run() {
            val p = player ?: return
            val pos = try { p.currentPosition } catch (e: IllegalStateException) { return }
            if (ready && !jumped && pos >= STILL_FROM_MS - 40 && pos < STILL_TO_MS - 150) {
                jumped = true
                if (Build.VERSION.SDK_INT >= 26) p.seekTo(STILL_TO_MS.toLong(), MediaPlayer.SEEK_CLOSEST)
                else p.seekTo(STILL_TO_MS) // a key frame is there (the render script puts one)
            }
            if (!finished && !handing) tick.postDelayed(this, 50)
        }
    }

    /** The page's picture is playing: the clip goes on from its still to the press. */
    fun pictureReady() { ready = true }

    /** Ends the intro at once (the app went to the background, or the page failed to load). */
    fun skip() = finish()

    // The clip has ended: its last frame, already behind it, takes over, then grows and dissolves into the channel
    private fun handOver() {
        if (handing || finished) return
        handing = true
        tick.removeCallbacksAndMessages(null)
        video.visibility = View.GONE
        player?.release(); player = null
        setBackgroundColor(Color.TRANSPARENT)
        MediaPlayer.create(context, R.raw.ogtv_chime)?.apply { setOnCompletionListener { release() }; start() }
        end.animate().alpha(0f).scaleX(1.08f).scaleY(1.08f).setDuration(900).setInterpolator(PathInterpolator(.4f, 0f, .2f, 1f))
            .withLayer().withEndAction { finish() }.start()
    }

    private fun finish() {
        if (finished) return
        finished = true
        tick.removeCallbacksAndMessages(null)
        player?.release(); player = null
        onDone()
    }

    companion object {
        // From scripts/render-tv-intro.mjs: the still of OGTV formed runs from STILL_FROM_MS to STILL_TO_MS (a key frame)
        const val STILL_FROM_MS = 2367
        const val STILL_TO_MS = 22383
    }
}
