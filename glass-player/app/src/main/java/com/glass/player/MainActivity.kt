package com.glass.player

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.KeyEvent
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.FileNotFoundException

private const val HOST = "glass.player.local"
private const val SPOTIFY = "com.spotify.music"

/** Hosts the web interface in assets/www and the few things a web page cannot do itself. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private var ready = false
    private var pendingCallback: String? = null
    private var insets = "0,0,0,0"

    @SuppressLint("SetJavaScriptEnabled")
    @Suppress("DEPRECATION")
    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        web = WebView(this)
        web.setBackgroundColor(getColor(R.color.ink))
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = false
        web.settings.allowContentAccess = false
        web.settings.textZoom = 100
        web.overScrollMode = View.OVER_SCROLL_NEVER
        web.webViewClient = Client()
        web.addJavascriptInterface(Bridge(), "Native")
        web.systemUiVisibility = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
            View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        web.setOnApplyWindowInsetsListener { _, i ->
            val d = resources.displayMetrics.density
            insets = listOf(i.systemWindowInsetTop, i.systemWindowInsetRight, i.systemWindowInsetBottom, i.systemWindowInsetLeft)
                .joinToString(",") { (it / d).toInt().toString() }
            sendInsets()
            i.consumeSystemWindowInsets()
        }
        setContentView(web)
        takeCallback(intent)
        web.loadUrl("https://$HOST/index.html")
        if (Build.VERSION.SDK_INT >= 33) onBackInvokedDispatcher.registerOnBackInvokedCallback(0) { back() }
    }

    override fun onNewIntent(i: Intent) { super.onNewIntent(i); takeCallback(i) }
    override fun onResume() { super.onResume(); web.onResume() }
    override fun onPause() { web.onPause(); super.onPause() }
    override fun onDestroy() { web.destroy(); super.onDestroy() }

    @Deprecated("Needed below Android 13")
    override fun onBackPressed() = back()

    private fun back() = web.evaluateJavascript("window.goBack ? goBack() : false") { if (it != "true") moveTaskToBack(true) }

    /** Spotify's login page returns to glassplayer://callback. The page checks its state value before using it. */
    private fun takeCallback(i: Intent?) {
        val uri = i?.data ?: return
        if (uri.scheme != "glassplayer") return
        i.data = null
        pendingCallback = uri.toString()
        deliver()
    }

    private fun deliver() {
        val cb = pendingCallback ?: return
        if (!ready) return
        pendingCallback = null
        web.evaluateJavascript("onLogin(${JSONObject.quote(cb)})", null)
    }

    private fun sendInsets() { if (ready) web.evaluateJavascript("setInsets($insets)", null) }

    private inner class Client : WebViewClient() {
        override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? {
            if (r.url.host != HOST) return null
            val path = r.url.path.orEmpty().trimStart('/')
            val type = when (path.substringAfterLast('.')) {
                "html" -> "text/html"; "js" -> "text/javascript"; "css" -> "text/css"; "woff2" -> "font/woff2"
                else -> "application/octet-stream"
            }
            return try { WebResourceResponse(type, "utf-8", assets.open("www/$path")) }
                catch (e: FileNotFoundException) { WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, ByteArrayInputStream(ByteArray(0))) }
        }

        // The page never navigates. Links open in their own app.
        override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean { open(r.url); return true }

        override fun onPageFinished(v: WebView, url: String) { ready = true; sendInsets(); deliver() }
    }

    private fun open(uri: Uri): Boolean {
        if (uri.scheme != "https" && uri.scheme != "spotify") return false
        return try { startActivity(Intent(Intent.ACTION_VIEW, uri)); true } catch (e: ActivityNotFoundException) { false }
    }

    private inner class Bridge {
        @JavascriptInterface fun clientId() = BuildConfig.CLIENT_ID

        @JavascriptInterface fun deviceName(): String =
            Settings.Global.getString(contentResolver, Settings.Global.DEVICE_NAME) ?: Build.MODEL

        @JavascriptInterface fun openUrl(url: String) = open(Uri.parse(url))

        /** Asks Spotify to start in the background, the way a headset button does. */
        @JavascriptInterface fun wakeSpotify() {
            val i = Intent(Intent.ACTION_MEDIA_BUTTON).setPackage(SPOTIFY)
            val r = packageManager.queryBroadcastReceivers(i, 0).firstOrNull()?.activityInfo ?: return
            i.component = ComponentName(r.packageName, r.name)
            for (action in intArrayOf(KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP))
                sendBroadcast(Intent(i).putExtra(Intent.EXTRA_KEY_EVENT, KeyEvent(action, KeyEvent.KEYCODE_MEDIA_PLAY)))
        }

        @JavascriptInterface fun openSpotify(): Boolean {
            val i = packageManager.getLaunchIntentForPackage(SPOTIFY) ?: return false
            startActivity(i)
            return true
        }
    }
}
