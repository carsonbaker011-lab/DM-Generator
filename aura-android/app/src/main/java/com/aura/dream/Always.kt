package com.aura.dream

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.BatteryManager
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.service.notification.NotificationListenerService

/** Always mode: Aura appears when the screen goes off while Spotify plays, plugged in or not. */
object Always {
    private const val KEY = "always"
    private fun prefs(c: Context) = c.getSharedPreferences("aura", Context.MODE_PRIVATE)
    fun wanted(c: Context) = prefs(c).getBoolean(KEY, false)
    fun set(c: Context, on: Boolean) = prefs(c).edit().putBoolean(KEY, on).apply()

    /** Android only lets an app open itself from the background with the "display over other apps" permission. */
    fun ready(c: Context) = wanted(c) && Settings.canDrawOverlays(c)

    // Pressing power while Aura is up must really turn the screen off. The screen-off broadcast can arrive
    // before or after the display stops, so the display also notes that it was up at that moment.
    var showing = false
    var turnedOff = false // cleared when the screen comes back on
}

/** Calls back when something covers the front of the phone, such as a pocket or a table. */
class Cover(ctx: Context, private val changed: (Boolean) -> Unit) : SensorEventListener {
    private val manager = ctx.getSystemService(SensorManager::class.java)
    private val sensor: Sensor? = manager.getDefaultSensor(Sensor.TYPE_PROXIMITY)

    fun start() = sensor != null && manager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL)
    fun stop() = manager.unregisterListener(this)
    override fun onSensorChanged(e: SensorEvent) = changed(e.values[0] < minOf(e.sensor.maximumRange, 5f))
    override fun onAccuracyChanged(s: Sensor?, accuracy: Int) {}
}

/** Notification access is what lets an app follow media sessions. Aura never looks at notifications. */
class MediaAccess : NotificationListenerService() {
    private val main = Handler(Looper.getMainLooper())
    private var registered = false
    private var cover: Cover? = null

    private val screen = object : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            if (i.action == Intent.ACTION_SCREEN_ON) Always.turnedOff = false
            else if (shouldShow()) showUnlessCovered()
        }
    }

    override fun onListenerConnected() {
        if (registered) return
        registered = true
        registerReceiver(screen, IntentFilter(Intent.ACTION_SCREEN_OFF).apply { addAction(Intent.ACTION_SCREEN_ON) })
    }

    override fun onListenerDisconnected() = release()
    override fun onDestroy() { release(); super.onDestroy() }

    private fun release() {
        if (registered) unregisterReceiver(screen)
        registered = false
        cover?.stop()
        main.removeCallbacksAndMessages(null)
    }

    private fun shouldShow() = Always.ready(this) && !Always.showing && !Always.turnedOff && batteryOk() && spotifyPlaying()

    private fun batteryOk(): Boolean {
        val b = getSystemService(BatteryManager::class.java)
        return b.isCharging || b.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) > 15
    }

    private fun spotifyPlaying() = try {
        getSystemService(MediaSessionManager::class.java)
            .getActiveSessions(ComponentName(this, MediaAccess::class.java))
            .any { it.packageName in NowPlaying.SPOTIFY && it.playbackState?.state == PlaybackState.STATE_PLAYING }
    } catch (e: SecurityException) { false }

    private fun showUnlessCovered() {
        // Keep the phone awake just long enough for one sensor reading.
        getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "aura:show").acquire(3000)
        cover?.stop()
        main.removeCallbacksAndMessages(null)
        var done = false
        fun decide(covered: Boolean) {
            if (done) return
            done = true
            cover?.stop()
            main.removeCallbacksAndMessages(null)
            // The user may have woken the phone or paused in the meantime.
            val awake = getSystemService(PowerManager::class.java).isInteractive
            if (!covered && !awake && shouldShow()) startActivity(Intent(this, AlwaysActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION))
        }
        val sensing = Cover(this, ::decide).also { cover = it }.start()
        main.postDelayed({ decide(false) }, if (sensing) 800 else 0)
    }
}
