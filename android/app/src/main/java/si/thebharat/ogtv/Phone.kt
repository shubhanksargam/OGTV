package si.thebharat.ogtv

import android.annotation.SuppressLint
import android.app.Notification
import android.app.PendingIntent
import android.app.PictureInPictureParams
import android.app.RemoteAction
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.content.res.Configuration
import android.content.res.Resources
import android.database.ContentObserver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.drawable.Icon
import android.media.AudioAttributes
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.SoundPool
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import android.util.Rational
import android.view.HapticFeedbackConstants
import android.view.OrientationEventListener
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import kotlin.math.roundToInt

/**
 * The phone app's side of OGTV (app 2.0). The page tells it what is on through its bridge (window.ogtvApp, offered to
 * ogtv.co.in only: YouTube's frame can't reach it); this class gives that to Android:
 *  - a media session, so headphones, Bluetooth speakers and car screens show the channel and programme, and their play,
 *    pause, next and previous reach the page (one owner: the page's own silent track and handlers are off in the app);
 *  - picture-in-picture when the app is left while a picture plays, with previous, play/pause and next. YouTube's policies
 *    don't allow its player to play unseen, so the store build pauses when it can't be seen (screen off, window closed);
 *    the home build, for the owner's own devices only, plays music on with the screen off ([PlaybackService]);
 *  - the phone's own volume as the page's (retro) Volume knob, haptic ticks for knobs and the record, Android's share sheet,
 *    full screen by turning the phone (the page's full-screen button turns it for you), the system bars, and shortcuts.
 */
class Phone(private val a: MainActivity, private val web: WebView, origins: Set<String>, private val root: FrameLayout) {
    // What the page says is on (its "state" messages)
    var started = false; private set
    var playing = false; private set
    private var music = false
    private var n = 0
    private var name = ""
    private var slug = ""
    private var title = ""
    private var id = ""
    private var art: Bitmap? = null
    private var shortcutFor = ""

