package si.thebharat.ogtv

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder

/**
 * The home build only (declared in src/home/AndroidManifest.xml): while OGTV plays out of sight (music with the screen off),
 * a foreground service with a media notification keeps the app, and so the page and its player, alive, as music players
 * do. Its buttons (previous channel, play/pause, next channel) go to the page through [Phone]. YouTube's policies don't
 * allow its player to play unseen, so this build is for the owner's own devices and is never distributed.
 */
class PlaybackService : Service() {
    override fun onCreate() {
        super.onCreate()
        running = true
        if (Build.VERSION.SDK_INT >= 26) (getSystemService(NOTIFICATION_SERVICE) as NotificationManager)
            .createNotificationChannel(NotificationChannel(CHANNEL, getString(R.string.playing_channel), NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val p = Phone.current
        when (intent?.action) {
            "prev" -> p?.remote("chdown")
            "next" -> p?.remote("chup")
            "toggle" -> p?.remote(if (p.playing) "pause" else "play")
        }
        val n = p?.notification(this) ?: bare()
        if (Build.VERSION.SDK_INT >= 29) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK) else startForeground(ID, n)
        if (p == null) stopSelf() // the app has gone: nothing to play
        return START_NOT_STICKY
    }

    // Swiped away from the recent apps: OGTV closes for good, programme, page and notification, instead of playing on unseen
    // in the background (by request, 10 Dec 2026). Android calls this because stopWithTask is left false (the manifest)
    override fun onTaskRemoved(rootIntent: Intent?) {
        running = false // first: the page's last word as it pauses (Phone.publish) mustn't post the notification again (see stop)
        Phone.current?.close()
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE) else @Suppress("DEPRECATION") stopForeground(true)
        clear(this)
        stopSelf()
        super.onTaskRemoved(rootIntent)
    }

    private fun bare(): Notification =
        (if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL) else @Suppress("DEPRECATION") Notification.Builder(this))
            .setSmallIcon(R.drawable.ic_notify).setContentTitle("OGTV").build()

    override fun onDestroy() {
        running = false
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val CHANNEL = "playing"
        const val ID = 7
        @Volatile var running = false

        fun start(ctx: Context) {
            if (!BuildConfig.HOME) return
            if (running) return refresh(ctx)
            val i = Intent(ctx, PlaybackService::class.java)
            try { if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i) } catch (e: Exception) {} // not allowed from the background: it waits for the next time OGTV is in sight
        }

        // The notification follows what is on. A media session's notification needs no notification permission (Android 13
        // exempts them), so none is asked for
        @SuppressLint("NotificationPermission")
        fun refresh(ctx: Context) {
            if (!running) return
            val p = Phone.current ?: return
            (ctx.getSystemService(NOTIFICATION_SERVICE) as NotificationManager).notify(ID, p.notification(ctx))
        }

        // Stopping counts as stopped at once (by request, 11 Dec 2026: the notification stayed at the top after OGTV closed).
        // Closing pauses the page, and the page's answer (a state message, Phone.publish → refresh) could come after the
        // service had let its notification go but before it was gone: posted again, the notification belonged to no service,
        // so it outlived the app, ongoing and not to be swiped away. Now nothing posts it once stopping has begun, and it is
        // cleared outright
        fun stop(ctx: Context) {
            if (running) { running = false; ctx.stopService(Intent(ctx, PlaybackService::class.java)) }
            clear(ctx)
        }

        // The notification gone (also one left behind by an earlier copy of the app that closed or was ended: Phone clears it
        // when OGTV starts with nothing playing out of sight)
        fun clear(ctx: Context) {
            try { (ctx.getSystemService(NOTIFICATION_SERVICE) as NotificationManager).cancel(ID) } catch (e: Exception) {}
        }
    }
}
