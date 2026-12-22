package com.bookmaker.pro

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.print.PrintAttributes
import android.print.PrintManager
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import java.io.File
import java.nio.charset.StandardCharsets

class MainActivity : Activity() {

    private var webView: WebView? = null
    private var printWebView: WebView? = null

    private var pendingBytes: ByteArray = ByteArray(0)

    companion object {
        private const val REQ_SAVE_FILE = 2001
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        try {
            val container = FrameLayout(this).apply {
                setBackgroundColor(Color.parseColor("#0F172A"))
                fitsSystemWindows = true
            }

            val wv = WebView(this).apply {
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.allowFileAccess = true
                settings.useWideViewPort = true
                settings.loadWithOverviewMode = true
                settings.builtInZoomControls = false
                settings.defaultTextEncodingName = "UTF-8"
            }

            wv.addJavascriptInterface(AndroidBridge(), "AndroidBridge")
            wv.webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean = false
            }

            container.addView(
                wv,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
                )
            )
            setContentView(container)

            val hasIndex = try {
                assets.open("index.html").close()
                true
            } catch (_: Exception) {
                false
            }

            if (hasIndex) {
                wv.loadUrl("file:///android_asset/index.html")
            } else {
                wv.loadData(
                    "<html><body style='font-family:sans-serif;padding:24px;'><h2>index.html Missing!</h2><p>Please add app/src/main/assets/index.html.</p></body></html>",
                    "text/html",
                    "UTF-8"
                )
            }

            webView = wv
        } catch (e: Throwable) {
            val scroll = ScrollView(this)
            val tv = TextView(this).apply {
                setPadding(32, 64, 32, 32)
                setTextColor(Color.RED)
                textSize = 14f
                text = "App Error:\n\n${e.stackTraceToString()}"
            }
            scroll.addView(tv)
            setContentView(scroll)
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_SAVE_FILE && resultCode == RESULT_OK) {
            val uri = data?.data ?: return
            try {
                contentResolver.openOutputStream(uri)?.use { out ->
                    out.write(pendingBytes)
                    out.flush()
                }
                Toast.makeText(this, "File saved to device storage!", Toast.LENGTH_LONG).show()
            } catch (e: Exception) {
                Toast.makeText(this, "Save failed: ${e.message}", Toast.LENGTH_LONG).show()
            }
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        val wv = webView
        if (wv == null) {
            super.onBackPressed()
            return
        }
        wv.evaluateJavascript("window.handleAndroidBack ? window.handleAndroidBack() : 'exit'") { res ->
            if (res == "\"exit\"" || res == "null") {
                finish()
            }
        }
    }

    inner class AndroidBridge {

        @JavascriptInterface
        fun exportPdf(bookHtml: String, bookTitle: String, pageSize: String) {
            runOnUiThread {
                val safeTitle = bookTitle.trim().ifEmpty { "My-Book" }
                val pwv = WebView(this@MainActivity)
                pwv.settings.javaScriptEnabled = false
                pwv.settings.defaultTextEncodingName = "UTF-8"

                var printed = false
                pwv.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView?, url: String?) {
                        if (printed) return
                        printed = true

                        val pm = getSystemService(Context.PRINT_SERVICE) as PrintManager
                        val adapter = pwv.createPrintDocumentAdapter(safeTitle)
                        val mediaSize = when (pageSize) {
                            "A5" -> PrintAttributes.MediaSize.ISO_A5
                            "Letter" -> PrintAttributes.MediaSize.NA_LETTER
                            else -> PrintAttributes.MediaSize.ISO_A4
                        }
                        val attrs = PrintAttributes.Builder()
                            .setMediaSize(mediaSize)
                            .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                            .build()
                        pm.print(safeTitle, adapter, attrs)
                        printWebView = pwv
                    }
                }
                pwv.loadDataWithBaseURL(null, bookHtml, "text/html", "UTF-8", null)
            }
        }

        @JavascriptInterface
        fun exportDocxBase64(base64Str: String, fileName: String) {
            runOnUiThread {
                val clean = fileName.trim().ifEmpty { "My-Book" }
                    .replace(Regex("[\\\\/:*?\"<>|]"), "-")
                pendingBytes = Base64.decode(base64Str, Base64.DEFAULT)
                val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    putExtra(Intent.EXTRA_TITLE, "$clean.docx")
                }
                startActivityForResult(intent, REQ_SAVE_FILE)
            }
        }

        @JavascriptInterface
        fun saveDraft(json: String) {
            try {
                File(filesDir, "book_pro_draft.json").writeText(json, StandardCharsets.UTF_8)
            } catch (_: Exception) {
            }
        }

        @JavascriptInterface
        fun loadDraft(): String {
            return try {
                val f = File(filesDir, "book_pro_draft.json")
                if (f.exists()) f.readText(StandardCharsets.UTF_8) else ""
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun showToast(msg: String) {
            runOnUiThread {
                Toast.makeText(this@MainActivity, msg, Toast.LENGTH_SHORT).show()
            }
        }
    }
}
