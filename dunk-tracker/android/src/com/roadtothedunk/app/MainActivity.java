package com.roadtothedunk.app;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.view.HapticFeedbackConstants;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/** Full-screen shell around the bundled page. No internet permission: everything stays on the phone. */
public class MainActivity extends Activity {
    private WebView web;
    private int cutPx;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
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
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(0xFF48667A);
        frame.addView(web);
        setContentView(frame);
        getWindow().setDecorFitsSystemWindows(false);
        frame.setOnApplyWindowInsetsListener((v, insets) -> {
            // make room for the keyboard so it never covers the note being typed
            v.setPadding(0, 0, 0, insets.getInsets(WindowInsets.Type.ime()).bottom);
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
        web.evaluateJavascript("window.reloadDocs&&reloadDocs()", null); // the widget may have changed them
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
            return Store.load(MainActivity.this);
        }

        @JavascriptInterface
        public boolean save(String id, String json) {
            boolean ok = Store.save(MainActivity.this, id, json);
            Widget.refresh(MainActivity.this);
            return ok;
        }

        /** Asks the home screen to add the widget. False if it can't, so the page can explain the manual way. */
        @JavascriptInterface
        public boolean pinWidget() {
            AppWidgetManager m = getSystemService(AppWidgetManager.class);
            return m.isRequestPinAppWidgetSupported()
                    && m.requestPinAppWidget(new ComponentName(MainActivity.this, Widget.class), null, null);
        }

        @JavascriptInterface
        public String clips() {
            return Vault.list(MainActivity.this);
        }

        @JavascriptInterface
        public void record(String goal) {
            startActivity(new Intent(MainActivity.this, RecordActivity.class).putExtra("goal", goal));
        }

        /** Does nothing while the vault is locked. */
        @JavascriptInterface
        public void play(String id) {
            if (Vault.unlocked(MainActivity.this)) startActivity(new Intent(MainActivity.this, PlayActivity.class).putExtra("id", id));
        }

        @JavascriptInterface
        public boolean deleteClip(String id) {
            return Vault.delete(MainActivity.this, id);
        }

        @JavascriptInterface
        public boolean exportClip(String id) {
            return Vault.export(MainActivity.this, id);
        }

        @JavascriptInterface
        public void haptic() {
            web.post(() -> web.performHapticFeedback(HapticFeedbackConstants.CONFIRM));
        }
    }
}
