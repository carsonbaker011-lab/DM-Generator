package com.roadtothedunk.app;

import android.app.Activity;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.HapticFeedbackConstants;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Full-screen shell around the bundled page. No internet permission: everything stays on the phone. */
public class MainActivity extends Activity {
    private WebView web;
    private SharedPreferences prefs;
    private int cutPx;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("dunk", MODE_PRIVATE);
        web = new WebView(this);
        web.setBackgroundColor(0xFF48667A);
        web.setVerticalScrollBarEnabled(false);
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setTextZoom(100);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView v, String url) {
                sendCutout();
            }

            /** Android can kill the page to free memory; reopen it instead of crashing. Progress is already saved. */
            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
                recreate();
                return true;
            }
        });
        setContentView(web);
        getWindow().setDecorFitsSystemWindows(false);
        web.setOnApplyWindowInsetsListener((v, insets) -> {
            cutPx = insets.getInsets(WindowInsets.Type.displayCutout()).top;
            sendCutout();
            return insets;
        });
        web.loadUrl("file:///android_asset/index.html");
        hideBars();
    }

    private void sendCutout() {
        float dp = cutPx / getResources().getDisplayMetrics().density;
        web.evaluateJavascript("document.documentElement&&document.documentElement.style.setProperty('--cut','" + dp + "px')", null);
    }

    private void hideBars() {
        WindowInsetsController c = getWindow().getDecorView().getWindowInsetsController();
        if (c == null) return;
        c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsets.Type.systemBars());
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) hideBars();
    }

    /** Back closes the menu or exercise library first, then leaves the app. */
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("!!(window.goBack&&goBack())", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    private class Bridge {
        @JavascriptInterface
        public String load() {
            return prefs.getString("docs", "{}");
        }

        @JavascriptInterface
        public boolean save(String json) {
            return prefs.edit().putString("docs", json).commit();
        }

        @JavascriptInterface
        public void haptic() {
            web.post(() -> web.performHapticFeedback(HapticFeedbackConstants.CONFIRM));
        }
    }
}
