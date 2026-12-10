package si.thebharat.ogtv

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import android.view.animation.PathInterpolator
import android.widget.FrameLayout
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * The opening, a plain video over the page while it loads: res/raw/ogtv_intro.mp4 (the website's intro, rendered by
 * scripts/render-tv-intro.mjs), on the device's own video decoder and drawn by the display hardware on its own layer (a
 * SurfaceView on top), so it plays smoothly however busy the page and YouTube keep the processor (the app's own animated
 * iris lagged on a Fire Stick: about 10 frames a second, by report, 29 Nov 2026).
 *
 * The clip never pauses: OGTV forms, then the clip carries on through a 20 s still of OGTV formed, and as soon as the
 * page has loaded (pageReady) it jumps on to the play mark, the press, and the website's iris opening onto the static
 * (by request, 29 Nov 2026: "the circular exposition will expose the glitch first"). As the iris starts (IRIS_MS) the
 * chime plays (res/raw/ogtv_chime.ogg) and onIris asks the page to put its own static up underneath; the clip ends on the
 * static, and the view steps aside onto the page's live static (once the page says it is painted), out of which the
 * channel comes once its picture is up. onDone runs then.
 *
 * Upright on a phone (app 2.0) the clip is its own upright cut (res/raw/ogtv_intro_portrait.mp4, the same timings), which
 * ends at the press: there the iris is opened here, natively, from the clip's last frame onto the page itself, the
 * console (the static is in its picture at the top, not the whole screen). A phone's screen isn't the clip's shape: the
 * clip fills it, cropped at its edges, never stretched. A tap skips the opening on a phone.
 */
@SuppressLint("ViewConstructor")
class IntroView(context: Context, val portrait: Boolean, tappable: Boolean, private val onIris: () -> Unit, private val onDone: () -> Unit) : FrameLayout(context), SurfaceHolder.Callback {
    private val video = SurfaceView(context).apply { setZOrderOnTop(true) } // above the page, which loads underneath
    private val tick = Handler(Looper.getMainLooper())
    private var player: MediaPlayer? = null
    private var vw = 0
    private var vh = 0
    private var ready = false
    private var jumped = false
    private var irisSaid = false
    private var painted = false
    private var ended = false
    private var finished = false
    private var iris: Iris? = null
    private var irisRun: ValueAnimator? = null

