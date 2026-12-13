package si.thebharat.ogtv

import android.annotation.SuppressLint
import android.app.Activity
import android.app.UiModeManager
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

/**
 * OGTV: the live site in one WebView. The page keeps the schedule, the player and the look; this activity plays the opening,
 * shows a "no signal" screen that keeps retrying, and joins the page to the device.
 *
 * On a TV (Android TV, Fire TV) it is the TV app as it was: ?app=tv, the remote's keys passed to the page (window.ogtv.remote),
 * landscape, paused in the background. On a phone or tablet (app 2.0) it opens ?app=phone, where the page is a console upright
 * and the TV app's full screen sideways, and [Phone] adds what a page can't do: the media session for headphones and
 * Bluetooth, picture-in-picture, the phone's volume, haptics, sharing, and (home build) playing on with the screen off.
 */
class MainActivity : Activity() {
    lateinit var web: WebView
        private set
    private lateinit var root: FrameLayout
    private lateinit var offline: OfflineView
    private val main = Handler(Looper.getMainLooper())
    private var failed = false
    private var retryMs = RETRY_FIRST
    private var lastBack = 0L
    private var paused = false // the page was paused by the app (it went to the background)
    private var intro: IntroView? = null
    private val introTick = Handler(Looper.getMainLooper())
    var tv = true
        private set
    private var site = "https://$SITE_HOST" // a debug build can be pointed at a local copy (adb ... --es site http://localhost:8123)
    private var phone: Phone? = null
    private var backCallback: Any? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val debug = applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0
        tv = when (if (debug) intent.getStringExtra("mode") else null) { "tv" -> true; "phone" -> false; else -> onTv() }
        // A debug build keeps the site it was pointed at (extra "site": a laptop's address, or "live" for ogtv.co.in again), so
        // opening it from the launcher or a shortcut while testing uses the same site
        if (debug) {
            val p = getSharedPreferences("ogtv", MODE_PRIVATE)
            intent.getStringExtra("site")?.let { s -> if (s.startsWith("http")) p.edit().putString("debugSite", s.trimEnd('/')).apply() else p.edit().remove("debugSite").apply() }
            p.getString("debugSite", null)?.let { site = it }
        }
        if (tv) {
            requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) // never dim mid-programme
        }
        // Debug builds only: the page can be inspected from a laptop (chrome://inspect over adb)
        if (debug) WebView.setWebContentsDebuggingEnabled(true)

        web = PageView(this).apply {
            // The home build on a phone plays on with the screen off: the WebView goes on as if in view (see PageView)
            keepInView = !tv && BuildConfig.HOME && getSharedPreferences("ogtv", MODE_PRIVATE).getBoolean("bg", true)
            setBackgroundColor(Color.BLACK)
            isFocusable = true
            isFocusableInTouchMode = true
            with(settings) {
                javaScriptEnabled = true
                domStorageEnabled = true // volume, settings and the Terms' consent are remembered in localStorage
                mediaPlaybackRequiresUserGesture = false // sound from the start, no "press to start"
                userAgentString = if (tv) tvUserAgent(userAgentString) else phoneUserAgent(userAgentString)
                allowFileAccess = false
                allowContentAccess = false
                setSupportMultipleWindows(false) // a link meant for a new window comes to shouldOverrideUrlLoading instead
            }
            webViewClient = Client()
            webChromeClient = object : WebChromeClient() {
                // Without this the WebView draws a grey play button over the video until it starts
                override fun getDefaultVideoPoster(): Bitmap = Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888)
            }
        }
        offline = OfflineView(this, tv) { retry() }
        // The opening plays natively over the page while it loads (see IntroView): always on a TV, on a phone unless it is
        // turned off in Help; upright on a phone, its own upright cut. A TV's ends on the page's static (onIris); a phone's
        // dissolves as the page brings the console up (onHandOver: the page is told as the dissolve begins)
        val portrait = !tv && resources.configuration.orientation != Configuration.ORIENTATION_LANDSCAPE
        val opening = tv || getSharedPreferences("ogtv", MODE_PRIVATE).getBoolean("opening", true)
        if (opening) intro = IntroView(this, portrait, tappable = !tv, phone = !tv,
            onHandOver = { introTick.removeCallbacks(tellPage); introTick.post(tellPage) },
            onIris = { js("window.ogtv&&ogtv.introGlitch&&ogtv.introGlitch()") }) { introDone() }
        root = FrameLayout(this).apply {
            setBackgroundColor(if (tv) Color.BLACK else Phone.GROUND)
            addView(web)
            intro?.let { addView(it) }
            addView(offline)
        }
        setContentView(root)
        if (intro != null) introTick.postDelayed(pollPage, 1000) else introDone()

        val origins = setOf(site)
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            if (tv) {
                // YouTube shows its touch-screen overlay (title, centre pause, More videos) to a TV's browser, which reports no
                // hover, and that overlay waits for a tap a remote never gives: a style inside YouTube's frame keeps it hidden.
                // It changes YouTube's player, which its policies don't allow, so only the home build (personal devices) has it
                if (BuildConfig.HOME) WebViewCompat.addDocumentStartJavaScript(web, YT_STYLE, setOf("https://www.youtube.com", "https://www.youtube-nocookie.com"))
                // The page's TV look from its very first frame: app.js sets it too, but only once its scripts have loaded,
                // and switching mid-intro restarted the intro (OGTV appeared twice)
                WebViewCompat.addDocumentStartJavaScript(web, TV_CLASS, origins)
            } else {
                WebViewCompat.addDocumentStartJavaScript(web, PHONE_CLASS, origins)
                // The home build plays on with the screen off. YouTube's player pauses itself whenever its frame is hidden
                // (seen on the A35, 10 Dec 2026: the screen went off, the frame's visibilityState went "hidden", the video
                // paused, and played again when the screen came back), so its frame is told it is always in view, as Brave
                // does for YouTube. The store build never does this: it pauses out of sight, as YouTube's policies ask
                if (BuildConfig.HOME) WebViewCompat.addDocumentStartJavaScript(web, KEEP_PLAYING + KEEP_QUALITY, setOf("https://www.youtube.com", "https://www.youtube-nocookie.com"))
                // And YouTube's labels over the picture (the title and channel, share, More videos, its logo) are hidden, as on the
                // home build's TV (by request, 13 Dec 2026). YouTube's policies don't allow it: never in the store build
                if (BuildConfig.HOME) WebViewCompat.addDocumentStartJavaScript(web, YT_STYLE, setOf("https://www.youtube.com", "https://www.youtube-nocookie.com"))
            }
        }
        if (!tv) phone = Phone(this, web, origins, root)
        if (Build.VERSION.SDK_INT >= 33) {
            // Back (the gesture, or a remote's key) comes here from Android 13: for apps targeting Android 16 the back
            // gesture no longer arrives as KEYCODE_BACK at all
            val cb = android.window.OnBackInvokedCallback { back() }
            onBackInvokedDispatcher.registerOnBackInvokedCallback(android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, cb)
            backCallback = cb
        }
        web.requestFocus()
        web.loadUrl(startUrl(intent))
        warnOldWebView()
    }

    // A TV: Android TV and Google TV say so in their UI mode, Fire TV in its features
    private fun onTv(): Boolean {
        val ui = getSystemService(UI_MODE_SERVICE) as UiModeManager
        if (ui.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION) return true
        return packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK) || packageManager.hasSystemFeature("amazon.hardware.fire_tv")
    }

    // Where the page opens: the TV app's own address; on a phone the home page, or a channel's page when the app was opened
    // from a link to it (https://ogtv.co.in/<channel>/, a shared link or one of the app's shortcuts)
    private fun startUrl(i: Intent?): String {
        if (tv) return "$site/?app=tv"
        val slug = channelSlug(i?.data)
        return if (slug != null) "$site/$slug/?app=phone" else "$site/?app=phone"
    }

    private fun channelSlug(u: Uri?): String? {
        if (u == null || !isSite(u)) return null
        val p = (u.path ?: "").trim('/')
        return p.takeIf { it.matches(Regex("[a-z0-9-]{2,40}")) && it !in NOT_CHANNELS }
    }

    private fun isSite(u: Uri) = u.host == SITE_HOST || "${u.scheme}://${u.encodedAuthority}" == site

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (!tv && channelSlug(intent.data) != null) web.loadUrl(startUrl(intent)) // a channel's link while OGTV is open: that channel
    }

    // ---------- The opening ----------

    // A TV: asks the page whether it has loaded (its static can come up under the opening's iris); the opening holds OGTV
    // formed until then. The channel's picture needn't be up: it comes up out of the static after the opening. Then,
    // from the iris on, whether its static has been painted, which the opening waits for at its end. A phone: whether the
    // first programme is playing under the opening (ogtv.ready), which OGTV holds for
    private val pollPage = object : Runnable {
        override fun run() {
            val i = intro ?: return
            if (!tv) web.evaluateJavascript("window.ogtv&&ogtv.ready&&ogtv.ready()?1:0") { s -> if (s == "1") i.pictureUp() }
            else web.evaluateJavascript("window.ogtv&&ogtv.introGlitch?(ogtv.glitchUp&&ogtv.glitchUp()?2:1):0") { s ->
                if (s == "1" || s == "2") i.pageReady()
                if (s == "2") i.pagePainted() // its static is on screen under the clip
            }
            introTick.postDelayed(this, 100)
        }
    }

    // The opening is over (or there is none): the page starts the channel's sound. Said until the page answers: an opening
    // cut short (the screensaver came on, or Home) can end before the page has loaded, and a page never told stayed on its
    // static, silent
    private fun introDone() {
        val i = intro
        intro = null
        introTick.removeCallbacksAndMessages(null)
        if (i != null) (i.parent as? FrameLayout)?.removeView(i)
        web.requestFocus()
        introTick.post(tellPage)
    }

    private val tellPage = object : Runnable {
        override fun run() {
            web.evaluateJavascript("window.ogtv&&ogtv.introDone?(ogtv.introDone(),true):false") { ok -> if (ok != "true") introTick.postDelayed(this, 300) }
        }
    }

    // ---------- Keys ----------

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (!tv) return phoneKey(event)
        // The TV's own volume-up key brings OGTV's sound back too, so turning the TV up is never met with silence
        if (event.keyCode == KeyEvent.KEYCODE_VOLUME_UP && event.action == KeyEvent.ACTION_DOWN) js("window.ogtv&&ogtv.remote('unmute')")
        val name = KEYS[event.keyCode] ?: return super.dispatchKeyEvent(event) // volume, home etc. stay with the system
        if (name == "back" && Build.VERSION.SDK_INT >= 33) return super.dispatchKeyEvent(event) // Back is the system's callback (back())
        if (event.action != KeyEvent.ACTION_DOWN) return true
        if (name == "back") {
            if (event.repeatCount == 0) back()
            return true
        }
        if (failed) { // the "no signal" screen: OK tries again now
            if (name == "ok") retry()
            return true
        }
        if (event.repeatCount > 0 && name !in REPEATS) return true // holding a key surfs, but doesn't toggle
        if (name == "volup" || name == "voldown") {
            // Up and down are the volume, unless the page uses them (on Latest Mix, to move between its videos and the
            // channel list): it is asked first, and says false where it doesn't
            val up = name == "volup"
            web.evaluateJavascript("window.ogtv&&ogtv.nav?ogtv.nav('${if (up) "up" else "down"}'):false") { used -> if (used != "true") volume(up) }
        } else js("window.ogtv&&ogtv.remote('$name')")
        return true
    }

    // A phone: its volume keys stay the phone's (the page's knob follows them; up also ends a mute), and its media keys go to the media session.
    // Back is handled here only before Android 13; a keyboard's arrows, digits and Enter reach the page as on a computer
    private fun phoneKey(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_BACK && Build.VERSION.SDK_INT < 33) {
            if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) back()
            return true
        }
        // Volume up brings OGTV's sound on when it is muted (by request, 13 Dec 2026), at once, and with the phone's volume already
        // full too (then nothing changes for the page to hear of: Phone's volumeWatch). The key goes on to the phone as ever
        if (event.keyCode == KeyEvent.KEYCODE_VOLUME_UP && event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) js("window.ogtv&&ogtv.remote('unmute')")
        return super.dispatchKeyEvent(event)
    }

    // Up and down on the D-pad set the volume (where the page doesn't use them, see dispatchKeyEvent). Where the TV lets apps move its own volume (most smart TVs), that
    // volume moves, with the TV's own volume bar, and turning it up also brings OGTV's sound back if it was off.
    // Where the volume is fixed (a stick whose TV or soundbar sets the level over HDMI), OGTV's own volume moves.
    private fun volume(up: Boolean) {
        val audio = getSystemService(AUDIO_SERVICE) as AudioManager
        if (audio.isVolumeFixed) return js("window.ogtv&&ogtv.remote('${if (up) "volup" else "voldown"}')")
        audio.adjustStreamVolume(AudioManager.STREAM_MUSIC, if (up) AudioManager.ADJUST_RAISE else AudioManager.ADJUST_LOWER, AudioManager.FLAG_SHOW_UI)
        if (up) js("window.ogtv&&ogtv.remote('unmute')")
    }

    // The page closes what is open (the channel list, Help); with nothing open a TV leaves on a second Back, and a phone
    // comes back upright from full screen, or steps aside (into its picture-in-picture window while a picture plays)
    private fun back() {
        if (failed) return if (tv) exitOnSecondBack() else { moveTaskToBack(true); Unit }
        intro?.let { if (!tv) { it.hurry(); return } } // the opening's dissolve at once
        web.evaluateJavascript("window.ogtv?ogtv.remote('back'):false") { handled ->
            if (handled == "true") return@evaluateJavascript
            val p = phone
            if (p == null) exitOnSecondBack() else p.back()
        }
    }

    private fun exitOnSecondBack() {
        val now = SystemClock.uptimeMillis()
        if (now - lastBack < 2500) finish()
        else {
            lastBack = now
            Toast.makeText(this, R.string.back_again, Toast.LENGTH_SHORT).show()
        }
    }

    // ---------- Background and foreground ----------

    override fun onPause() {
        super.onPause()
        val inPip = Build.VERSION.SDK_INT >= 24 && isInPictureInPictureMode
        if (!inPip) intro?.skip()
        if (tv) pausePage() // a phone decides in onStop: its picture-in-picture window keeps playing
    }

    override fun onResume() {
        super.onResume()
        if (tv) resumePage()
    }

    override fun onStart() {
        super.onStart()
        phone?.onStart()
    }

    override fun onStop() {
        super.onStop()
        phone?.onStop()
    }

    /** The app went out of sight: the programme pauses (and the page's work), to rejoin it live on return (resumePage). */
    fun pausePage() {
        if (paused) return
        paused = true
        js("window.ogtv&&ogtv.pause()")
        web.onPause()
    }

    fun resumePage() {
        web.onResume()
        if (paused) js("window.ogtv&&ogtv.resume()") // rejoin the programme where it is now, as on TV
        paused = false
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        phone?.onUserLeaveHint()
    }

    override fun onPictureInPictureModeChanged(inPip: Boolean, newConfig: Configuration) {
        super.onPictureInPictureModeChanged(inPip, newConfig)
        phone?.onPip(inPip)
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        if (!tv) intro?.let { if (it.portrait != (newConfig.orientation != Configuration.ORIENTATION_LANDSCAPE)) it.skip() } // turned mid-opening
        phone?.onConfig()
    }

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
        introTick.removeCallbacksAndMessages(null)
        if (Build.VERSION.SDK_INT >= 33) (backCallback as? android.window.OnBackInvokedCallback)?.let { onBackInvokedDispatcher.unregisterOnBackInvokedCallback(it) }
        phone?.destroy()
        web.destroy()
        super.onDestroy()
    }

    // ---------- Loading, and no signal ----------

    private inner class Client : WebViewClient() {
        @Deprecated("Fire OS 5 (API 22) calls this one")
        override fun shouldOverrideUrlLoading(view: WebView, url: String) = leave(Uri.parse(url))

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = request.isForMainFrame && leave(request.url)

        override fun onPageFinished(view: WebView, url: String) {
            if (!failed) {
                offline.show(false)
                retryMs = RETRY_FIRST
            }
            // A page loaded after the opening (Try again after a lost connection, a channel's link): it is told the opening
            // is over, or it would wait on its static for one that has already played
            if (intro == null) { introTick.removeCallbacks(tellPage); introTick.post(tellPage) }
            phone?.pageLoaded()
        }

        @Deprecated("Fire OS 5 (API 22) calls this one")
        override fun onReceivedError(view: WebView, errorCode: Int, description: String?, failingUrl: String?) {
            if (Build.VERSION.SDK_INT < 23 && !localGone()) offlineNow()
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame && !localGone()) offlineNow()
        }

        // The page's renderer crashed or was killed for memory: start again rather than close
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            recreate()
            return true
        }
    }

    // A debug build pointed at a laptop's copy of the site (debugSite) that can't be reached, the phone being away from the
    // laptop or adb's reverse gone, forgets it and opens the live site again, rather than show "no signal" with the internet
    // there (seen 11 Dec 2026 on the A35). Release builds only ever have the live site
    private fun localGone(): Boolean {
        if (site == "https://$SITE_HOST") return false
        getSharedPreferences("ogtv", MODE_PRIVATE).edit().remove("debugSite").apply()
        intent.removeExtra("site")
        web.post { recreate() }
        return true
    }

    // Whether a page the WebView was about to open is kept from it. The TV stays on OGTV: anything else isn't opened, as a TV
    // has no browser. A phone opens a channel's page as OGTV on that channel, and anything else (the Terms, a credit's link)
    // in the browser, so the programme plays on
    private fun leave(u: Uri): Boolean {
        if (u.scheme == "about") return false
        if (tv) return !isSite(u)
        if (isSite(u) && u.getQueryParameter("app") == "phone") return false
        val slug = channelSlug(u)
        if (slug != null) { web.loadUrl("$site/$slug/?app=phone"); return true }
        try {
            startActivity(Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE))
        } catch (e: Exception) {
            Toast.makeText(this, u.toString(), Toast.LENGTH_LONG).show()
        }
        return true
    }

    private fun offlineNow() {
        intro?.skip()
        failed = true
        offline.show(true, retryMs) // it counts down to the next try
        offline.requestFocus()
        main.removeCallbacksAndMessages(null)
        main.postDelayed(::retry, retryMs)
        retryMs = (retryMs * 2).coerceAtMost(RETRY_MAX)
    }

    // A try: the no-signal screen stays up meanwhile, saying so (the page coming in takes it away: onPageFinished), so a try that
    // fails again doesn't flicker the page's empty frame between two of them
    private fun retry() {
        main.removeCallbacksAndMessages(null)
        failed = false
        if (offline.visibility == View.VISIBLE) offline.trying()
        web.requestFocus()
        web.loadUrl(startUrl(intent))
    }

    // ---------- Helpers ----------

    fun js(code: String) = web.evaluateJavascript(code, null)

    // A desktop browser's user agent (with this WebView's Chrome version and the OGTV-AndroidTV tag the page looks
    // for, and OGTV-NativeIntro: this app plays the opening itself). With Android's own user agent YouTube serves its touch-screen player, whose pause and skip buttons wait
    // for a tap that never comes on a TV; the desktop player with controls off shows a clean picture.
    private fun tvUserAgent(webViewAgent: String): String {
        val chrome = Regex("Chrome/([\\d.]+)").find(webViewAgent)?.groupValues?.get(1) ?: "120.0.0.0"
        return "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/$chrome Safari/537.36 OGTV-AndroidTV/${version()} OGTV-NativeIntro/1"
    }

    // A phone keeps its WebView's own user agent, so the page and YouTube treat it as Chrome on Android (which the page is
    // made for), tagged for the page: OGTV-Android (the phone app) and OGTV-NativeIntro (the app plays the opening)
    private fun phoneUserAgent(webViewAgent: String) = "$webViewAgent OGTV-Android/${version()} OGTV-NativeIntro/1"

    fun version() = try {
        packageManager.getPackageInfo(packageName, 0).versionName ?: "1"
    } catch (e: Exception) {
        "1"
    }

    // YouTube's player needs a recent WebView. Old devices that never updated it get a one-line hint.
    private fun warnOldWebView() {
        val chrome = Regex("Chrome/(\\d+)").find(web.settings.userAgentString)?.groupValues?.get(1)?.toIntOrNull() ?: return
        if (chrome < MIN_CHROME) Toast.makeText(this, if (tv) R.string.old_webview else R.string.old_webview_phone, Toast.LENGTH_LONG).show()
    }

    companion object {
        const val SITE_HOST = "ogtv.co.in"
        const val RETRY_FIRST = 3_000L
        const val RETRY_MAX = 60_000L
        const val MIN_CHROME = 80
        // Pages of the site that aren't a channel (a link to one opens in the browser)
        val NOT_CHANNELS = setOf("privacy", "terms", "app", "link", "for", "tv", "js", "css", "img", "audio", "fonts", "desc", "worker")

        // Runs at the start of the OGTV page: marks it as the TV app, which plays the opening itself (IntroView),
        // before anything is drawn
        const val TV_CLASS = """(function(){var a=function(){document.documentElement.classList.add("tv-app","native-intro")};""" +
            """if(document.documentElement)a();else document.addEventListener("readystatechange",a,{once:true})})();"""

        // The same for the phone app (app.js sets the rest of its looks once its scripts have run). intro-wait: the console
        // stays dark until the page starts (the opening's dissolve), then comes up in its own order (js/app.js phoneReveal)
        const val PHONE_CLASS = """(function(){var a=function(){document.documentElement.classList.add("phone-app","app","native-intro","intro-wait")};""" +
            """if(document.documentElement)a();else document.addEventListener("readystatechange",a,{once:true})})();"""

        // Runs at the start of every YouTube frame in the home build's phone mode: the frame always reads as in view (hidden
        // false, visibilityState "visible"), and its visibility and freeze events stop before YouTube's own listeners hear them
        const val KEEP_PLAYING = """(function(){try{var d=document,p=function(k,v){try{Object.defineProperty(d,k,{get:function(){return v},configurable:true})}catch(e){}};""" +
            """p("hidden",false);p("webkitHidden",false);p("visibilityState","visible");p("webkitVisibilityState","visible");""" +
            """var s=function(e){e.stopImmediatePropagation()};["visibilitychange","webkitvisibilitychange","freeze"].forEach(function(t){window.addEventListener(t,s,true)})}catch(e){}})();"""

        // With KEEP_PLAYING, in the same frames: playing on unseen (the screen off, another app in front), none of the picture is
        // drawn, and YouTube, told it was in view, took every frame as dropped, judged the phone too slow and kept that for 30 days
        // (yt-player-performance-cap: {"9":359}): 240p in this app alone, while OGTV debug, Brave and the TV had 1080p (by report,
        // 13 Dec 2026). The frames go in the four seconds or so after OGTV leaves the screen: all of them, then none. So a cap kept
        // from before goes as the frame starts, and the drops of a second in which every frame was dropped, or hardly anything was
        // drawn (under five animation frames in 300 ms), aren't reported, nor those of the four seconds before it; the number
        // given runs that much late. A phone that really can't keep up in view, and drops some of its frames, is still spared
        const val KEEP_QUALITY = """(function(){try{["yt-player-performance-cap","yt-player-performance-cap-active-set"].forEach(function(k){localStorage.removeItem(k)})}catch(e){}""" +
            """try{var P=HTMLVideoElement.prototype,real=P.getVideoPlaybackQuality,raf=requestAnimationFrame,seen=new WeakMap();if(!real)return;""" +
            """var of=function(v){var s=seen.get(v);if(!s){s={d:0,t:0,good:0,wait:[],away:true};seen.set(v,s)}return s};""" +
            """P.getVideoPlaybackQuality=function(){var q=real.call(this);return{creationTime:q.creationTime,totalVideoFrames:q.totalVideoFrames,""" +
            """corruptedVideoFrames:q.corruptedVideoFrames||0,droppedVideoFrames:Math.min(q.droppedVideoFrames,of(this).good)}};""" +
            """setInterval(function(){var v=document.querySelector("video");if(!v)return;var n=0;raf(function f(){if(++n<5)raf(f)});setTimeout(function(){""" +
            """var q=real.call(v),s=of(v),d=q.droppedVideoFrames,t=q.totalVideoFrames;if(t<s.t)s.d=s.t=s.good=0,s.wait=[];var dd=d-s.d,away=n<5||dd>4&&dd>=t-s.t-1;""" +
            """if(away||s.away)s.wait=[];else{s.wait.push(dd);if(s.wait.length>4)s.good+=s.wait.shift()}s.away=away;s.d=d;s.t=t},300)},1000)}catch(e){}})();"""

        // Runs at the start of every YouTube frame: hides the player's own overlay (OGTV drives the player itself)
        const val YT_STYLE = """(function(){var css=".ytPlayerControlsContainerHost,.player-controls-background-container,.fullscreen-controls,.ytp-watermark,.ytp-chrome-bottom,.ytp-unmute,ytm-watch-player-controls,.player-controls-content,.player-controls-background,""" +
            """player-top-controls,player-middle-controls,player-bottom-controls,.ytp-pause-overlay,.ytp-chrome-top,.ytp-gradient-top""" +
            """{display:none!important}";function add(){var s=document.createElement("style");s.textContent=css;""" +
            """(document.head||document.documentElement).appendChild(s)}if(document.documentElement)add();""" +
            """else document.addEventListener("readystatechange",add,{once:true})})();"""

        // Remote keys and what the page calls them, laid out like a TV remote: left/right change channel and
        // up/down set the volume (handled here, see volume()). Fire TV remotes have the D-pad, OK, Back, Menu and
        // the media keys; Android TV remotes add numbers, channel keys, Info, Guide and the colour keys.
        val KEYS: Map<Int, String> = buildMap {
            put(KeyEvent.KEYCODE_DPAD_UP, "volup"); put(KeyEvent.KEYCODE_DPAD_DOWN, "voldown")
            put(KeyEvent.KEYCODE_DPAD_LEFT, "left"); put(KeyEvent.KEYCODE_DPAD_RIGHT, "right")
            for (k in listOf(KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER, KeyEvent.KEYCODE_NUMPAD_ENTER, KeyEvent.KEYCODE_BUTTON_A)) put(k, "ok")
            for (k in listOf(KeyEvent.KEYCODE_BACK, KeyEvent.KEYCODE_ESCAPE, KeyEvent.KEYCODE_BUTTON_B)) put(k, "back")
            for (d in 0..9) {
                put(KeyEvent.KEYCODE_0 + d, "$d")
                put(KeyEvent.KEYCODE_NUMPAD_0 + d, "$d")
            }
            put(KeyEvent.KEYCODE_CHANNEL_UP, "chup"); put(KeyEvent.KEYCODE_PAGE_UP, "chup")
            put(KeyEvent.KEYCODE_CHANNEL_DOWN, "chdown"); put(KeyEvent.KEYCODE_PAGE_DOWN, "chdown")
            put(KeyEvent.KEYCODE_LAST_CHANNEL, "last")
            put(KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE, "playpause"); put(KeyEvent.KEYCODE_MEDIA_PLAY, "play")
            put(KeyEvent.KEYCODE_MEDIA_PAUSE, "pause"); put(KeyEvent.KEYCODE_MEDIA_STOP, "pause")
            put(KeyEvent.KEYCODE_MUTE, "mute") // the TV's own mute key (VOLUME_MUTE) stays with the TV
            put(KeyEvent.KEYCODE_MEDIA_FAST_FORWARD, "ff"); put(KeyEvent.KEYCODE_MEDIA_NEXT, "ff")
            put(KeyEvent.KEYCODE_MEDIA_REWIND, "rew"); put(KeyEvent.KEYCODE_MEDIA_PREVIOUS, "rew")
            put(KeyEvent.KEYCODE_INFO, "info"); put(KeyEvent.KEYCODE_GUIDE, "list")
            put(KeyEvent.KEYCODE_MENU, "menu"); put(KeyEvent.KEYCODE_PROG_RED, "red")
            put(KeyEvent.KEYCODE_PROG_GREEN, "green"); put(KeyEvent.KEYCODE_CAPTIONS, "cc")
            put(KeyEvent.KEYCODE_PROG_YELLOW, "list"); put(KeyEvent.KEYCODE_PROG_BLUE, "info")
        }
        val REPEATS = setOf("volup", "voldown", "left", "right", "chup", "chdown", "ff", "rew")
    }
}

/**
 * The page's WebView. Out of sight (the screen off, another app in front) Android tells a WebView its window is hidden, and
 * Chromium then pauses the video playing in it: YouTube's programme stopped the moment the phone's screen went off (seen on
 * the A35, 10 Dec 2026), even with YouTube's own frame told it was in view. The home build, which plays on with the screen
 * off, keeps it as if in view (keepInView); everything else is as Android says. The store build never does this: YouTube's
 * policies don't allow its player to play unseen.
 */
@SuppressLint("ViewConstructor")
class PageView(context: android.content.Context) : WebView(context) {
    var keepInView = false

    override fun onWindowVisibilityChanged(visibility: Int) {
        super.onWindowVisibilityChanged(if (keepInView) View.VISIBLE else visibility)
    }
}
