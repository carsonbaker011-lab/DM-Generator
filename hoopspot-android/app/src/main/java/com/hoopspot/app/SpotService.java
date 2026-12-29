package com.hoopspot.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;

import java.util.Locale;

/** Keeps the chosen spot active while other apps are in front or the screen is off. */
public class SpotService extends Service {
    static final String ACTION_STOP = "com.hoopspot.app.STOP";
    static volatile boolean running;

    private static final String TAG = "HoopSpot";
    private static final String CHANNEL = "spot";
    private static final int NOTIFICATION_ID = 1;
    private static final long TICK_MS = 1000;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock wakeLock;
    private double lat;
    private double lng;

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            try {
                MockGps.push(SpotService.this, lat, lng);
                handler.postDelayed(this, TICK_MS);
            } catch (SecurityException | IllegalArgumentException e) {
                Log.w(TAG, "Mock location access lost", e);
                stopSelf();
            }
        }
    };

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("spot", MODE_PRIVATE);
    }

    static void start(Context c, double lat, double lng) {
        prefs(c).edit()
                .putString("lat", Double.toString(lat))
                .putString("lng", Double.toString(lng))
                .commit();
        c.startForegroundService(new Intent(c, SpotService.class));
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        // Read from prefs so a restart by the system (null intent) resumes the same spot.
        SharedPreferences p = prefs(this);
        lat = Double.parseDouble(p.getString("lat", "0"));
        lng = Double.parseDouble(p.getString("lng", "0"));
        try {
            int type = Build.VERSION.SDK_INT >= 34
                    ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE : 0;
            startForeground(NOTIFICATION_ID, notification(), type);
            if (!running) MockGps.install(this);
        } catch (RuntimeException e) {
            Log.e(TAG, "Could not start", e);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (wakeLock == null) {
            wakeLock = getSystemService(PowerManager.class)
                    .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "HoopSpot:spot");
            wakeLock.acquire();
        }
        running = true;
        handler.removeCallbacks(tick);
        tick.run();
        return START_STICKY;
    }

    @Override public void onDestroy() {
        handler.removeCallbacks(tick);
        MockGps.remove(this);
        if (wakeLock != null) wakeLock.release();
        running = false;
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) {
        return null;
    }

    private Notification notification() {
        getSystemService(NotificationManager.class).createNotificationChannel(
                new NotificationChannel(CHANNEL, "Active spot", NotificationManager.IMPORTANCE_LOW));
        PendingIntent open = PendingIntent.getActivity(this, 0,
                new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent stop = PendingIntent.getService(this, 1,
                new Intent(this, SpotService.class).setAction(ACTION_STOP),
                PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat)
                .setColor(0xFFE8712A)
                .setContentTitle("Holding your spot")
                .setContentText(String.format(Locale.US, "%.5f, %.5f", lat, lng))
                .setContentIntent(open)
                .setOngoing(true)
                .setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
                .addAction(new Notification.Action.Builder(null, "Stop", stop).build())
                .build();
    }
}