    init {
        setBackgroundColor(Color.BLACK)
        video.holder.addCallback(this)
        addView(video, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT, Gravity.CENTER))
        if (tappable) setOnClickListener { skip() }
    }

    override fun surfaceCreated(holder: SurfaceHolder) {
        if (finished || player != null) return
        val p = MediaPlayer.create(context, if (portrait) R.raw.ogtv_intro_portrait else R.raw.ogtv_intro) ?: return finish()
        player = p
        p.setDisplay(holder)
        p.setOnVideoSizeChangedListener { _, w, h -> vw = w; vh = h; fit() }
        vw = p.videoWidth; vh = p.videoHeight; fit()
        p.setOnCompletionListener { end() }
        p.setOnErrorListener { _, _, _ -> finish(); true }
        p.start()
        tick.post(watch)
    }

    override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {}
    override fun surfaceDestroyed(holder: SurfaceHolder) { if (iris == null) finish() } // the app went away mid-opening

    override fun onSizeChanged(w: Int, h: Int, ow: Int, oh: Int) {
        super.onSizeChanged(w, h, ow, oh)
        post { fit() }
    }

    // The clip fills the screen at its own shape, cropped at the edges (centred): a TV's screen is the clip's shape exactly
    private fun fit() {
        if (vw <= 0 || vh <= 0 || width == 0 || height == 0) return
        val s = max(width / vw.toFloat(), height / vh.toFloat())
        val lp = video.layoutParams as LayoutParams
        val nw = (vw * s).roundToInt(); val nh = (vh * s).roundToInt()
        if (lp.width != nw || lp.height != nh) { lp.width = nw; lp.height = nh; lp.gravity = Gravity.CENTER; video.layoutParams = lp }
    }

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
            if (!irisSaid && pos >= IRIS_MS - (if (portrait) 40 else 0)) iris()
            if (!finished) tick.postDelayed(this, 30)
        }
    }

    private fun iris() {
        if (irisSaid) return
        irisSaid = true
        MediaPlayer.create(context, R.raw.ogtv_chime)?.apply { setOnCompletionListener { release() }; start() }
        setBackgroundColor(Color.TRANSPARENT) // the page draws its static under the clip from now on, ready for the hand-over
        onIris()
        if (portrait) openIris()
    }

    /** The page has loaded (its static can come up): the clip goes on from its still to the press and the iris. */
    fun pageReady() { ready = true }

    /** The page's static has been painted under the clip: the clip can give way to it. */
    fun pagePainted() { painted = true; if (ended && !portrait) finish() }

    // The clip has ended on the static: it gives way once the page's own static is on screen under it (its last frame,
    // snow, stays meanwhile), or after 1.5 s at most. Stepping aside at once showed a second of black on a Fire Stick:
    // the page, hidden till then, had yet to draw its static. Upright, the clip ends at the press: the iris opens here
    private fun end() {
        if (ended || finished) return
        ended = true
        if (portrait) { iris(); return }
        if (painted) finish() else tick.postDelayed({ finish() }, 1500)
    }

    // Upright: the clip's last frame (OGTV, the play mark's pulse) over the page, and a circle opening out of its middle
    // onto the console, its edge lit gold, as the website's iris opens; the frame fades as it goes
    private fun openIris() {
        val frame = try {
            BitmapFactory.decodeResource(resources, R.drawable.ogtv_intro_portrait_end, BitmapFactory.Options().apply { inPreferredConfig = Bitmap.Config.RGB_565; inSampleSize = 2 })
        } catch (e: Throwable) { null }
        val v = Iris(context, frame)
        iris = v
        addView(v, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        video.visibility = View.GONE
        try { player?.pause() } catch (e: IllegalStateException) {}
        irisRun = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 1500
            interpolator = PathInterpolator(.4f, 0f, .2f, 1f)
            addUpdateListener { v.t = it.animatedValue as Float; v.invalidate() }
            addListener(object : AnimatorListenerAdapter() { override fun onAnimationEnd(animation: Animator) = finish() })
            start()
        }
    }

    /** Ends the intro at once (the app went to the background, a tap, or the page failed to load). */
    fun skip() = finish()

    // The clip has ended on the static (or the opening was cut short): the view goes, onto the page underneath
    private fun finish() {
        if (finished) return
        finished = true
        tick.removeCallbacksAndMessages(null)
        irisRun?.removeAllListeners(); irisRun?.cancel()
        if (!irisSaid) { irisSaid = true; onIris() } // cut short: the page still takes over on its static
        video.visibility = View.GONE
        iris?.let { removeView(it) }
        setBackgroundColor(Color.TRANSPARENT)
        player?.release(); player = null
        onDone()
    }

    // The iris: the frame drawn everywhere outside a growing circle (an inverse path clip), the gold edge on the circle
    private class Iris(context: Context, private val frame: Bitmap?) : View(context) {
        var t = 0f
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
        private val edge = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; color = 0xFFF2A03D.toInt() }
        private val hole = Path()
        private val src = Rect()
        private val dst = Rect()

        override fun onDraw(c: Canvas) {
            val w = width.toFloat(); val h = height.toFloat()
            val r = hypot(w, h) / 2f * t
            hole.reset(); hole.fillType = Path.FillType.INVERSE_WINDING; hole.addCircle(w / 2, h / 2, r, Path.Direction.CW)
            c.save(); c.clipPath(hole)
            paint.alpha = (255 * (1f - .85f * t)).roundToInt()
            if (frame != null) {
                val s = max(w / frame.width, h / frame.height) // cropped to fill, as the clip was
                val cw = (w / s).roundToInt(); val ch = (h / s).roundToInt()
                src.set((frame.width - cw) / 2, (frame.height - ch) / 2, (frame.width + cw) / 2, (frame.height + ch) / 2)
                dst.set(0, 0, width, height)
                c.drawBitmap(frame, src, dst, paint)
            } else { paint.color = Color.BLACK; c.drawRect(0f, 0f, w, h, paint) }
            c.restore()
            if (t in 0.001f..0.98f) {
                val d = resources.displayMetrics.density
                edge.strokeWidth = d * (1.2f + 4f * (1f - t)); edge.alpha = (210 * (1f - t)).roundToInt()
                c.drawCircle(w / 2, h / 2, r, edge)
            }
        }
    }

    companion object {
        // From scripts/render-tv-intro.mjs: the still of OGTV formed runs from STILL_FROM_MS to STILL_TO_MS (a key frame);
        // the iris starts to open at IRIS_MS. The upright cut has the same timings and ends at IRIS_MS
        const val STILL_FROM_MS = 2367
        const val STILL_TO_MS = 22383
        const val IRIS_MS = 23717
    }
}
