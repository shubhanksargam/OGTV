package si.thebharat.ogtv

import android.annotation.SuppressLint
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffColorFilter
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.random.Random

/**
 * No internet: OGTV's own retro TV, with no signal (by request, 12 Dec 2026: "a page for no connection with glitch tv screen on";
 * full-screen snow with a green readout was "not classy at all"; then "the correct logo of ogtv in the glitch screen ... and ogtv
 * retro tv in the screen too"). The set is the website's own (res/drawable-nodpi/offline_set.webp: the walnut cabinet, the brass
 * panel with OGTV's badge and its readout saying NO SIGNAL, the knobs), made from the site by scripts/render-offline-art.mjs, as
 * is OGTV's ident (offline_ident.png). In its tube the static plays as the site's does on a change of channel: bright snow that
 * jumps about, the ident faint in it, a band rolling down, now and then a tear, the scanlines and the dark edges. On the console's
 * deep dark, beside or under the set, the words in the interlude's manner: NO SIGNAL in spaced gold over a short gold rule, You're
 * offline in light type, a quiet line, and the time to the next try (MainActivity tries again by itself, waiting longer each time).
 * A phone has a slim Try again; on a TV, OK tries. It stays up while a try is made, so nothing flickers between tries; the page
 * coming in takes it away.
 */
@SuppressLint("ViewConstructor")
class OfflineView(context: Context, private val tv: Boolean, onRetry: () -> Unit) : FrameLayout(context) {
    private val dp = resources.displayMetrics.density
    private val glitch = Glitch(context)
    private val panel = LinearLayout(context)
    private val texts = mutableListOf<TextView>()
    private val rule = View(context)
    private val note: TextView
    private val when_: TextView
    private val tick = Handler(Looper.getMainLooper())
    private var retryAt = 0L // when the app tries again by itself (uptime); 0 while a try is being made
    private var side: Boolean? = null // the words beside the set (a phone sideways, a TV), or under it; null until first measured

