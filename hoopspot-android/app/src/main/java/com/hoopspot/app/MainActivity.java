package com.hoopspot.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONException;
import org.json.JSONObject;

/** Hosts the map (assets/index.html) and connects its Start/Stop button to SpotService. */
public class MainActivity extends Activity {
    private WebView web;

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        // Left over from a killed process: give the real GPS back.
        if (!SpotService.running && MockGps.isAllowed(this)) MockGps.remove(this);

        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        // OpenStreetMap asks apps to identify themselves.
        web.getSettings().setUserAgentString("HoopSpot/1.0 (Android; com.hoopspot.app)");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                // Only the bundled page runs in here; links open in the browser.
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl()));
                } catch (ActivityNotFoundException ignored) {
                    // No browser installed.
                }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "Native");
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    private void startSpot(double lat, double lng) {
        if (!MockGps.isAllowed(this)) {
            showSetup();
            return;
        }
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            // Optional: it only controls whether the Stop notification is visible.
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 0);
        }
        SpotService.start(this, lat, lng);
    }

    private void showSetup() {
        boolean dev = Settings.Global.getInt(getContentResolver(),
                Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0) == 1;
        AlertDialog.Builder b = new AlertDialog.Builder(this)
                .setNegativeButton("Not now", null);
        if (dev) {
            b.setTitle("Pick HoopSpot as the mock app")
                    .setMessage("In Developer options, tap \"Select mock location app\" and choose "
                            + "HoopSpot. Then come back and press Start.")
                    .setPositiveButton("Open", (d, w) ->
                            open(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS));
        } else {
            b.setTitle("Turn on Developer options")
                    .setMessage("Tap \"Software information\", then tap \"Build number\" 7 times. "
                            + "Then come back and press Start for the last step.")
                    .setPositiveButton("Open", (d, w) -> open(Settings.ACTION_DEVICE_INFO_SETTINGS));
        }
        b.show();
    }

    private void open(String action) {
        try {
            startActivity(new Intent(action));
        } catch (ActivityNotFoundException e) {
            startActivity(new Intent(Settings.ACTION_SETTINGS));
        }
    }

    /** Called from assets/index.html, on a WebView thread. */
    private class Bridge {
        @JavascriptInterface public String state() throws JSONException {
            SharedPreferences p = SpotService.prefs(MainActivity.this);
            JSONObject o = new JSONObject().put("running", SpotService.running);
            if (p.contains("lat")) {
                o.put("lat", Double.parseDouble(p.getString("lat", "0")));
                o.put("lng", Double.parseDouble(p.getString("lng", "0")));
            }
            return o.toString();
        }

        @JavascriptInterface public void start(double lat, double lng) {
            runOnUiThread(() -> startSpot(lat, lng));
        }

        @JavascriptInterface public void stop() {
            runOnUiThread(() -> stopService(new Intent(MainActivity.this, SpotService.class)));
        }
    }
}
