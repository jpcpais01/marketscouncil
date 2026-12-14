package com.jpcpais01.marketlens;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.DisplayCutout;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private WebView web;
    private String cutouts = "";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        WindowManager.LayoutParams layout = getWindow().getAttributes();
        layout.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
            ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
            : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        getWindow().setAttributes(layout);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);

        web = new WebView(this);
        web.setBackgroundColor(0xff060609);
        web.setVerticalScrollBarEnabled(false);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = web.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new LocalClient());
        web.setOnApplyWindowInsetsListener((view, insets) -> {
            DisplayCutout camera = insets.getDisplayCutout();
            float scale = getResources().getDisplayMetrics().density;
            int top = camera == null ? 0 : Math.round(camera.getSafeInsetTop() / scale);
            int bottom = camera == null ? 0 : Math.round(camera.getSafeInsetBottom() / scale);
            int side = camera == null ? 0 : Math.round(Math.max(camera.getSafeInsetLeft(),
                camera.getSafeInsetRight()) / scale);
            cutouts = "document.documentElement.style.cssText='--cutout-top:" + top
                + "px;--cutout-side:" + side + "px;--cutout-bottom:" + bottom + "px'";
            web.evaluateJavascript(cutouts, null);
            if (Build.VERSION.SDK_INT >= 30) {
                int keyboard = insets.getInsets(WindowInsets.Type.ime()).bottom;
                view.setPadding(0, 0, 0, keyboard);
                return WindowInsets.CONSUMED;
            }
            return insets;
        });
        setContentView(web);
        if (Build.VERSION.SDK_INT >= 33)
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::goBack);
        web.loadUrl("https://" + HOST + "/");
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (!focused) return;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controls = getWindow().getInsetsController();
            if (controls == null) return;
            controls.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            controls.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    private void goBack() {
        web.evaluateJavascript("window.marketLensBack?.()", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    @Override public void onBackPressed() { goBack(); }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

    private final class LocalClient extends WebViewClient {
        @Override public void onPageFinished(WebView view, String url) {
            view.evaluateJavascript(cutouts, null);
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (request.isForMainFrame() && "https".equals(url.getScheme())
                && "polymarket.com".equals(url.getHost())) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (ActivityNotFoundException e) {
                    Toast.makeText(MainActivity.this, "No browser available", Toast.LENGTH_SHORT).show();
                }
            }
            return true;
        }

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            // The WebView may load external HTTPS artwork, but never a remote document.
            if (!HOST.equals(url.getHost()))
                return !request.isForMainFrame() && "https".equals(url.getScheme()) ? null : error();
            String path = url.getPath();
            if (!"https".equals(url.getScheme()) || !"GET".equals(request.getMethod())
                || path == null || path.contains("..")) return error();
            try {
                if (path.startsWith("/data/")) return data(path.substring(6), url.getEncodedQuery());
                String file = path.equals("/") ? "index.html" : path.substring(1);
                String mime;
                if (file.equals("index.html")) mime = "text/html";
                else if (file.endsWith(".js")) mime = "application/javascript";
                else if (file.endsWith(".css")) mime = "text/css";
                else if (file.endsWith(".png")) mime = "image/png";
                else if (file.endsWith(".svg")) mime = "image/svg+xml";
                else if (file.endsWith(".woff2")) mime = "font/woff2";
                else if (file.endsWith(".webmanifest")) mime = "application/manifest+json";
                else return error();
                return new WebResourceResponse(mime, null, getAssets().open(file));
            } catch (IOException e) {
                return error();
            }
        }
    }

    // Only the four public read endpoints used by the dashboard are available.
    private WebResourceResponse data(String endpoint, String query) throws IOException {
        String base;
        switch (endpoint) {
            case "events":
            case "markets/keyset":
            case "markets":
            case "public-search":
                base = "https://gamma-api.polymarket.com/";
                break;
            case "prices-history":
                base = "https://clob.polymarket.com/";
                break;
            default: return error();
        }
        HttpURLConnection conn = (HttpURLConnection) new URL(base + endpoint + "?" + query).openConnection();
        conn.setConnectTimeout(6000);
        conn.setReadTimeout(10000);
        conn.setInstanceFollowRedirects(false);
        conn.setRequestProperty("Accept", "application/json");
        int status = conn.getResponseCode();
        if (status != 200) {
            conn.disconnect();
            if (status == 400 || status == 422)
                return new WebResourceResponse("text/plain", "UTF-8", status, "Invalid request",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            return error();
        }
        return new WebResourceResponse("application/json", "UTF-8", conn.getInputStream());
    }

    private static WebResourceResponse error() {
        return new WebResourceResponse("text/plain", "UTF-8", 502, "Unavailable",
            Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }
}
