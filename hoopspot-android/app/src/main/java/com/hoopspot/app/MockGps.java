package com.hoopspot.app;

import android.app.AppOpsManager;
import android.content.Context;
import android.location.Location;
import android.location.LocationManager;
import android.location.provider.ProviderProperties;
import android.os.Process;
import android.os.SystemClock;

/** Thin wrapper around Android's official test-provider (mock location) API. */
final class MockGps {
    private static final String[] PROVIDERS = {
        LocationManager.GPS_PROVIDER,
        LocationManager.NETWORK_PROVIDER,
        LocationManager.FUSED_PROVIDER,
    };

    private MockGps() {}

    /** True once the user picks this app under Developer options > Select mock location app. */
    static boolean isAllowed(Context c) {
        AppOpsManager ops = c.getSystemService(AppOpsManager.class);
        return ops.checkOpNoThrow(AppOpsManager.OPSTR_MOCK_LOCATION,
                Process.myUid(), c.getPackageName()) == AppOpsManager.MODE_ALLOWED;
    }

    static void install(Context c) {
        LocationManager lm = c.getSystemService(LocationManager.class);
        ProviderProperties props = new ProviderProperties.Builder()
                .setAccuracy(ProviderProperties.ACCURACY_FINE)
                .setPowerUsage(ProviderProperties.POWER_USAGE_LOW)
                .setHasAltitudeSupport(true)
                .setHasSpeedSupport(true)
                .setHasBearingSupport(true)
                .build();
        for (String p : PROVIDERS) {
            lm.addTestProvider(p, props);
            lm.setTestProviderEnabled(p, true);
        }
    }

    /** Reports the same point again with a fresh timestamp: standing still. */
    static void push(Context c, double lat, double lng) {
        LocationManager lm = c.getSystemService(LocationManager.class);
        for (String p : PROVIDERS) {
            Location l = new Location(p);
            l.setLatitude(lat);
            l.setLongitude(lng);
            l.setAltitude(0);
            l.setAccuracy(5f);
            l.setSpeed(0f);
            l.setBearing(0f);
            l.setTime(System.currentTimeMillis());
            l.setElapsedRealtimeNanos(SystemClock.elapsedRealtimeNanos());
            lm.setTestProviderLocation(p, l);
        }
    }

    /** Hands the providers back to the real hardware. */
    static void remove(Context c) {
        LocationManager lm = c.getSystemService(LocationManager.class);
        for (String p : PROVIDERS) {
            try {
                lm.removeTestProvider(p);
            } catch (SecurityException | IllegalArgumentException ignored) {
                // Not selected as the mock app any more, or nothing to remove.
            }
        }
    }
}
