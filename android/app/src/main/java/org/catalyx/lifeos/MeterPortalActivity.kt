package org.catalyx.lifeos

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.net.http.SslError
import android.os.Bundle
import android.view.Gravity
import android.webkit.CookieManager
import android.webkit.SslErrorHandler
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject
import org.json.JSONTokener

/**
 * An Andhra Pradesh DISCOM's own website (APSPDCL, APCPDCL or APEPDCL), opened inside the app. The household signs in
 * or types its service number, OTP and the sum on the page itself: the app never fills in a form and never sees what
 * is typed. When the units are on screen, "Send this page" passes the page's visible text to LiFE-OS, which reads and
 * checks the units on its server. Nothing is sent until the household taps it and agrees.
 *
 * Rules: only https pages on that DISCOM's own sites load, the address is always shown at the top, and any certificate
 * problem stops the page.
 */
class MeterPortalActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var address: TextView
    private lateinit var status: TextView
    private lateinit var page: Config.ApPage

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setResult(RESULT_CANCELED)
        page = Config.AP_PAGES[intent.getStringExtra(EXTRA_PAGE)] ?: run { finish(); return }

        val pad = (12 * resources.displayMetrics.density).toInt()
        address = TextView(this).apply {
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#1B5237"))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val send = Button(this).apply {
            text = "Send this page"
            setOnClickListener { sendPage() }
        }
        val cancel = Button(this).apply {
            text = "Cancel"
            setOnClickListener { finish() }
        }
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(pad, pad / 2, pad / 2, pad / 2)
            setBackgroundColor(Color.parseColor("#EAF4EE"))
            addView(address)
            addView(send)
            addView(cancel)
        }
        status = TextView(this).apply {
            textSize = 13f
            setPadding(pad, pad / 2, pad, pad / 2)
            text = page.hint + " Only the page's text is sent to LiFE-OS, never your password or OTP."
        }
        web = WebView(this).apply {
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f)
        }
        setContentView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(bar)
            addView(status)
            addView(web)
        })

        web.settings.apply {
            javaScriptEnabled = true // the DISCOM pages need it
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
        }
        CookieManager.getInstance().setAcceptCookie(true)
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (Config.isApHost(page.discom, request.url)) return false
                showStatus("LiFE-OS only opens ${page.discom}'s own website here. That link was blocked.", error = true)
                return true
            }

            override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) = showAddress(url)

            override fun onReceivedSslError(view: WebView, handler: SslErrorHandler, error: SslError) {
                handler.cancel()
                showStatus("The connection to ${page.discom} is not secure, so it was stopped. Check your network and try again.", error = true)
            }
        }
        if (savedInstanceState != null) web.restoreState(savedInstanceState) else web.loadUrl(page.url)
    }

    private fun showAddress(url: String) {
        val uri = Uri.parse(url)
        val official = Config.isApHost(page.discom, uri)
        address.text = if (official) "\uD83D\uDD12 ${uri.host}  ·  ${page.discom}" else "⚠ ${uri.host ?: url}"
        address.setTextColor(Color.parseColor(if (official) "#1B5237" else "#B85F17"))
    }

    private fun showStatus(message: String, error: Boolean = false) {
        runOnUiThread {
            status.text = message
            status.setTextColor(Color.parseColor(if (error) "#B85F17" else "#333333"))
        }
    }

    /** Reads the visible text of the page (and of same-site frames), asks the household, then hands it to LiFE-OS. */
    private fun sendPage() {
        val url = web.url ?: ""
        if (!Config.isApHost(page.discom, Uri.parse(url))) {
            showStatus("Open a page on ${page.discom}'s website first.", error = true)
            return
        }
        web.evaluateJavascript(READ_TEXT_JS) { raw ->
            val text = (try { JSONTokener(raw).nextValue() as? String } catch (_: Exception) { null }).orEmpty().trim()
            if (text.length < 20) {
                showStatus("The page has no text yet. Wait for it to load, then tap Send this page.", error = true)
                return@evaluateJavascript
            }
            AlertDialog.Builder(this)
                .setTitle("Send this page to LiFE-OS?")
                .setMessage("LiFE-OS reads your units from the text on this page and checks them. Your password and OTP are never sent. Open the page that shows your units or bill details before you send.")
                .setPositiveButton("Send") { _, _ ->
                    MeterHandoff.put(page.discom, page.key, url, text)
                    setResult(RESULT_OK)
                    finish()
                }
                .setNegativeButton("Not yet", null)
                .show()
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    @Deprecated("Back handling for a plain Activity")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else super.onBackPressed()
    }

    companion object {
        const val EXTRA_PAGE = "page"
        private const val MAX_CHARS = 60000

        /** The page's visible text, plus the text of frames from the same site. Form fields are not read. */
        private val READ_TEXT_JS = """
            (function(){
              var parts=[document.body?document.body.innerText:''];
              var frames=document.querySelectorAll('iframe,frame');
              for(var i=0;i<frames.length;i++){try{var d=frames[i].contentDocument;if(d&&d.body)parts.push(d.body.innerText);}catch(e){}}
              return parts.join('\n').slice(0,$MAX_CHARS);
            })()
        """.trimIndent()
    }
}

/** Holds the page text between the DISCOM screen and the LiFE-OS page, in memory only. Taking it clears it. */
object MeterHandoff {
    private class Page(val discom: String, val key: String, val url: String, val text: String)

    @Volatile
    private var pending: Page? = null

    fun put(discom: String, key: String, url: String, text: String) {
        pending = Page(discom, key, url, text)
    }

    fun has(): Boolean = pending != null

    /** JSON {"discom","pageKey","url","text"} for the page, or "" when there is none. */
    @Synchronized
    fun takeJson(): String {
        val p = pending ?: return ""
        pending = null
        return JSONObject().put("discom", p.discom).put("pageKey", p.key).put("url", p.url).put("text", p.text).toString()
    }
}

/** Text shared into the app from another app (a gas refill SMS), in memory only. Taking it clears it. */
object SharedText {
    @Volatile
    private var pending: String? = null

    fun put(text: String) {
        pending = text.take(2000)
    }

    @Synchronized
    fun take(): String {
        val t = pending ?: return ""
        pending = null
        return t
    }
}
