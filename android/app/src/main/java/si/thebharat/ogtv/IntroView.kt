package si.thebharat.ogtv

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.SurfaceTexture
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.Gravity
import android.view.Surface
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.TextureView
import android.view.View
import android.view.animation.DecelerateInterpolator
import android.view.animation.LinearInterpolator
import android.view.animation.PathInterpolator
import android.widget.FrameLayout
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * The opening, a plain video over the page while it loads: res/raw/ogtv_intro.mp4 (the website's intro, rendered by
 * scripts/render-tv-intro.mjs), on the device's own video decoder.
 *
 * On a TV (app 1.7) it is drawn by the display hardware on its own layer (a SurfaceView on top), so it plays smoothly
 * however busy the page and YouTube keep the processor (the app's own animated iris lagged on a Fire Stick: about 10
 * frames a second, by report, 29 Nov 2026). The clip never pauses: OGTV forms, then the clip carries on through a 20 s
 * still of OGTV formed, and as soon as the page has loaded (pageReady) it jumps on to the play mark, the press, and the
 * website's iris opening onto the static (by request, 29 Nov 2026). As the iris starts (IRIS_MS) the chime plays
 * (res/raw/ogtv_chime.ogg) and onIris asks the page to put its own static up underneath; the clip ends on the static, and
 * the view steps aside onto the page's live static (once the page says it is painted). onDone runs then.
 *
 * On a phone (app 2.0), by request (11 Dec 2026: "first OGTV appears as it is, then ... the play option appears, and
 * then the oval exposition as it was but in sync with music, then it loads the home console"):
 *  1. out of the black, OGTV forms, as the clip has it;
 *  2. OGTV holds, drifting very slowly nearer, while the first programme starts playing, silently, under the clip, until
 *     it has been playing a moment (pictureUp, CLEAR_MS; HOLD_MS at the least, CAP_MS at the most). A gold glow round
 *     OGTV, and a light running round its outlines into the play mark, were tried here the same day and taken out by
 *     request ("remove the glow idea");
 *  3. the clip jumps on to its own play mark appearing in the O, and holds it a moment (the page is
 *     told, onHandOver, so the console starts coming up out of the dark under the clip). The clip's press (the O's
 *     flash and pulse) is left out, by request ("remove the play button press impression"): the clip stops before it;
 *  4. the website's iris (a soft-edged circle opening from just above the middle, its edge lit, over 1.5 s) opens from
 *     that frame onto the console, and the chime starts with it, as the website's bloom does: the chime is ready
 *     ahead (a new player took a moment to start, and the sound came late), and its swell comes as the iris gathers pace;
 *  5. the console's own entrance plays out under it (the page's phoneReveal).
 * The clip is a TextureView here, which the views can fade, scale and cut a hole in (a phone has the power to spare);
 * upright it is its own upright cut (res/raw/ogtv_intro_portrait.mp4, the same timings). A phone's screen isn't the
 * clip's shape: the clip fills it, cropped at its edges, never stretched. A tap goes straight on to the play mark.
 */
