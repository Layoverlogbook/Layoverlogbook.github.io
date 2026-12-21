package io.github.layoverlogbook;

import android.Manifest;
import android.annotation.SuppressLint;
import android.annotation.TargetApi;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.CancellationSignal;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.CalendarContract;
import android.provider.MediaStore;
import android.view.WindowInsets;
import android.webkit.GeolocationPermissions;
import android.widget.FrameLayout;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Layover Logbook for Android.
 * Shows the live app full screen, so crew always have the latest version.
 * The app caches itself and keeps working offline after the first visit.
 */
public class MainActivity extends Activity {

    private static final String[] SITES = {
            "https://layoverlogbook.com/app.html",
            "https://layoverlogbook.github.io/app.html"
    };
    private static final String[] OUR_HOSTS = {"layoverlogbook.com", "www.layoverlogbook.com", "layoverlogbook.github.io", "karawene112.github.io"};
    /* Payment and sign-in pages that must stay inside the app */
    private static final String[] INSIDE_HOSTS = {"paddle.com", "paddle.io", "supabase.co"};

    private static final int REQ_FILES = 1;
    private static final int REQ_LOCATION = 2;

    private WebView web;
    private int siteIndex = 0;
    private ValueCallback<Uri[]> fileCallback;
    private String geoOrigin;
    private GeolocationPermissions.Callback geoCallback;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new WebView(this);
        /* Android 15+ draws apps edge to edge: keep the app clear of the status bar,
           the gesture bar and the keyboard by padding a frame around the WebView. */
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(0xFF13233F);
        frame.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(frame);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            frame.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets b = insets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(b.left, b.top, b.right, b.bottom);
                return WindowInsets.CONSUMED;
            });
        }

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setGeolocationEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " LayoverLogbookAndroid/2.2");
        /* Native share sheet, calendar and file saving for the web app (see the bridge in app.html) */
        web.addJavascriptInterface(new Bridge(), "LayoverAndroid");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                String scheme = u.getScheme() == null ? "" : u.getScheme();
                /* Google and Apple don't allow sign-in inside an app's WebView: use the phone's browser,
                   which comes back to layoverlogbook://auth (see onNewIntent) */
                if (isSignIn(u)) { openOutside(u); return true; }
                if (scheme.equals("file") || isInside(u.getHost())) return false;
                openOutside(u);
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (!req.isForMainFrame()) return;
                siteIndex++;
                if (siteIndex < SITES.length) view.loadUrl(SITES[siteIndex]);
                else view.loadUrl("file:///android_asset/offline.html");
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), REQ_FILES);
                } catch (ActivityNotFoundException e) {
                    fileCallback = null;
                    Toast.makeText(MainActivity.this, "No app found to pick files", Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (hasLocation()) {
                    callback.invoke(origin, true, false);
                } else {
                    geoOrigin = origin;
                    geoCallback = callback;
                    requestPermissions(new String[]{
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOCATION);
                }
            }
        });

        web.setDownloadListener((url, ua, disposition, mime, length) -> {
            if (url.startsWith("http")) openOutside(Uri.parse(url));
            else if (!url.startsWith("blob:")) Toast.makeText(this, "Downloads work from the website in your browser", Toast.LENGTH_LONG).show();
        });

        if (saved != null) {
            web.restoreState(saved);
        } else {
            Uri link = getIntent() != null ? getIntent().getData() : null;
            String back = signInReturn(link);
            web.loadUrl(back != null ? back : link != null && isInside(link.getHost()) ? link.toString() : SITES[0]);
        }
    }

    /**
     * Small bridge for things a WebView can't do by itself: the Android share sheet,
     * adding an event to the phone's calendar, and saving a file (calendar, CSV, backup) to Downloads.
     * Each call only acts while one of our own pages is on screen.
     */
    private void answerBio(String id, String answer) {
        runOnUiThread(() -> web.evaluateJavascript("window.layoverBio && window.layoverBio('" + id + "','" + answer + "')", null));
    }

    private class Bridge {
        private void onOurPage(Runnable r) {
            runOnUiThread(() -> {
                String url = web.getUrl();
                Uri u = url == null ? null : Uri.parse(url);
                if (u == null || u.getHost() == null) return;
                for (String h : OUR_HOSTS) if (u.getHost().equals(h)) { r.run(); return; }
            });
        }

        /** "yes" when the phone has a fingerprint or face unlock set up (Android 10 and newer) */
        @JavascriptInterface
        public String bioAvailable() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return "";
            BiometricManager bm = getSystemService(BiometricManager.class);
            if (bm == null) return "";
            int r = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                    ? bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK)
                    : bm.canAuthenticate();
            return r == BiometricManager.BIOMETRIC_SUCCESS ? "yes" : "";
        }

        /** Fingerprint or face unlock, with the screen lock PIN as a fallback. Answers window.layoverBio(id, "ok" or "") */
        @JavascriptInterface
        public void bioCheck(String id, String reason) {
            if (id == null || !id.matches("[A-Za-z0-9]+")) return;
            onOurPage(() -> {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) { answerBio(id, ""); return; }
                BiometricPrompt.Builder b = new BiometricPrompt.Builder(MainActivity.this)
                        .setTitle(reason == null || reason.isEmpty() ? "Unlock Layover Logbook" : reason);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK
                            | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
                } else {
                    b.setDeviceCredentialAllowed(true);
                }
                b.build().authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) { answerBio(id, "ok"); }
                    @Override public void onAuthenticationError(int code, CharSequence msg) { answerBio(id, ""); }
                });
            });
        }

        @JavascriptInterface
        public void share(String title, String text) {
            onOurPage(() -> {
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_TEXT, text == null ? "" : text);
                if (title != null && !title.isEmpty()) send.putExtra(Intent.EXTRA_SUBJECT, title);
                try {
                    startActivity(Intent.createChooser(send, title == null || title.isEmpty() ? "Share" : title));
                } catch (ActivityNotFoundException ignored) {
                }
            });
        }

        @JavascriptInterface
        public void addEvent(String title, double beginMs, double endMs, boolean allDay) {
            onOurPage(() -> {
                Intent i = new Intent(Intent.ACTION_INSERT)
                        .setData(CalendarContract.Events.CONTENT_URI)
                        .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, (long) beginMs)
                        .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, (long) endMs)
                        .putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, allDay)
                        .putExtra(CalendarContract.Events.TITLE, title == null ? "" : title);
                try {
                    startActivity(i);
                } catch (ActivityNotFoundException e) {
                    Toast.makeText(MainActivity.this, "No calendar app found", Toast.LENGTH_SHORT).show();
                }
            });
        }

        /** Roster picture: straight into the phone's Photos (Pictures/Layover Logbook) */
        @JavascriptInterface
        public void savePhoto(String name, String base64) {
            onOurPage(() -> {
                Uri out = savePicture(name, base64);
                Toast.makeText(MainActivity.this, out != null ? "Saved to Photos" : "Couldn't save the picture", Toast.LENGTH_SHORT).show();
            });
        }

        /** Roster picture: the phone's share menu (WhatsApp, Messages, Gmail…) */
        @JavascriptInterface
        public void sharePhoto(String name, String base64) {
            onOurPage(() -> {
                Uri out = savePicture(name, base64);
                if (out == null) { Toast.makeText(MainActivity.this, "Couldn't share the picture", Toast.LENGTH_SHORT).show(); return; }
                Intent send = new Intent(Intent.ACTION_SEND).setType("image/jpeg")
                        .putExtra(Intent.EXTRA_STREAM, out).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { startActivity(Intent.createChooser(send, "Send your roster")); } catch (ActivityNotFoundException ignored) { }
            });
        }

        @JavascriptInterface
        public void saveFile(String name, String mime, String text) {
            onOurPage(() -> {
                String safe = (name == null ? "layover.txt" : name).replaceAll("[^A-Za-z0-9._-]", "_");
                String type = mime == null || mime.isEmpty() ? "application/octet-stream" : mime.split(";")[0].trim();
                byte[] data = (text == null ? "" : text).getBytes(StandardCharsets.UTF_8);
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                    /* older Android: hand the contents to another app instead */
                    share(safe, text);
                    return;
                }
                saveToDownloads(safe, type, data);
            });
        }
    }

    /** Writes a JPEG picture to Pictures/Layover Logbook (Android 10+, no storage permission needed). null if it fails. */
    private Uri savePicture(String name, String base64) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || base64 == null) return null;
        try {
            byte[] data = android.util.Base64.decode(base64, android.util.Base64.DEFAULT);
            String safe = (name == null ? "roster.jpg" : name).replaceAll("[^A-Za-z0-9._-]", "_");
            ContentValues v = new ContentValues();
            v.put(MediaStore.Images.Media.DISPLAY_NAME, safe);
            v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
            v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Layover Logbook");
            Uri out = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
            if (out == null) return null;
            try (OutputStream os = getContentResolver().openOutputStream(out)) {
                if (os == null) return null;
                os.write(data);
            }
            return out;
        } catch (Exception e) {
            return null;
        }
    }

    /** Android 10+: write the file to Downloads and offer to open it (a calendar file opens in the calendar). */
    @TargetApi(Build.VERSION_CODES.Q)
    private void saveToDownloads(String safe, String type, byte[] data) {
        try {
            ContentValues v = new ContentValues();
            v.put(MediaStore.Downloads.DISPLAY_NAME, safe);
            v.put(MediaStore.Downloads.MIME_TYPE, type);
            v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            Uri out = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (out == null) throw new Exception("no file");
            try (OutputStream os = getContentResolver().openOutputStream(out)) {
                if (os == null) throw new Exception("no stream");
                os.write(data);
            }
            Intent view = new Intent(Intent.ACTION_VIEW).setDataAndType(out, type)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try {
                startActivity(view);
            } catch (ActivityNotFoundException e) {
                Toast.makeText(MainActivity.this, "Saved " + safe + " to Downloads", Toast.LENGTH_LONG).show();
            }
        } catch (Exception e) {
            Toast.makeText(MainActivity.this, "Couldn't save " + safe, Toast.LENGTH_SHORT).show();
        }
    }

    /** Supabase's Google / Apple sign-in start page */
    private boolean isSignIn(Uri u) {
        String host = u.getHost(), path = u.getPath();
        return host != null && path != null && host.endsWith(".supabase.co") && path.startsWith("/auth/v1/authorize");
    }

    /** layoverlogbook://auth#access_token=... from the browser: hand the tokens to the app page */
    private String signInReturn(Uri link) {
        if (link == null || !"layoverlogbook".equals(link.getScheme()) || !"auth".equals(link.getHost())) return null;
        String frag = link.getEncodedFragment();
        if (frag == null || frag.isEmpty()) {
            String q = link.getEncodedQuery();   // errors can arrive as ?error=...
            frag = q == null ? "" : q;
        }
        /* a new address so the page reloads and reads the tokens, even if it is already open */
        return SITES[0] + "?signin=" + System.currentTimeMillis() + (frag.isEmpty() ? "" : "#" + frag);
    }

    private boolean isInside(String host) {
        if (host == null) return false;
        for (String h : OUR_HOSTS) if (host.equals(h)) return true;
        for (String h : INSIDE_HOSTS) if (host.equals(h) || host.endsWith("." + h)) return true;
        return false;
    }

    private void openOutside(Uri u) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (ActivityNotFoundException ignored) {
        }
    }

    private boolean hasLocation() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code == REQ_LOCATION && geoCallback != null) {
            geoCallback.invoke(geoOrigin, hasLocation(), false);
            geoCallback = null;
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == REQ_FILES && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCallback = null;
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        Uri link = intent.getData();
        String back = signInReturn(link);
        if (back != null) web.loadUrl(back);
        else if (link != null && isInside(link.getHost())) web.loadUrl(link.toString());
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }
}
