package com.tts.chessengine;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Wrapper WebView untuk chess.com + inject engine userscript otomatis.
 * Nggak butuh Tampermonkey: semua fitur (panel, panah, auto-play) jalan dari asset JS.
 *
 * Ada juga auto-update: cek rilis terbaru di GitHub, download APK, lalu buka installer.
 */
public class MainActivity extends Activity {
    private static final String START_URL = "https://www.chess.com/play/online";
    private static final String API_LATEST = "https://api.github.com/repos/aldsoffc/alds-chess-engine/releases/latest";
    private static final String ACTION_INSTALL_RESULT = "com.tts.chessengine.INSTALL_RESULT";

    private WebView webView;
    private String userscript = "";
    private File pendingApk = null;

    private final BroadcastReceiver installReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null) return;
            int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirm != null) {
                    confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    try {
                        startActivity(confirm);
                    } catch (Exception ignored) {
                    }
                }
            } else if (status == PackageInstaller.STATUS_SUCCESS) {
                Toast.makeText(MainActivity.this, "Update terpasang", Toast.LENGTH_SHORT).show();
            } else {
                String msg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
                Toast.makeText(MainActivity.this,
                        "Update gagal: " + (msg == null ? ("kode " + status) : msg),
                        Toast.LENGTH_LONG).show();
            }
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            Window w = getWindow();
            w.setStatusBarColor(Color.parseColor("#0a0908"));
            w.setNavigationBarColor(Color.parseColor("#0a0908"));
        }
        userscript = readAsset("chesscom-engine.user.js");

        try {
            IntentFilter ifl = new IntentFilter(ACTION_INSTALL_RESULT);
            if (Build.VERSION.SDK_INT >= 33) {
                registerReceiver(installReceiver, ifl, Context.RECEIVER_NOT_EXPORTED);
            } else {
                registerReceiver(installReceiver, ifl);
            }
        } catch (Exception ignored) {
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0a0908"));
        setContentView(webView);
        configureWebView();
        webView.loadUrl(START_URL);
        checkForUpdate();
    }

    private void configureWebView() {
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setSupportMultipleWindows(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        // Buang penanda "wv"/"Version/4.0" biar chess.com nggak nge-block sebagai WebView.
        String ua = s.getUserAgentString();
        if (ua != null) {
            ua = ua.replace("; wv", "").replace(" Version/4.0", "");
            s.setUserAgentString(ua);
        }

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            cookies.setAcceptThirdPartyCookies(webView, true);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                injectUserscript();
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleUrl(request.getUrl() == null ? null : request.getUrl().toString());
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleUrl(url);
            }
        });
    }

    private boolean handleUrl(String url) {
        if (url == null) return false;
        if (url.startsWith("http://") || url.startsWith("https://")
                || url.startsWith("about:") || url.startsWith("javascript:")) {
            return false;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception ignored) {
        }
        return true;
    }

    // -------------------------------------------------------------------------
    // Auto-update dari GitHub Releases
    // -------------------------------------------------------------------------
    private String getVersionName() {
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            return pi.versionName == null ? "0" : pi.versionName;
        } catch (Exception e) {
            return "0";
        }
    }

    private void checkForUpdate() {
        final String current = getVersionName();
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    URL url = new URL(API_LATEST);
                    HttpURLConnection c = (HttpURLConnection) url.openConnection();
                    c.setConnectTimeout(10000);
                    c.setReadTimeout(10000);
                    c.setRequestProperty("User-Agent", "AldsChessEngine/" + current);
                    c.setRequestProperty("Accept", "application/vnd.github+json");
                    if (c.getResponseCode() != 200) {
                        c.disconnect();
                        return;
                    }
                    String body = readAll(c.getInputStream());
                    c.disconnect();
                    JSONObject root = new JSONObject(body);
                    String tag = root.optString("tag_name", "");
                    final String latest = (tag.startsWith("v") || tag.startsWith("V")) ? tag.substring(1) : tag;
                    if (latest.isEmpty() || !isNewer(latest, current)) return;
                    String apkUrl = null;
                    JSONArray assets = root.optJSONArray("assets");
                    if (assets != null) {
                        for (int i = 0; i < assets.length(); i++) {
                            JSONObject a = assets.getJSONObject(i);
                            if ("chesscom-engine.apk".equals(a.optString("name"))) {
                                apkUrl = a.optString("browser_download_url", null);
                                break;
                            }
                        }
                    }
                    if (apkUrl == null || apkUrl.isEmpty()) return;
                    final String fUrl = apkUrl;
                    final String notes = root.optString("body", "");
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            showUpdateDialog(current, latest, notes, fUrl);
                        }
                    });
                } catch (Exception ignored) {
                }
            }
        }, "tts-update-check");
        t.setDaemon(true);
        t.start();
    }

    private static boolean isNewer(String latest, String current) {
        String[] a = latest.split("\\.");
        String[] b = current.split("\\.");
        int n = Math.max(a.length, b.length);
        for (int i = 0; i < n; i++) {
            int x = i < a.length ? parseNum(a[i]) : 0;
            int y = i < b.length ? parseNum(b[i]) : 0;
            if (x != y) return x > y;
        }
        return false;
    }

    private static int parseNum(String s) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch < '0' || ch > '9') break;
            sb.append(ch);
        }
        if (sb.length() == 0) return 0;
        try {
            return Integer.parseInt(sb.toString());
        } catch (Exception e) {
            return 0;
        }
    }

    private static String readAll(InputStream in) throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
        in.close();
        return new String(bos.toByteArray(), StandardCharsets.UTF_8);
    }

    private void showUpdateDialog(final String current, final String latest, String notes, final String apkUrl) {
        if (isFinishing()) return;
        String msg = "Versi terpasang: v" + current + "\nVersi terbaru: v" + latest
                + "\n\nDownload & install update sekarang?";
        if (notes != null) {
            String clean = notes.trim();
            int cut = clean.indexOf("### Isi rilis");
            if (cut > 0) clean = clean.substring(0, cut).trim();
            if (clean.length() > 400) clean = clean.substring(0, 400) + "…";
            if (!clean.isEmpty()) msg += "\n\n" + clean;
        }
        new AlertDialog.Builder(this)
                .setTitle("Update tersedia: v" + latest)
                .setMessage(msg)
                .setPositiveButton("Update sekarang", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        downloadAndInstall(apkUrl);
                    }
                })
                .setNegativeButton("Nanti", null)
                .show();
    }

    private void downloadAndInstall(final String apkUrl) {
        Toast.makeText(this, "Mengunduh update…", Toast.LENGTH_SHORT).show();
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                final File tmp = new File(getCacheDir(), "update.apk");
                final File part = new File(getCacheDir(), "update.apk.part");
                try {
                    URL url = new URL(apkUrl);
                    HttpURLConnection c = (HttpURLConnection) url.openConnection();
                    c.setConnectTimeout(15000);
                    c.setReadTimeout(30000);
                    c.setInstanceFollowRedirects(true);
                    c.setRequestProperty("User-Agent", "AldsChessEngine");
                    int code = c.getResponseCode();
                    if (code != 200) throw new IOException("HTTP " + code);
                    long total = c.getContentLength();
                    InputStream in = c.getInputStream();
                    FileOutputStream out = new FileOutputStream(part);
                    byte[] buf = new byte[16384];
                    int n;
                    long done = 0;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        done += n;
                    }
                    out.flush();
                    out.close();
                    in.close();
                    c.disconnect();
                    if (total > 0 && done != total) throw new IOException("Download tidak lengkap");
                    if (part.length() < 100000) throw new IOException("File APK tidak valid");
                    if (tmp.exists()) tmp.delete();
                    if (!part.renameTo(tmp)) throw new IOException("Gagal menyimpan APK");
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            installApk(tmp);
                        }
                    });
                } catch (Exception e) {
                    final String err = e.getMessage() == null ? e.toString() : e.getMessage();
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            Toast.makeText(MainActivity.this,
                                    "Gagal mengunduh update: " + err, Toast.LENGTH_LONG).show();
                        }
                    });
                }
            }
        }, "tts-update-download");
        t.setDaemon(true);
        t.start();
    }

    private void installApk(File apk) {
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            pendingApk = apk;
            Toast.makeText(this,
                    "Izinkan install dari Alds Chess Engine dulu, lalu kembali ke aplikasi",
                    Toast.LENGTH_LONG).show();
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())));
            } catch (Exception e) {
                try {
                    startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES));
                } catch (Exception ignored) {
                }
            }
            return;
        }
        pendingApk = null;
        try {
            PackageInstaller installer = getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams params =
                    new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            params.setAppPackageName(getPackageName());
            int sessionId = installer.createSession(params);
            PackageInstaller.Session session = installer.openSession(sessionId);
            try {
                InputStream in = new FileInputStream(apk);
                OutputStream out = session.openWrite("base.apk", 0, -1);
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                out.flush();
                session.fsync(out);
                out.close();
                in.close();
            } finally {
                session.close();
            }
            Intent statusIntent = new Intent(ACTION_INSTALL_RESULT).setPackage(getPackageName());
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
            PendingIntent pi = PendingIntent.getBroadcast(this, 0, statusIntent, flags);
            session.commit(pi.getIntentSender());
        } catch (Exception e) {
            String err = e.getMessage() == null ? e.toString() : e.getMessage();
            Toast.makeText(this, "Gagal memasang update: " + err, Toast.LENGTH_LONG).show();
        }
    }

    // -------------------------------------------------------------------------
    // Userscript injection
    // -------------------------------------------------------------------------
    private void injectUserscript() {
        if (userscript == null || userscript.isEmpty()) return;
        // Bungkus di IIFE + guard: aman kalau onPageFinished kepanggil lebih dari sekali.
        String js = "(function(){ if (window.__ttsChessEngineBooted) return;\n"
                + userscript
                + "\n})();\n//# sourceURL=tts-chesscom-engine.user.js";
        webView.evaluateJavascript(js, null);
    }

    private String readAsset(String name) {
        try (InputStream in = getAssets().open(name)) {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            return new String(bos.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            return "";
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
        final File apk = pendingApk;
        if (apk != null && apk.exists()
                && (Build.VERSION.SDK_INT < 26 || getPackageManager().canRequestPackageInstalls())) {
            pendingApk = null;
            installApk(apk);
        }
    }

    @Override
    protected void onDestroy() {
        try {
            unregisterReceiver(installReceiver);
        } catch (Exception ignored) {
        }
        if (webView != null) {
            webView.loadUrl("about:blank");
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