    private val prefs = a.getSharedPreferences("ogtv", Context.MODE_PRIVATE)
    private val background get() = BuildConfig.HOME && prefs.getBoolean("bg", true)
    private val main = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadExecutor()
    private val audio = a.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private var visible = false
    private var pip = false
    private var leftPipAt = 0L
    private var lastVol = -1
    private var forced = 0 // the full-screen button holds the phone sideways (1) or, leaving it, upright (2) until the phone itself is turned
    val session = MediaSession(a, "OGTV")
    // The record's small sound (scripts/render-app-sounds.mjs), on the media volume, mixed over the programme. A disc or video
    // picked had a chime of its own (rec_select), taken out by request (11 Dec 2026): a pick is felt, not heard
    private val sounds: SoundPool = SoundPool.Builder().setMaxStreams(3)
        .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()).build()
    private val soundTick = sounds.load(a, R.raw.rec_tick, 1)
    private var selectedAt = 0L

    fun remote(k: String) = a.js("window.ogtv&&ogtv.remote('$k')")

    // ---------- The page's messages ----------

    private fun onMessage(s: String) {
        val o = try { JSONObject(s) } catch (e: Exception) { return }
        when (o.optString("t")) {
            "state" -> {
                started = o.optBoolean("started"); playing = o.optBoolean("playing"); music = o.optBoolean("music")
                n = o.optInt("n"); name = o.optString("name"); slug = o.optString("slug"); title = o.optString("title")
                val vid = o.optString("id")
                if (vid != id) { id = vid; art = null; fetchArt(vid) }
                publish()
                if (playing && background && visible) PlaybackService.start(a)
                if (playing) main.removeCallbacks(idleStop) else { main.removeCallbacks(idleStop); main.postDelayed(idleStop, IDLE_MS) }
                lastChannelShortcut()
            }
            "haptic" -> {
                val k = o.optString("k")
                val now = SystemClock.uptimeMillis()
                if (k == "tune" && now - selectedAt < 400) return // the disc picked was felt already; the tune it makes isn't felt twice
                if (k == "select") selectedAt = now
                web.performHapticFeedback(when (k) {
                    "tune", "select" -> if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY
                    else -> if (Build.VERSION.SDK_INT >= 34) HapticFeedbackConstants.SEGMENT_FREQUENT_TICK else HapticFeedbackConstants.CLOCK_TICK
                })
                // The record's sound: a soft tick per disc as it turns. Not while OGTV is muted, nor with the phone on silent or vibrate
                if (k == "notch" && !o.optBoolean("quiet") && audio.ringerMode == AudioManager.RINGER_MODE_NORMAL)
                    sounds.play(soundTick, .32f, .32f, 1, 0, 1f)
            }
            "full" -> full(o.optBoolean("on"))
            "share" -> share(o.optString("url"), o.optString("title"))
            "vol" -> setVolume(o.optInt("v"))
            "set" -> {
                val k = o.optString("k")
                if (k == "opening" || k == "bg") prefs.edit().putBoolean(k, o.optBoolean("v")).apply()
                if (k == "bg") { (web as? PageView)?.keepInView = background; if (!background) PlaybackService.stop(a) }
            }
        }
    }

    // The page has loaded: it is told what the app is, and the phone's volume
    fun pageLoaded() {
        val info = JSONObject().put("ver", a.version()).put("home", BuildConfig.HOME).put("opening", prefs.getBoolean("opening", true))
            .put("bg", prefs.getBoolean("bg", true)).put("vol", volume())
        a.js("window.ogtv&&ogtv.app&&ogtv.app($info)")
        if (edgesJs.isNotEmpty()) a.js("window.ogtv&&ogtv.edges&&ogtv.edges($edgesJs)") // a new page knows nothing yet
    }

    // ---------- The media session (and the home build's notification) ----------

    private fun publish() {
        val m = MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, title.ifEmpty { name.ifEmpty { "OGTV" } })
            .putString(MediaMetadata.METADATA_KEY_ARTIST, if (n > 0) "$n · $name" else "OGTV")
            .putString(MediaMetadata.METADATA_KEY_ALBUM, "OGTV")
        art?.let { m.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, it) }
        session.setMetadata(m.build())
        session.setPlaybackState(PlaybackState.Builder().setActions(ACTIONS)
            .setState(if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, if (playing) 1f else 0f).build())
        if (playing && !pip) a.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else a.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        pipParams()?.let { if (Build.VERSION.SDK_INT >= 26) try { a.setPictureInPictureParams(it) } catch (e: Exception) {} }
        PlaybackService.refresh(a)
    }

    // The programme's picture, for the lock screen, the notification and a car's screen (YouTube's own thumbnail)
    private fun fetchArt(vid: String) {
        if (!vid.matches(Regex("[A-Za-z0-9_-]{6,20}"))) return
        io.execute {
            try {
                val c = URL("https://i.ytimg.com/vi/$vid/mqdefault.jpg").openConnection() as HttpURLConnection
                c.connectTimeout = 8000; c.readTimeout = 8000
                val b = c.inputStream.use { BitmapFactory.decodeStream(it) }
                c.disconnect()
                if (b != null) main.post { if (id == vid) { art = b; publish() } }
            } catch (e: Exception) {}
        }
    }

    fun notification(ctx: Context): Notification {
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(ctx, PlaybackService.CHANNEL) else @Suppress("DEPRECATION") Notification.Builder(ctx)
        val act = { what: String, code: Int -> PendingIntent.getService(ctx, code, Intent(ctx, PlaybackService::class.java).setAction(what), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT) }
        b.setSmallIcon(R.drawable.ic_notify).setContentTitle(title.ifEmpty { name.ifEmpty { "OGTV" } }).setContentText(if (n > 0) "$n · $name" else "OGTV")
            .setContentIntent(PendingIntent.getActivity(ctx, 0, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE))
            .setVisibility(Notification.VISIBILITY_PUBLIC).setOngoing(playing).setShowWhen(false)
            .addAction(action(ctx, R.drawable.ic_prev, ctx.getString(R.string.previous), act("prev", 1)))
            .addAction(if (playing) action(ctx, R.drawable.ic_pause, ctx.getString(R.string.pause), act("toggle", 2)) else action(ctx, R.drawable.ic_play, ctx.getString(R.string.play), act("toggle", 2)))
            .addAction(action(ctx, R.drawable.ic_next, ctx.getString(R.string.next), act("next", 3)))
            .setStyle(Notification.MediaStyle().setMediaSession(session.sessionToken).setShowActionsInCompactView(0, 1, 2))
        art?.let { b.setLargeIcon(it) }
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
        return b.build()
    }

    private fun action(ctx: Context, icon: Int, label: String, pi: PendingIntent): Notification.Action =
        if (Build.VERSION.SDK_INT >= 23) Notification.Action.Builder(Icon.createWithResource(ctx, icon), label, pi).build()
        else @Suppress("DEPRECATION") Notification.Action.Builder(icon, label, pi).build()

    // Paused a long while out of sight: the home build's notification and service go (the page has stopped too)
    private val idleStop = Runnable { if (!playing && !visible) PlaybackService.stop(a) }

    private val noisy = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) { if (playing) remote("pause") }
    }

    // ---------- Picture-in-picture ----------

    private fun pipSupported() = Build.VERSION.SDK_INT >= 26 && a.packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)

    // Leaving the app while a picture plays puts it in the window. The home build plays music on as sound instead
    private fun pipWanted() = pipSupported() && started && playing && !(background && music)

    private fun pipParams(): PictureInPictureParams? {
        if (!pipSupported() || Build.VERSION.SDK_INT < 26) return null
        val b = PictureInPictureParams.Builder().setAspectRatio(Rational(16, 9)).setActions(listOf(
            pipButton("chdown", R.drawable.ic_prev, R.string.previous, 11),
            if (playing) pipButton("pause", R.drawable.ic_pause, R.string.pause, 12) else pipButton("play", R.drawable.ic_play, R.string.play, 12),
            pipButton("chup", R.drawable.ic_next, R.string.next, 13)))
        if (Build.VERSION.SDK_INT >= 31) b.setAutoEnterEnabled(pipWanted()).setSeamlessResizeEnabled(true)
        return b.build()
    }

    @SuppressLint("NewApi")
    private fun pipButton(k: String, icon: Int, label: Int, code: Int): RemoteAction {
        val pi = PendingIntent.getBroadcast(a, code, Intent(PIP_ACTION).setPackage(a.packageName).putExtra("k", k), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val t = a.getString(label)
        return RemoteAction(Icon.createWithResource(a, icon), t, t, pi)
    }

    private val pipButtons = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) { i.getStringExtra("k")?.takeIf { it in setOf("chup", "chdown", "play", "pause") }?.let { remote(it) } }
    }

    private fun enterPip(): Boolean {
        if (!pipWanted() || Build.VERSION.SDK_INT < 26) return false
        return try { a.enterPictureInPictureMode(pipParams()!!) } catch (e: Exception) { false }
    }

    // Android 8 to 11 (from 12 the window opens by itself: setAutoEnterEnabled)
    fun onUserLeaveHint() { if (Build.VERSION.SDK_INT in 26..30) enterPip() }

    fun onPip(on: Boolean) {
        pip = on
        if (!on) leftPipAt = SystemClock.uptimeMillis()
        // The window opened out with its Maximize (closing it stops the app first: onStop): the picture full screen, sideways, in
        // the plain look, a music channel as its Radio (by request, 12 Dec 2026), not the console. A tablet keeps its console
        val max = !on && visible && !a.isFinishing && phoneScreen()
        if (max) a.js("window.ogtv&&ogtv.maximize&&ogtv.maximize()")
        a.js("window.ogtv&&ogtv.pip&&ogtv.pip($on)")
        if (max) full(true)
        bars(); publish()
    }

    // A phone, not a tablet, by the screen itself (in the window, the app's own configuration is the window's)
    private fun phoneScreen(): Boolean {
        val dm = Resources.getSystem().displayMetrics
        val short = if (Build.VERSION.SDK_INT >= 30) a.windowManager.maximumWindowMetrics.bounds.let { minOf(it.width(), it.height()) } else minOf(dm.widthPixels, dm.heightPixels)
        return short / dm.density < 600
    }

    // ---------- In sight, out of sight ----------

    fun onStart() {
        visible = true
        session.isActive = true
        a.resumePage()
        bars()
    }

    // Out of sight: the store build pauses (YouTube's player must not play unseen; picture-in-picture is seen and isn't
    // "stopped"). The home build plays on while it was playing. Closing the picture-in-picture window closes OGTV altogether,
    // in both builds (by request, 10 Dec 2026: it "should not keep running in the background"); the screen going off while the
    // window shows isn't a close (the phone is then not interactive)
    fun onStop() {
        visible = false
        val interactive = (a.getSystemService(Context.POWER_SERVICE) as PowerManager).isInteractive
        val closedWindow = interactive && (pip || SystemClock.uptimeMillis() - leftPipAt < 1500)
        if (closedWindow) { close(); return }
        val keep = background && playing
        if (!keep) {
            a.pausePage()
            if (!BuildConfig.HOME) session.isActive = false // buttons in the pocket mustn't start it unseen
        } else PlaybackService.start(a)
    }

    // Back with nothing open on the page: from full screen, upright again; otherwise the app steps aside (into the
    // picture-in-picture window while a picture plays)
    fun back() {
        val c = a.resources.configuration
        if (c.orientation == Configuration.ORIENTATION_LANDSCAPE && c.smallestScreenWidthDp < 600) { full(false); return }
        if (!enterPip()) a.moveTaskToBack(true)
    }

    // ---------- Full screen: the phone turned ----------

    private fun autoRotate() = Settings.System.getInt(a.contentResolver, Settings.System.ACCELEROMETER_ROTATION, 0) == 1

    // The full-screen button turns the screen sideways (and leaving it, upright) at once; then, once the phone itself is held
    // that way, the phone's own turning takes over again (unless its rotation is locked)
    private fun full(on: Boolean) {
        forced = if (on) 1 else 2
        a.requestedOrientation = if (on) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        if (turn.canDetectOrientation()) turn.enable()
    }

    private val turn = object : OrientationEventListener(a) {
        override fun onOrientationChanged(deg: Int) {
            if (deg < 0 || forced == 0 || !autoRotate()) return
            val side = deg in 60..120 || deg in 240..300
            val up = deg <= 25 || deg >= 335
            if (forced == 1 && side || forced == 2 && up) { forced = 0; disable(); a.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_FULL_USER }
        }
    }

    fun onConfig() = bars()

    // Full screen (a phone sideways) or the picture-in-picture window
    private fun wide(): Boolean {
        val c = a.resources.configuration
        return pip || c.orientation == Configuration.ORIENTATION_LANDSCAPE && c.smallestScreenWidthDp < 600
    }

    // Upright, the status and navigation bars show over the console's dark ground; sideways on a phone (full screen) and in
    // the picture-in-picture window, they hide, and a swipe from the edge brings them back for a moment
    @Suppress("DEPRECATION")
    private fun bars() {
        val wide = wide()
        val w = a.window
        root.setBackgroundColor(if (wide) Color.BLACK else GROUND)
        if (wide) w.addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN) else w.clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN)
        if (Build.VERSION.SDK_INT < 35) { w.statusBarColor = GROUND; w.navigationBarColor = GROUND } // from 15 the bars are see-through, over the root's dark
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false)
            val ic = w.insetsController ?: return
            if (wide) { ic.hide(WindowInsets.Type.systemBars()); ic.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE }
            else ic.show(WindowInsets.Type.systemBars())
            ic.setSystemBarsAppearance(0, WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS)
        } else {
            w.decorView.systemUiVisibility = if (wide) View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or View.SYSTEM_UI_FLAG_LAYOUT_STABLE else 0
        }
        root.requestApplyInsets()
    }

    // Edge to edge (Android 11 on; enforced from 15). Upright, the page keeps clear of the bars and the camera's cut-out. Full
    // screen and the picture-in-picture window have the whole screen, the cut-out's side too, as a browser's full screen does (by
    // request, 12 Dec 2026: the app's left a black bar by the camera where Brave's reached it)
    private fun pad(v: View, insets: WindowInsets) {
        if (Build.VERSION.SDK_INT < 30) return
        if (wide()) v.setPadding(0, 0, 0, 0)
        else insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()).let { v.setPadding(it.left, it.top, it.right, it.bottom) }
        edges(insets)
    }

    // Where the hidden bars come back from in full screen, and how deep (at least the 24 dp from the edge in which Android takes a
    // swipe for them), in CSS px, for the page (ogtv.edges): Android passes that swipe on to the page too, which changed the channel
    // (by report, 12 Dec 2026). Held sideways, the navigation bar is at the phone's foot: the screen's right or left edge
    private var edgesJs = ""
    private fun edges(insets: WindowInsets) {
        if (Build.VERSION.SDK_INT < 30) return
        val d = a.resources.displayMetrics.density
        val b = if (wide() && !pip) insets.getInsetsIgnoringVisibility(WindowInsets.Type.systemBars()) else android.graphics.Insets.NONE
        fun dp(px: Int) = if (px > 0) maxOf(24f, px / d).roundToInt() else 0
        val s = "{l:${dp(b.left)},t:${dp(b.top)},r:${dp(b.right)},b:${dp(b.bottom)}}"
        if (s != edgesJs) { edgesJs = s; a.js("window.ogtv&&ogtv.edges&&ogtv.edges($s)") }
    }

    // ---------- Volume, sharing, shortcuts ----------

    private fun volume(): Int {
        val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
        return (audio.getStreamVolume(AudioManager.STREAM_MUSIC) * 100f / max).roundToInt()
    }

    private fun setVolume(v: Int) {
        val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        try { audio.setStreamVolume(AudioManager.STREAM_MUSIC, (v.coerceIn(0, 100) * max / 100f).roundToInt(), 0) } catch (e: SecurityException) {} // Do Not Disturb can refuse
        lastVol = volume()
    }

    // The phone's volume has changed: the page's knob follows, and turned up it ends a mute, unless (quiet) OGTV is out of sight, or
    // the number changed by itself as headphones or a speaker came or went, each with a volume of its own
    private val volumeWatch = object : ContentObserver(main) { override fun onChange(self: Boolean) = tellVolume(!visible) }
    private var outputWatch: Any? = null // an AudioDeviceCallback, made only from Android 6, which brought it (watchOutputs)
    private fun watchOutputs() {
        if (Build.VERSION.SDK_INT < 23) return
        val w = object : AudioDeviceCallback() {
            override fun onAudioDevicesAdded(d: Array<out AudioDeviceInfo>) = tellVolume(true)
            override fun onAudioDevicesRemoved(d: Array<out AudioDeviceInfo>) = tellVolume(true)
        }
        outputWatch = w
        audio.registerAudioDeviceCallback(w, main)
    }
    private fun tellVolume(quiet: Boolean) {
        val v = volume()
        if (v != lastVol) { lastVol = v; a.js("window.ogtv&&ogtv.sysVol&&ogtv.sysVol($v,$quiet)") }
    }

    private fun share(url: String, text: String) {
        if (!url.startsWith("https://${MainActivity.SITE_HOST}/")) return
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, if (text.isEmpty()) url else "$text\n$url")
        try { a.startActivity(Intent.createChooser(send, null)) } catch (e: Exception) {}
    }

    // A long press on the app's icon offers Latest Mix and Just News (res/xml/shortcuts.xml) and the channel watched last
    private fun lastChannelShortcut() {
        if (Build.VERSION.SDK_INT < 25 || !visible || slug.isEmpty() || slug == shortcutFor || !started) return
        shortcutFor = slug
        try {
            val sm = a.getSystemService(ShortcutManager::class.java) ?: return
            val i = Intent(Intent.ACTION_VIEW, Uri.parse("https://${MainActivity.SITE_HOST}/$slug/"), a, MainActivity::class.java)
            sm.dynamicShortcuts = listOf(ShortcutInfo.Builder(a, "last").setShortLabel(name).setLongLabel(name)
                .setIcon(Icon.createWithResource(a, R.mipmap.ic_launcher)).setIntent(i).setRank(2).build())
        } catch (e: Exception) {}
    }

    // OGTV closed (swiped away from the recent apps, or its picture-in-picture window closed): the programme stops, the
    // notification goes, and the activity closes, its WebView with it
    fun close() {
        a.pausePage()
        session.isActive = false
        PlaybackService.stop(a)
        if (!a.isFinishing) a.finishAndRemoveTask()
    }

    fun destroy() {
        try { a.unregisterReceiver(noisy) } catch (e: Exception) {}
        try { a.unregisterReceiver(pipButtons) } catch (e: Exception) {}
        a.contentResolver.unregisterContentObserver(volumeWatch)
        if (Build.VERSION.SDK_INT >= 23) (outputWatch as? AudioDeviceCallback)?.let { audio.unregisterAudioDeviceCallback(it) }
        turn.disable()
        main.removeCallbacksAndMessages(null)
        io.shutdownNow()
        PlaybackService.stop(a)
        sounds.release()
        session.release()
        if (current === this) current = null
    }

    // Set up last: the receivers and the observer it registers are made above
    init {
        current = this
        if (!PlaybackService.running) PlaybackService.clear(a) // a notification left at the top by a copy of OGTV that closed or was ended
        // The bridge: the page's messages (JSON). Only ogtv.co.in's own page, never a frame inside it
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "ogtvApp", origins) { _, message, _, isMainFrame, _ ->
                if (isMainFrame) message.data?.let { onMessage(it) }
            }
        }
        session.setCallback(object : MediaSession.Callback() {
            override fun onPlay() = remote("play")
            // A speaker with one button sends "pause" both ways: it pauses what plays and plays what is paused
            override fun onPause() = remote(if (playing) "pause" else "play")
            override fun onStop() = remote("pause")
            override fun onSkipToNext() = remote("chup")
            override fun onSkipToPrevious() = remote("chdown")
        })
        @Suppress("DEPRECATION") session.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS or MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS)
        session.setSessionActivity(PendingIntent.getActivity(a, 0, Intent(a, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE))
        session.isActive = true
        publish()
        // Headphones pulled out: pause, as every player does
        a.registerReceiver(noisy, IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY))
        // The picture-in-picture window's buttons
        val f = IntentFilter(PIP_ACTION)
        if (Build.VERSION.SDK_INT >= 33) a.registerReceiver(pipButtons, f, Context.RECEIVER_NOT_EXPORTED) else @SuppressLint("UnspecifiedRegisterReceiverFlag") a.registerReceiver(pipButtons, f)
        // The phone's volume keys turn the page's Volume knob
        lastVol = volume()
        a.contentResolver.registerContentObserver(Settings.System.CONTENT_URI, true, volumeWatch)
        watchOutputs()
        if (BuildConfig.HOME && Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false) // kept going out of sight
        // Full screen reaches under the camera's cut-out (see pad): Android 15 on lets every app's window there; before, it is asked
        if (Build.VERSION.SDK_INT >= 28) a.window.attributes = a.window.attributes.apply {
            layoutInDisplayCutoutMode = if (Build.VERSION.SDK_INT >= 30) WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS else WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
        }
        bars()
        root.setOnApplyWindowInsetsListener { v, insets -> pad(v, insets); insets }
    }

    companion object {
        var current: Phone? = null // the home build's service reaches the page through it
        const val GROUND = 0xFF08070B.toInt() // the console's dark, under the status bar too
        const val PIP_ACTION = "si.thebharat.ogtv.PIP"
        const val IDLE_MS = 15 * 60_000L
        const val ACTIONS = PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE or
            PlaybackState.ACTION_STOP or PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS
    }
}
