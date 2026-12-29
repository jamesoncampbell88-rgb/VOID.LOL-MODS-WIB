package com.voidlol.mods;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class MainActivity extends Activity {
    private WebView webView;
    private static final String SITE_URL = "https://void-lol-mods-production.up.railway.app/";
    private static final int CREATE_FILE_REQUEST = 43;
    private String pendingUrl;
    private String pendingUserAgent;
    private String pendingMimeType;
    private String pendingCookies;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        setContentView(webView);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setLoadsImagesAutomatically(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return false;
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition,
                                        String mimeType, long contentLength) {
                askHeadsetWhereToSave(url, userAgent, contentDisposition, mimeType);
            }
        });
        if (savedInstanceState == null) webView.loadUrl(SITE_URL);
        else webView.restoreState(savedInstanceState);
    }

    private void askHeadsetWhereToSave(String url, String userAgent, String contentDisposition, String mimeType) {
        pendingUrl = url;
        pendingUserAgent = userAgent;
        pendingMimeType = (mimeType == null || mimeType.isEmpty())
                ? "application/octet-stream" : mimeType;
        pendingCookies = CookieManager.getInstance().getCookie(url);

        String filename = URLUtil.guessFileName(url, contentDisposition, mimeType);
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(pendingMimeType);
        intent.putExtra(Intent.EXTRA_TITLE, filename);
        intent.putExtra("android.content.extra.SHOW_ADVANCED", true);
        startActivityForResult(intent, CREATE_FILE_REQUEST);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != CREATE_FILE_REQUEST) return;
        if (resultCode != RESULT_OK || data == null || data.getData() == null) {
            clearPendingDownload();
            Toast.makeText(this, "Download cancelled.", Toast.LENGTH_SHORT).show();
            return;
        }

        final Uri destination = data.getData();
        final String url = pendingUrl;
        final String userAgent = pendingUserAgent;
        final String cookies = pendingCookies;
        clearPendingDownload();

        Toast.makeText(this, "Downloading to the selected location…", Toast.LENGTH_LONG).show();
        new Thread(() -> {
            HttpURLConnection connection = null;
            try {
                connection = (HttpURLConnection) new URL(url).openConnection();
                connection.setConnectTimeout(20000);
                connection.setReadTimeout(30000);
                connection.setInstanceFollowRedirects(true);
                if (userAgent != null) connection.setRequestProperty("User-Agent", userAgent);
                if (cookies != null && !cookies.isEmpty()) connection.setRequestProperty("Cookie", cookies);
                connection.setRequestProperty("Referer", SITE_URL);
                connection.connect();

                if (connection.getResponseCode() < 200 || connection.getResponseCode() >= 300) {
                    throw new Exception("Server returned HTTP " + connection.getResponseCode());
                }

                try (InputStream input = connection.getInputStream();
                     OutputStream output = getContentResolver().openOutputStream(destination, "w")) {
                    if (output == null) throw new Exception("Could not open the selected file.");
                    byte[] buffer = new byte[16384];
                    int count;
                    while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                    output.flush();
                }
                runOnUiThread(() -> Toast.makeText(this, "Download saved to your headset!", Toast.LENGTH_LONG).show());
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(this, "Download failed: " + e.getMessage(), Toast.LENGTH_LONG).show());
            } finally {
                if (connection != null) connection.disconnect();
            }
        }).start();
    }

    private void clearPendingDownload() {
        pendingUrl = null;
        pendingUserAgent = null;
        pendingMimeType = null;
        pendingCookies = null;
    }

    @Override
    public void onSaveInstanceState(Bundle outState) {
        webView.saveState(outState);
        super.onSaveInstanceState(outState);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) webView.destroy();
        super.onDestroy();
    }
}