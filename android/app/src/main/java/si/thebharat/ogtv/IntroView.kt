package si.thebharat.ogtv

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import android.widget.FrameLayout

/**
 * The opening, a plain video over the page while it loads: res/raw/ogtv_intro.mp4 (the website's intro, rendered by
 * scripts/render-tv-intro.mjs), on the TV's own video decoder and drawn by the display hardware on its own layer (a
 * SurfaceView on top), so it plays smoothly however busy the page and YouTube keep the processor (the app's own animated
 * iris lagged on a Fire Stick: about 10 frames a second, by report, 29 Nov 2026).
 *
 * The clip never pauses: OGTV forms, then the clip carries on through a 20 s still of OGTV formed, and as soon as the
 * page has loaded (pageReady) it jumps on to the play mark, the press, and the website's iris opening onto the static
 * (by request, 29 Nov 2026: "the circular exposition will expose the glitch first"). As the iris starts (IRIS_MS) the
 * chime plays (res/raw/ogtv_chime.ogg) and onIris asks the page to put its own static up underneath; the clip ends on the
 * static, and the view steps aside onto the page's live static (once the page says it is painted), out of which the
 * channel comes once its picture is up. onDone runs then.
 */
@SuppressLint("ViewConstructor")
class IntroView(context: Context, private val onIris: () -> Unit, private val onDone: () -> Unit) : FrameLayout(context), SurfaceHolder.Callback {
    private val video = SurfaceView(context).apply { setZOrderOnTop(true) } // above the page, which loads underneath
    private val tick = Handler(Looper.getMainLooper())
    private var player: MediaPlayer? = null
    private var ready = false
    private var jumped = false
    private var irisSaid = false
    private var painted = false
    private var ended = false
    private var finished = false

    init {
        setBackgroundColor(Color.BLACK)
        video.holder.addCallback(this)
        addView(video, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    }

    override fun surfaceCreated(holder: SurfaceHolder) {
        if (finished || player != null) return
        val p = MediaPlayer.create(context, R.raw.ogtv_intro) ?: return finish()
        player = p
        p.setDisplay(holder)
        p.setOnCompletionListener { end() }
        p.setOnErrorListener { _, _, _ -> finish(); true }
        p.start()
        tick.post(watch)
    }

    override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {}
    override fun surfaceDestroyed(holder: SurfaceHolder) = finish() // the app went away mid-opening

    // Once the page has loaded, the clip jumps from its still (or from the last moment of the forming, a frame away from
    // it) to the play mark: a late look only means a little more of the same still frame. As it reaches the iris, the
    // chime, and the page is told
    private val watch = object : Runnable {
        override fun run() {
            val p = player ?: return
            val pos = try { p.currentPosition } catch (e: IllegalStateException) { return }
            if (ready && !jumped && pos >= STILL_FROM_MS - 40 && pos < STILL_TO_MS - 150) {
                jumped = true
                if (Build.VERSION.SDK_INT >= 26) p.seekTo(STILL_TO_MS.toLong(), MediaPlayer.SEEK_CLOSEST)
                else p.seekTo(STILL_TO_MS) // a key frame is there (the render script puts one)
            }
            if (!irisSaid && pos >= IRIS_MS) {
                irisSaid = true
                MediaPlayer.create(context, R.raw.ogtv_chime)?.apply { setOnCompletionListener { release() }; start() }
                setBackgroundColor(Color.TRANSPARENT) // the page draws its static under the clip from now on, ready for the hand-over
                onIris()
            }
            if (!finished) tick.postDelayed(this, 30)
        }
    }

    /** The page has loaded (its static can come up): the clip goes on from its still to the press and the iris. */
    fun pageReady() { ready = true }

    /** The page's static has been painted under the clip: the clip can give way to it. */
    fun pagePainted() { painted = true; if (ended) finish() }

    // The clip has ended on the static: it gives way once the page's own static is on screen under it (its last frame,
    // snow, stays meanwhile), or after 1.5 s at most. Stepping aside at once showed a second of black on a Fire Stick:
    // the page, hidden till then, had yet to draw its static
    private fun end() {
        if (ended || finished) return
        ended = true
        if (painted) finish() else tick.postDelayed({ finish() }, 1500)
    }

    /** Ends the intro at once (the app went to the background, or the page failed to load). */
    fun skip() = finish()

    // The clip has ended on the static (or the opening was cut short): the view goes, onto the page underneath
    private fun finish() {
        if (finished) return
        finished = true
        tick.removeCallbacksAndMessages(null)
        if (!irisSaid) { irisSaid = true; onIris() } // cut short: the page still takes over on its static
        video.visibility = View.GONE
        setBackgroundColor(Color.TRANSPARENT)
        player?.release(); player = null
        onDone()
    }

    companion object {
        // From scripts/render-tv-intro.mjs: the still of OGTV formed runs from STILL_FROM_MS to STILL_TO_MS (a key frame);
        // the iris starts to open at IRIS_MS
        const val STILL_FROM_MS = 2367
        const val STILL_TO_MS = 22383
        const val IRIS_MS = 23717
    }
}