    init {
        setBackgroundColor(GROUND)
        isClickable = true // nothing reaches the page underneath
        visibility = GONE
        addView(glitch, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        panel.orientation = LinearLayout.VERTICAL
        val k = if (tv) 1.35f else 1f // a TV is read from across the room
        fun text(s: String?, size: Float, face: Typeface, color: Int, spacing: Float, caps: Boolean, top: Float) = TextView(context).apply {
            if (s != null) text = s
            textSize = size * k; typeface = face; setTextColor(color); letterSpacing = spacing; isAllCaps = caps; includeFontPadding = false
            setLineSpacing(0f, 1.32f)
            panel.addView(this, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = (top * dp).toInt() })
            texts.add(this)
        }
        val medium = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        val light = Typeface.create("sans-serif-light", Typeface.NORMAL)
        text(context.getString(R.string.no_signal), 11f, medium, GOLD, .42f, true, 0f)
        panel.addView(rule, LinearLayout.LayoutParams((28 * dp * k).toInt(), dp.roundToInt().coerceAtLeast(1)).apply { topMargin = (12 * dp).toInt() })
        rule.setBackgroundColor(GOLD); rule.alpha = .55f
        text(context.getString(R.string.offline_title), 26f, light, INK, .01f, false, 16f)
        note = text(context.getString(R.string.offline_note), 13.5f, light, 0x99F4F1EC.toInt(), .01f, false, 10f)
        note.maxWidth = ((if (tv) 420 else 270) * dp).toInt() // two even lines rather than one long and a word left over
        when_ = text(null, 10.5f, medium, 0x73F4F1EC, .24f, true, 16f)
        if (!tv) panel.addView(Button(context).apply {
            text = context.getString(R.string.try_again); isAllCaps = true; textSize = 11.5f; letterSpacing = .16f; typeface = medium
            setTextColor(GOLD); stateListAnimator = null; minWidth = 0; minimumWidth = 0
            val pill = GradientDrawable().apply { setColor(Color.TRANSPARENT); cornerRadius = 99 * dp; setStroke((1.2f * dp).roundToInt().coerceAtLeast(1), 0xCCF2A03D.toInt()) }
            background = RippleDrawable(ColorStateList.valueOf(0x33F2A03D), pill, GradientDrawable().apply { setColor(Color.WHITE); cornerRadius = 99 * dp })
            setPadding((28 * dp).toInt(), 0, (28 * dp).toInt(), 0)
            setOnClickListener { onRetry() }
        }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, (42 * dp).toInt()).apply { topMargin = (22 * dp).toInt() })
        addView(panel, LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT))
    }

    // The words beside the set when the room is wide, under it otherwise; in either, the pair is centred as one
    override fun onMeasure(wSpec: Int, hSpec: Int) {
        super.onMeasure(wSpec, hSpec)
        val w = measuredWidth; val h = measuredHeight
        if (w <= 0 || h <= 0) return
        val wide = w > h * 1.25f
        if (wide != side) {
            side = wide
            val g = if (wide) Gravity.START else Gravity.CENTER_HORIZONTAL
            panel.gravity = g
            texts.forEach { it.gravity = g }
            for (i in 0 until panel.childCount) (panel.getChildAt(i).layoutParams as LinearLayout.LayoutParams).gravity = g
        }
        val maxW = if (wide) (w * .34f).toInt() else min(w - (48 * dp).toInt(), (400 * dp).toInt())
        panel.measure(MeasureSpec.makeMeasureSpec(maxW, MeasureSpec.AT_MOST), MeasureSpec.makeMeasureSpec(h, MeasureSpec.AT_MOST))
    }

    override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
        val w = r - l; val h = b - t
        glitch.layout(0, 0, w, h)
        val pw = panel.measuredWidth; val ph = panel.measuredHeight
        val s = glitch.set
        if (side == true) {
            val sw = min(min(w * .54f, h * .74f * SET_ASPECT), 800 * dp); val sh = sw / SET_ASPECT
            val gap = (if (tv) 56 else 36) * dp
            val x0 = (w - (sw + gap + pw)) / 2
            s.set(x0, (h - sh) / 2, x0 + sw, (h + sh) / 2)
            val px = (x0 + sw + gap).roundToInt(); val py = ((h - ph) / 2f).roundToInt()
            panel.layout(px, py, px + pw, py + ph)
        } else {
            val sw = min(w * .94f, 620 * dp); val sh = sw / SET_ASPECT
            val gap = 30 * dp
            val y0 = (h - (sh + gap + ph)) / 2
            s.set((w - sw) / 2, y0, (w + sw) / 2, y0 + sh)
            val px = ((w - pw) / 2f).roundToInt(); val py = (y0 + sh + gap).roundToInt()
            panel.layout(px, py, px + pw, py + ph)
        }
        glitch.placed()
    }

    /** Up, with the time until the app tries again by itself; or down (the page has come) */
    fun show(on: Boolean, nextTryMs: Long = 0) {
        val was = visibility == VISIBLE
        if (on) retryAt = SystemClock.uptimeMillis() + nextTryMs
        visibility = if (on) VISIBLE else GONE
        glitch.running = on
        tick.removeCallbacksAndMessages(null)
        if (on) {
            if (!was) { alpha = 0f; animate().alpha(1f).setDuration(600).start(); panel.translationY = 10 * dp; panel.animate().translationY(0f).setDuration(800).start() }
            tick.post(update)
        }
    }

    /** A try is being made now: it stays up, and says so */
    fun trying() { retryAt = 0L; update.run() }

    // The time to the next try, as the interlude counts down to the next programme
    private val update = object : Runnable {
        override fun run() {
            tick.removeCallbacks(this)
            val left = ((retryAt - SystemClock.uptimeMillis() + 999) / 1000).toInt()
            val now = if (retryAt == 0L || left <= 0) context.getString(R.string.offline_trying) else context.getString(R.string.offline_in, left)
            when_.text = if (tv) now + "  ·  " + context.getString(R.string.offline_ok) else now
            if (visibility == VISIBLE) tick.postDelayed(this, 250)
        }
    }

    // The room and the set: the dark, a faint light from the tube, the set's picture, and in its tube the static (a few frames of
    // noise made once, tiled as grain and moved about; nothing is drawn grain by grain), the band, the ident, the scanlines and the
    // tube's dark edges. The pictures are read at about the size they are drawn (a TV stick has little memory to spare)
    private class Glitch(context: Context) : View(context) {
        val set = RectF()
        private val tube = RectF()
        private val dp = context.resources.displayMetrics.density
        private var setPic: Bitmap? = null
        private var ident: Bitmap? = null
        private val picPaint = Paint().apply { isFilterBitmap = true }
        private val dst = RectF()
        private val grain = List(5) {
            val n = 96; val px = IntArray(n * n)
            for (i in px.indices) { val g = 55 + Random.nextInt(201); px[i] = Color.rgb(g, g, g) }
            Bitmap.createBitmap(px, n, n, Bitmap.Config.RGB_565)
        }
        private val grainPaints = grain.map { Paint().apply { isFilterBitmap = false; alpha = 225; shader = BitmapShader(it, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT) } }
        private val move = Matrix()
        private val scan = Paint().apply {
            val period = (2.4f * dp).roundToInt().coerceAtLeast(3); val px = IntArray(period) { if (it < (period + 2) / 3) 0x40000000 else 0 }
            shader = BitmapShader(Bitmap.createBitmap(px, 1, period, Bitmap.Config.ARGB_8888), Shader.TileMode.REPEAT, Shader.TileMode.REPEAT)
        }
        private val band = Paint(); private val bandMove = Matrix(); private var bandH = 0f
        private val shade = Paint(); private val glow = Paint()
        private val clip = Path()
        private val identPaint = Paint().apply { isFilterBitmap = true; alpha = 115 } // the site's .45
        private val red = Paint().apply { isFilterBitmap = true; alpha = 80; colorFilter = PorterDuffColorFilter(0xFFFF5050.toInt(), PorterDuff.Mode.SRC_IN) }
        private val cyan = Paint().apply { isFilterBitmap = true; alpha = 80; colorFilter = PorterDuffColorFilter(0xFF50C8FF.toInt(), PorterDuff.Mode.SRC_IN) }
        private var k = 0
        var running = false
            set(v) { field = v; if (v) postInvalidateOnAnimation() }

        // The set's place is known (OfflineView.onLayout): the tube in it, and the pictures read for that size
        fun placed() {
            if (set.isEmpty) return
            tube.set(set.left + set.width() * TUBE_L, set.top + set.height() * TUBE_T, set.left + set.width() * TUBE_R, set.top + set.height() * TUBE_B)
            val rx = tube.width() * .06f; val ry = tube.height() * .09f // the tube's corners, as the site's: 6% / 9%
            clip.reset(); clip.addRoundRect(tube, floatArrayOf(rx, ry, rx, ry, rx, ry, rx, ry), Path.Direction.CW)
            if ((setPic?.width ?: 0) < set.width() * .9f) setPic = read(R.drawable.offline_set, set.width())
            if ((ident?.width ?: 0) < tube.width() * .4f) ident = read(R.drawable.offline_ident, tube.width() * .46f)
            shade.shader = RadialGradient(tube.centerX(), tube.centerY(), tube.width() * .62f, intArrayOf(0, 0x26000000, 0x9A000000.toInt()), floatArrayOf(.5f, .78f, 1f), Shader.TileMode.CLAMP)
            glow.shader = RadialGradient(tube.centerX(), tube.centerY(), tube.width() * .95f, intArrayOf(0x22C9D3E0, 0x0CC9D3E0, 0), floatArrayOf(.3f, .6f, 1f), Shader.TileMode.CLAMP)
            bandH = tube.height() * .2f
            band.shader = LinearGradient(0f, 0f, 0f, bandH, intArrayOf(0, 0x24FFFFFF, 0x40FFFFFF, 0x24FFFFFF, 0), floatArrayOf(0f, .3f, .5f, .7f, 1f), Shader.TileMode.CLAMP)
            invalidate()
        }

        // A picture read at the size it will be drawn, or a little larger (halving until just above it)
        private fun read(res: Int, want: Float): Bitmap? = try {
            val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeResource(resources, res, o)
            var s = 1; while (o.outWidth / (s * 2) >= want) s *= 2
            BitmapFactory.decodeResource(resources, res, BitmapFactory.Options().apply { inSampleSize = s })
        } catch (e: OutOfMemoryError) { null }

        override fun onDraw(c: Canvas) {
            if (set.isEmpty) return
            val t = SystemClock.uptimeMillis()
            c.drawColor(GROUND)
            c.drawCircle(tube.centerX(), tube.centerY(), tube.width() * .95f, glow) // the tube's light in the dark room
            setPic?.let { c.drawBitmap(it, null, set, picPaint) }
            c.save(); c.clipPath(clip)
            val g = grainPaints[k]; k = (k + 1) % grainPaints.size
            val cell = 1.5f * dp // one grain, a point and a half across
            val tear = t % 4600 < 160 // now and then, for a moment, a small tear
            if (!tear) {
                move.setScale(cell, cell); move.postTranslate(Random.nextInt(0, 96) * cell, Random.nextInt(0, 96) * cell); g.shader.setLocalMatrix(move)
                c.drawRect(tube, g)
            } else for (i in 0 until 7) { // in slices, each a little aside
                val y0 = tube.top + tube.height() * i / 7; val y1 = tube.top + tube.height() * (i + 1) / 7
                move.setScale(cell, cell); move.postTranslate(Random.nextInt(-12, 13) * dp, Random.nextInt(0, 96) * cell); g.shader.setLocalMatrix(move)
                c.drawRect(tube.left, y0, tube.right, y1, g)
            }
            val y = tube.top - bandH + (t % 5200) / 5200f * (tube.height() + bandH) // the band rolls down every 5.2 s
            bandMove.setTranslate(0f, y); band.shader?.setLocalMatrix(bandMove)
            c.drawRect(tube.left, y, tube.right, y + bandH, band)
            ident?.let { b ->
                val iw = tube.width() * .46f; val ih = iw * b.height / b.width
                dst.set(tube.centerX() - iw / 2, tube.centerY() - ih / 2, tube.centerX() + iw / 2, tube.centerY() + ih / 2)
                if (tear) { val o = 3 * dp; dst.offset(-o, 0f); c.drawBitmap(b, null, dst, red); dst.offset(2 * o, 0f); c.drawBitmap(b, null, dst, cyan); dst.offset(-o, 0f) } // torn: ghosts in red and cyan
                identPaint.alpha = 108 + (10 * sin(t / 900.0)).toInt() // it breathes, barely
                c.drawBitmap(b, null, dst, identPaint)
            }
            c.drawRect(tube, scan)
            c.drawRect(tube, shade)
            c.restore()
            if (running && isShown) postInvalidateDelayed(70)
        }
    }

    companion object {
        const val GROUND = 0xFF08070B.toInt() // the console's dark
        const val GOLD = 0xFFF2A03D.toInt()
        const val INK = 0xFFF4F1EC.toInt()
        // The set's picture and where its tube lies in it (printed by scripts/render-offline-art.mjs when it makes the picture)
        const val SET_ASPECT = 2184f / 1236f
        const val TUBE_L = .0546f; const val TUBE_T = .0770f; const val TUBE_R = .8005f; const val TUBE_B = .8195f
    }
}