@SuppressLint("ViewConstructor")
class IntroView(
    context: Context,
    val portrait: Boolean,
    tappable: Boolean,
    private val phone: Boolean,
    private val onHandOver: () -> Unit,
    private val onIris: () -> Unit,
    private val onDone: () -> Unit,
) : FrameLayout(context), SurfaceHolder.Callback, TextureView.SurfaceTextureListener {
    private val video: View = if (phone) TextureView(context) else SurfaceView(context).apply { setZOrderOnTop(true) } // above the page, which loads underneath
    // A phone's clip in a stage of its own (scaled and faded); a TV's clip alone
    private val stage: View = if (phone) FrameLayout(context).apply {
        addView(video, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    } else video
    private val tick = Handler(Looper.getMainLooper())
    private var player: MediaPlayer? = null
    private var chimer: MediaPlayer? = null
    private var surface: Surface? = null
    private var vw = 0
    private var vh = 0
    private var ready = false
    private var jumped = false
    private var irisSaid = false
    private var painted = false
    private var ended = false
    private var finished = false
    // The phone's opening
    private var shown = false
    private var picture = false
    private var pictureAt = 0L
    private var handed = false
    private var drift: ValueAnimator? = null
    private var irisRun: ValueAnimator? = null
    private var irisT = -1f // the iris's progress, 0 to 1, while it opens (-1 before)
    private val hole = Paint(Paint.ANTI_ALIAS_FLAG).apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_OUT) }
    private val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }

    init {
        setBackgroundColor(Color.BLACK)
        if (phone) {
            (video as TextureView).surfaceTextureListener = this
            stage.alpha = 0f // faded up out of the black once its first frame is in (the clip's ground is a dark gradient, not black)
        } else (video as SurfaceView).holder.addCallback(this)
        addView(stage, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT, Gravity.CENTER))
        if (tappable) setOnClickListener { hurry() }
    }

    // ---------- The clip's surface: a SurfaceView on a TV, a TextureView on a phone ----------

    override fun surfaceCreated(holder: SurfaceHolder) = play { it.setDisplay(holder) }
    override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {}
    override fun surfaceDestroyed(holder: SurfaceHolder) = finish() // the app went away mid-opening

    override fun onSurfaceTextureAvailable(st: SurfaceTexture, width: Int, height: Int) {
        val s = Surface(st)
        surface = s
        play { it.setSurface(s) }
    }
    override fun onSurfaceTextureSizeChanged(st: SurfaceTexture, width: Int, height: Int) {}
    override fun onSurfaceTextureDestroyed(st: SurfaceTexture): Boolean { finish(); return true }
    override fun onSurfaceTextureUpdated(st: SurfaceTexture) {
        if (shown || finished) return
        shown = true // the clip's first frame is on screen: up out of the black
        stage.animate().alpha(1f).setDuration(420).setInterpolator(DecelerateInterpolator()).start()
    }

    private fun play(attach: (MediaPlayer) -> Unit) {
        if (finished || player != null) return
        val p = MediaPlayer.create(context, if (portrait) R.raw.ogtv_intro_portrait else R.raw.ogtv_intro) ?: return finish()
        player = p
        attach(p)
        if (phone) chimer = MediaPlayer.create(context, R.raw.ogtv_chime) // ready ahead, so it sounds on its moment
        p.setOnVideoSizeChangedListener { _, w, h -> vw = w; vh = h; fit() }
        vw = p.videoWidth; vh = p.videoHeight; fit()
        p.setOnCompletionListener { end() }
        p.setOnErrorListener { _, _, _ -> finish(); true }
        if (phone && Build.VERSION.SDK_INT >= 26) { // a phone's starts a moment before the O comes out of the dark: its first 0.75 s is only the dark
            p.setOnSeekCompleteListener { it.setOnSeekCompleteListener(null); if (!finished) { it.start(); tick.post(watch) } }
            p.seekTo(SKIP_MS, MediaPlayer.SEEK_CLOSEST)
            return
        }
        p.start()
        tick.post(watch)
    }

    override fun onSizeChanged(w: Int, h: Int, ow: Int, oh: Int) {
        super.onSizeChanged(w, h, ow, oh)
        post { fit() }
    }

    // The clip fills the screen at its own shape, cropped at the edges (centred): a TV's screen is the clip's shape exactly
    private fun fit() {
        if (vw <= 0 || vh <= 0 || width == 0 || height == 0) return
        val s = max(width / vw.toFloat(), height / vh.toFloat())
        val lp = stage.layoutParams as LayoutParams
        val nw = (vw * s).roundToInt(); val nh = (vh * s).roundToInt()
        if (lp.width != nw || lp.height != nh) { lp.width = nw; lp.height = nh; lp.gravity = Gravity.CENTER; stage.layoutParams = lp }
    }

    // A TV: once the page has loaded, the clip jumps from its still (or from the last moment of the forming, a frame away
    // from it) to the play mark: a late look only means a little more of the same still frame. As it reaches the iris, the
    // chime, and the page is told. A phone: the drift once OGTV has formed, the jump once the picture is up, the hand-over
    // and the iris once the clip's play mark is up (before its press)
    private val watch = object : Runnable {
        override fun run() {
            val p = player ?: return
            val pos = try { p.currentPosition } catch (e: IllegalStateException) { return }
            if (phone) {
                if (drift == null && pos >= FORMED_MS) driftIn()
                val clear = picture && SystemClock.uptimeMillis() - pictureAt >= CLEAR_MS
                if (!jumped && pos >= HOLD_MS && (clear || pos >= CAP_MS)) jump()
                if (jumped && !handed && pos >= HAND_MS) { handed = true; onHandOver() } // the console starts coming up under the clip
                if (jumped && irisT < 0 && pos >= OPEN_MS) iris()
                if (!finished && irisT < 0) tick.postDelayed(this, if (jumped) 10 else 30) // finely near the iris, which the chime keeps time with
                return
            }
            if (ready && !jumped && pos >= STILL_FROM_MS - 40 && pos < STILL_TO_MS - 150) {
                jumped = true
                if (Build.VERSION.SDK_INT >= 26) p.seekTo(STILL_TO_MS.toLong(), MediaPlayer.SEEK_CLOSEST)
                else p.seekTo(STILL_TO_MS) // a key frame is there (the render script puts one)
            }
            if (!irisSaid && pos >= IRIS_MS) iris()
            if (!finished) tick.postDelayed(this, 30)
        }
    }

    private fun iris() {
        if (phone) return openIris()
        if (irisSaid) return
        irisSaid = true
        MediaPlayer.create(context, R.raw.ogtv_chime)?.apply { setOnCompletionListener { release() }; start() }
        setBackgroundColor(Color.TRANSPARENT) // the page draws its static under the clip from now on, ready for the hand-over
        onIris()
    }

    // ---------- The phone's opening ----------

    // OGTV formed: towards the viewer, very slowly, while it waits for the picture (still, it would look stuck)
    private fun driftIn() {
        val v = stage
        drift = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = CAP_MS - FORMED_MS
            interpolator = LinearInterpolator()
            addUpdateListener { val s = 1f + DRIFT * (it.animatedValue as Float); v.scaleX = s; v.scaleY = s }
            start()
        }
    }

    /** The page's first programme is playing (silently, under the clip): the opening can go on, CLEAR_MS on. */
    fun pictureUp() { if (!picture) { picture = true; pictureAt = SystemClock.uptimeMillis() } }

    // On to the clip's play mark appearing in the O
    private fun jump() {
        if (jumped || finished) return
        jumped = true
        val p = player ?: return
        try { // seeking to a moment exactly is Android 8's; before it (5 to 7) that call crashed the app, so the plain seek, to the key frame the render script puts there
            if (Build.VERSION.SDK_INT >= 26) p.seekTo(STILL_TO_MS.toLong(), MediaPlayer.SEEK_CLOSEST) else p.seekTo(STILL_TO_MS)
        } catch (e: IllegalStateException) {}
    }

    // The iris, as the website's: a hole with a soft edge (FEATHER) opening from just above the middle (IRIS_Y) to 66% of the
    // screen's longer side, over 1.5 s after a tenth of a second, on the curve the website uses, its edge lit (a cream
    // line, gold light outside it, blue inside, coming and going as the website's does); the clip's last frame stays round
    // it, fading as it goes. The chime starts with it
    private fun openIris() {
        if (irisT >= 0f || finished) return
        irisT = 0f
        tick.removeCallbacksAndMessages(null)
        try { player?.pause() } catch (e: IllegalStateException) {} // the clip holds its last frame (the sideways clip would go on into its own iris)
        chimer?.let { c -> chimer = null; c.setOnCompletionListener { it.release() }; try { c.start() } catch (e: IllegalStateException) { c.release() } }
        if (!handed) { handed = true; onHandOver() }
        setBackgroundColor(Color.TRANSPARENT)
        val ease = PathInterpolator(.6f, 0f, .2f, 1f)
        irisRun = ValueAnimator.ofFloat(0f, 1f).apply {
            startDelay = 100
            duration = 1500
            interpolator = LinearInterpolator()
            addUpdateListener {
                val t = it.animatedValue as Float
                irisT = ease.getInterpolation(t)
                ringA = when { t < .12f -> t / .12f; t < .7f -> 1f - .2f * (t - .12f) / .58f; else -> .8f * (1f - (t - .7f) / .3f) }
                stage.alpha = 1f - .85f * irisT
                invalidate()
            }
            addListener(object : AnimatorListenerAdapter() { override fun onAnimationEnd(animation: Animator) = finish() })
            start()
        }
    }
    private var ringA = 0f

    override fun dispatchDraw(c: Canvas) {
        if (irisT < 0f || !phone) return super.dispatchDraw(c)
        val w = width.toFloat(); val h = height.toFloat()
        val d = resources.displayMetrics.density
        val cx = w / 2f; val cy = h * IRIS_Y
        val feather = FEATHER_DP * d
        val full = .66f * max(w, h)
        val inner = -feather + (full + feather) * irisT // the hole's clear part, as the website's --iris (from -90px)
        val outer = inner + feather
        val layer = c.saveLayer(0f, 0f, w, h, null)
        super.dispatchDraw(c)
        if (outer > .5f) {
            hole.shader = if (inner > 0f) RadialGradient(cx, cy, outer, intArrayOf(Color.BLACK, Color.BLACK, Color.TRANSPARENT), floatArrayOf(0f, inner / outer, 1f), Shader.TileMode.CLAMP)
            else RadialGradient(cx, cy, outer, intArrayOf(Color.argb((255 * outer / feather).roundToInt().coerceIn(0, 255), 0, 0, 0), Color.TRANSPARENT), null, Shader.TileMode.CLAMP)
            c.drawCircle(cx, cy, outer, hole)
        }
        c.restoreToCount(layer)
        val r = full * irisT // the lit edge, as the website's ring
        if (ringA > .01f && r > 1f) {
            ring.strokeWidth = 3f * d
            for (k in 1..9) { // gold light outside it, blue inside, fading away from the line
                val f = (1f - k / 10f).let { it * it }
                ring.color = Color.argb((255 * .45f * f * ringA).roundToInt(), 242, 160, 61); c.drawCircle(cx, cy, r + k * 3f * d, ring)
                if (r - k * 3f * d > 0f) { ring.color = Color.argb((255 * .35f * f * ringA).roundToInt(), 120, 210, 255); c.drawCircle(cx, cy, r - k * 3f * d, ring) }
            }
            ring.strokeWidth = 1.5f * d
            ring.color = Color.argb((255 * .9f * ringA).roundToInt(), 255, 236, 210); c.drawCircle(cx, cy, r, ring)
        }
    }

    /** A tap, or Back: a phone goes straight on to the play mark and the iris; a TV's opening simply ends. */
    fun hurry() { if (!phone) return finish(); if (!jumped) jump() }

    /** The page has loaded (its static can come up): the clip goes on from its still to the press and the iris. */
    fun pageReady() { ready = true }

    /** The page's static has been painted under the clip: the clip can give way to it. */
    fun pagePainted() { painted = true; if (ended && !phone) finish() }

    // The clip has ended. A TV's ends on the static: it gives way once the page's own static is on screen under it (its last
    // frame, snow, stays meanwhile), or after 1.5 s at most. Stepping aside at once showed a second of black on a Fire Stick:
    // the page, hidden till then, had yet to draw its static. A phone's iris begins before its clip ends
    private fun end() {
        if (ended || finished) return
        ended = true
        if (phone) { openIris(); return }
        if (painted) finish() else tick.postDelayed({ finish() }, 1500)
    }

    /** Ends the intro at once (the app went to the background, the phone was turned, or the page failed to load). */
    fun skip() = finish()

    // The opening is over (or was cut short): the view goes, onto the page underneath
    private fun finish() {
        if (finished) return
        finished = true
        tick.removeCallbacksAndMessages(null)
        drift?.cancel()
        irisRun?.removeAllListeners(); irisRun?.cancel()
        stage.animate().cancel()
        irisT = -1f
        if (!irisSaid) { irisSaid = true; if (!phone) onIris() } // cut short: a TV's page still takes over on its static (a phone's is told by onDone)
        chimer?.release(); chimer = null // not played (cut short): the one playing lets itself go when it ends
        stage.visibility = View.GONE
        setBackgroundColor(Color.TRANSPARENT)
        player?.release(); player = null
        surface?.release(); surface = null
        onDone()
    }

    companion object {
        // From scripts/render-tv-intro.mjs: the still of OGTV formed runs from STILL_FROM_MS to STILL_TO_MS (a key frame);
        // the iris starts to open at IRIS_MS. The upright cut has the same timings, and ends there
        const val STILL_FROM_MS = 2367
        const val STILL_TO_MS = 22383
        const val IRIS_MS = 23717

        // The phone's opening, in the clip's time (from SKIP_MS: before it the clip is dark). OGTV's V lands at about 1.6 s
        // and its colour fringes settle by 1.9 s (FORMED_MS); it holds till HOLD_MS at the least, a beat once formed, and
        // CAP_MS at the most (the console then comes up on its static). The play mark
        // appears from STILL_TO_MS and is up by 22.8 s; the clip's press would begin at 23.37 s (its flash): the iris opens just
        // before it, at OPEN_MS, and the page is told HAND_MS (the website's 350 ms ahead of its iris)
        const val SKIP_MS = 550L
        const val FORMED_MS = 1900L
        const val HOLD_MS = 3000
        const val CAP_MS = 14000L
        const val OPEN_MS = 23300
        const val HAND_MS = OPEN_MS - 350
        // YouTube's own title and pause mark show over a programme for its first seconds of play (a phone's player shows
        // them whatever the page asks): OGTV holds on a little after the picture starts, so the console comes up on it clear
        const val CLEAR_MS = 800L
        const val DRIFT = .035f
        const val IRIS_Y = .46f       // the iris's middle, as the website's (50% 46%)
        const val FEATHER_DP = 90f    // its soft edge, as the website's 90px

    }
}
