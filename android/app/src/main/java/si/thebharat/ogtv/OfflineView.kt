package si.thebharat.ogtv

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.random.Random

/**
 * No internet: the TV's own static, NO SIGNAL over it, and the app trying again by itself (MainActivity.offlineNow). On a
 * TV the remote's OK tries at once; a phone has a Try again button.
 */
@SuppressLint("ViewConstructor")
class OfflineView(context: Context, tv: Boolean, onRetry: () -> Unit) : FrameLayout(context) {
    private val snow = Snow(context)

    init {
        setBackgroundColor(Color.BLACK)
        isClickable = true // nothing reaches the page underneath
        visibility = GONE
        addView(snow, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        val dp = resources.displayMetrics.density
        val box = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding((28 * dp).toInt(), (22 * dp).toInt(), (28 * dp).toInt(), (22 * dp).toInt())
            background = GradientDrawable().apply { setColor(0xD9080710.toInt()); cornerRadius = 18 * dp }
        }
        box.addView(TextView(context).apply {
            text = context.getString(R.string.no_signal)
            setTextColor(0xFFF6EFE3.toInt()); textSize = 30f; typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            letterSpacing = .18f; gravity = Gravity.CENTER
        })
        box.addView(TextView(context).apply {
            text = context.getString(if (tv) R.string.offline else R.string.offline_phone)
            setTextColor(0xFFB9AE9F.toInt()); textSize = if (tv) 20f else 15f; gravity = Gravity.CENTER; setLineSpacing(0f, 1.3f)
            setPadding(0, (10 * dp).toInt(), 0, 0)
        })
        if (!tv) box.addView(Button(context).apply {
            text = context.getString(R.string.try_again); isAllCaps = false; textSize = 16f
            setTextColor(0xFF1D1206.toInt())
            background = GradientDrawable().apply { setColor(0xFFF2A03D.toInt()); cornerRadius = 99 * dp }
            setPadding((26 * dp).toInt(), 0, (26 * dp).toInt(), 0)
            setOnClickListener { onRetry() }
        }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, (46 * dp).toInt()).apply { topMargin = (18 * dp).toInt() })
        addView(box, LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT, Gravity.CENTER).apply { leftMargin = (20 * dp).toInt(); rightMargin = leftMargin })
    }

    fun show(on: Boolean) {
        visibility = if (on) VISIBLE else GONE
        snow.running = on
    }

    // The snow: a few frames of grey noise made once, shown in turn (cheap: a bitmap each frame, no drawing)
    private class Snow(context: Context) : View(context) {
        private val frames = List(4) {
            val w = 192; val h = 108; val px = IntArray(w * h)
            for (i in px.indices) { val g = Random.nextInt(256); px[i] = Color.rgb(g, g, g) }
            Bitmap.createBitmap(px, w, h, Bitmap.Config.RGB_565)
        }
        private val paint = Paint().apply { isFilterBitmap = false; alpha = 150 }
        private val dst = Rect()
        private var k = 0
        var running = false
            set(v) { field = v; if (v) postInvalidateOnAnimation() }

        override fun onDraw(c: Canvas) {
            dst.set(0, 0, width, height)
            c.drawColor(Color.BLACK)
            c.drawBitmap(frames[k], null, dst, paint)
            k = (k + 1) % frames.size
            if (running && isShown) postInvalidateDelayed(70)
        }
    }
}
