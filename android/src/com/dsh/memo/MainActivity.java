package com.dsh.memo;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends Activity {

    private static final String LOCAL_HOST = "appassets.androidplatform.net";
    private static final String START_URL = "https://" + LOCAL_HOST + "/index.html";
    private static final int REQUEST_FILE = 9001;
    private static final String PREFS = "memo_prefs";

    private WebView webView;
    private ValueCallback<Uri[]> pendingFileCallback;
    private boolean privacyActive = false;
    private boolean privacyAtPause = false;
    private boolean exitingForPrivacyLock = false;
    private final BroadcastReceiver screenOffReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (Intent.ACTION_SCREEN_OFF.equals(intent.getAction())) {
                maybeExitForPrivacyLock();
            }
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        boolean dark = initialDarkMode();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS
                | WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        applySystemBars(dark);

        webView = new WebView(this);
        webView.setBackgroundColor(dark ? 0xFF000000 : 0xFFFFFFFF);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        getWindow().getDecorView().setBackgroundColor(dark ? 0xFF000000 : 0xFFFFFFFF);
        setContentView(webView);
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(screenOffReceiver, new IntentFilter(Intent.ACTION_SCREEN_OFF), Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(screenOffReceiver, new IntentFilter(Intent.ACTION_SCREEN_OFF));
        }

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setTextZoom(100);
        settings.setDefaultTextEncodingName("utf-8");
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        if (Build.VERSION.SDK_INT >= 33) {
            try {
                settings.setAlgorithmicDarkeningAllowed(false);
            } catch (Throwable ignored) {
                // Older WebView implementations may not expose this API.
            }
        }

        webView.setWebViewClient(new LocalContentClient());
        webView.setWebChromeClient(new FileChooserClient());
        webView.addJavascriptInterface(new NativeBridge(), "AndroidNotes");

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    private void evaluatePrintFinished(WebView view) {
        if (view != null) {
            view.evaluateJavascript(
                    "(function(){try{if(window.__onPrintFinished)window.__onPrintFinished();}catch(e){}})()",
                    null);
        }
    }

    private void maybeExitForPrivacyLock() {
        if (exitingForPrivacyLock) return;
        if (!privacyActive && !privacyAtPause) return;
        exitingForPrivacyLock = true;
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            if (webView != null) {
                webView.evaluateJavascript(
                        "(function(){try{if(window.__flushNotes)window.__flushNotes();}catch(e){}})()",
                        null);
            }
            finishAndRemoveTask();
        }, 450);
    }

    @Override
    protected void onPause() {
        privacyAtPause = privacyActive;
        if (webView != null) {
            webView.evaluateJavascript(
                    "(function(){try{if(window.__onAppPause)window.__onAppPause();else if(window.__flushNotes)window.__flushNotes();}catch(e){}})()",
                    null);
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        privacyAtPause = false;
        if (webView != null) {
            webView.evaluateJavascript(
                    "(function(){try{if(window.__onAppResume)window.__onAppResume();}catch(e){}})()",
                    null);
        }
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (!privacyActive && !privacyAtPause) return;
        KeyguardManager keyguard = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
        if (keyguard != null && keyguard.isKeyguardLocked()) {
            maybeExitForPrivacyLock();
        }
    }

    @Override
    protected void onDestroy() {
        try {
            unregisterReceiver(screenOffReceiver);
        } catch (IllegalArgumentException ignored) {
            // Already unregistered.
        }
        if (pendingFileCallback != null) {
            pendingFileCallback.onReceiveValue(null);
            pendingFileCallback = null;
        }
        if (webView != null) {
            webView.setWebChromeClient(null);
            webView.setWebViewClient(null);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        boolean night = (newConfig.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        if (webView != null) {
            webView.evaluateJavascript(
                    "(function(){try{if(window.__setSystemDark)window.__setSystemDark(" + night + ");}catch(e){}})()",
                    null);
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        webView.evaluateJavascript(
                "(function(){try{return !!(window.__androidBack && window.__androidBack());}catch(e){return false;}})()",
                value -> {
                    if ("true".equals(value)) return;
                    if (webView != null && webView.canGoBack()) {
                        webView.goBack();
                    } else {
                        finish();
                    }
                });
    }

    private boolean initialDarkMode() {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        if (prefs.contains("dark")) return prefs.getBoolean("dark", false);
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
    }

    @SuppressWarnings("deprecation")
    private void applySystemBars(boolean dark) {
        int background = dark ? 0xFF000000 : 0xFFFFFFFF;
        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS
                | WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
        window.setStatusBarColor(background);
        window.setNavigationBarColor(background);
        View decor = window.getDecorView();
        int flags = decor.getSystemUiVisibility();
        int lights = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        if (dark) {
            flags &= ~lights;
        } else {
            flags |= lights;
        }
        decor.setSystemUiVisibility(flags);
    }

    private class LocalContentClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (uri != null && LOCAL_HOST.equals(uri.getHost())) {
                return serveAsset(uri.getPath());
            }
            String scheme = uri == null ? null : uri.getScheme();
            if ("http".equals(scheme) || "https".equals(scheme)) {
                return blockedResponse();
            }
            return super.shouldInterceptRequest(view, request);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (uri == null) return false;
            String scheme = uri.getScheme();
            if ("https".equals(scheme) && LOCAL_HOST.equals(uri.getHost())) {
                return false;
            }
            if ("http".equals(scheme) || "https".equals(scheme)) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (ActivityNotFoundException ignored) {
                    // No browser installed.
                }
                return true;
            }
            return true;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            super.onPageFinished(view, url);
            boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                    == Configuration.UI_MODE_NIGHT_YES;
            view.evaluateJavascript(
                    "(function(){try{if(window.__setSystemDark)window.__setSystemDark(" + night + ");}catch(e){}})()",
                    null);
        }

        private WebResourceResponse serveAsset(String path) {
            if (path == null || path.isEmpty() || "/".equals(path)) {
                path = "/index.html";
            }
            while (path.startsWith("/")) path = path.substring(1);
            if (path.contains("..")) return notFoundResponse();
            try {
                InputStream input = getAssets().open(path);
                String mime = mimeType(path);
                String encoding = isTextMime(mime) ? "utf-8" : null;
                Map<String, String> headers = new HashMap<>();
                headers.put("Cache-Control", "no-cache, no-store, must-revalidate");
                headers.put("Pragma", "no-cache");
                return new WebResourceResponse(mime, encoding, 200, "OK", headers, input);
            } catch (IOException e) {
                return notFoundResponse();
            }
        }

        private WebResourceResponse blockedResponse() {
            return new WebResourceResponse("text/plain", "utf-8", 403, "Forbidden",
                    new HashMap<>(), new ByteArrayInputStream("Blocked".getBytes(StandardCharsets.UTF_8)));
        }

        private WebResourceResponse notFoundResponse() {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                    new HashMap<>(), new ByteArrayInputStream("Not found".getBytes(StandardCharsets.UTF_8)));
        }
    }

    private class FileChooserClient extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> filePathCallback,
                                         FileChooserParams fileChooserParams) {
            if (pendingFileCallback != null) {
                pendingFileCallback.onReceiveValue(null);
                pendingFileCallback = null;
            }
            pendingFileCallback = filePathCallback;

            Intent intent = null;
            try {
                intent = fileChooserParams.createIntent();
            } catch (Exception ignored) {
                // Fall through to the fallback picker.
            }
            if (intent == null) {
                intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
            }
            if (fileChooserParams.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            }
            try {
                startActivityForResult(Intent.createChooser(intent, "选择文件"), REQUEST_FILE);
                return true;
            } catch (ActivityNotFoundException e) {
                pendingFileCallback = null;
                filePathCallback.onReceiveValue(null);
                return false;
            }
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQUEST_FILE) {
            if (pendingFileCallback == null) {
                super.onActivityResult(requestCode, resultCode, data);
                return;
            }
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                ClipData clipData = data.getClipData();
                if (clipData != null && clipData.getItemCount() > 0) {
                    int count = clipData.getItemCount();
                    results = new Uri[count];
                    for (int i = 0; i < count; i++) {
                        results[i] = clipData.getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
            }
            ValueCallback<Uri[]> callback = pendingFileCallback;
            pendingFileCallback = null;
            callback.onReceiveValue(results);
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    public class NativeBridge {
        @JavascriptInterface
        public boolean printCurrentPage(final String jobName) {
            final WebView view = webView;
            if (view == null) return false;
            final String safeName = (jobName == null || jobName.trim().isEmpty())
                    ? "备忘录" : jobName.trim();
            runOnUiThread(() -> {
                try {
                    PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                    if (printManager == null) {
                        evaluatePrintFinished(view);
                        return;
                    }
                    PrintDocumentAdapter baseAdapter = view.createPrintDocumentAdapter(safeName);
                    PrintDocumentAdapter adapter = new PrintDocumentAdapter() {
                        @Override
                        public void onStart() {
                            baseAdapter.onStart();
                        }

                        @Override
                        public void onLayout(
                                PrintAttributes oldAttributes,
                                PrintAttributes newAttributes,
                                CancellationSignal cancellationSignal,
                                LayoutResultCallback callback,
                                Bundle extras) {
                            baseAdapter.onLayout(
                                    oldAttributes, newAttributes, cancellationSignal, callback, extras);
                        }

                        @Override
                        public void onWrite(
                                PageRange[] pages,
                                ParcelFileDescriptor destination,
                                CancellationSignal cancellationSignal,
                                WriteResultCallback callback) {
                            baseAdapter.onWrite(pages, destination, cancellationSignal, callback);
                        }

                        @Override
                        public void onFinish() {
                            baseAdapter.onFinish();
                            runOnUiThread(() -> evaluatePrintFinished(view));
                        }
                    };
                    printManager.print(safeName, adapter, new PrintAttributes.Builder().build());
                } catch (Throwable ignored) {
                    runOnUiThread(() -> evaluatePrintFinished(view));
                }
            });
            return true;
        }

        @JavascriptInterface
        public void setPrivacyActive(final boolean active) {
            runOnUiThread(() -> {
                privacyActive = active;
            });
        }

        @JavascriptInterface
        public void setSecureScreen(final boolean enabled) {
            runOnUiThread(() -> {
                if (enabled) {
                    getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                } else {
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                }
            });
        }

        @JavascriptInterface
        public void setTheme(final boolean dark) {
            runOnUiThread(() -> {
                SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
                prefs.edit().putBoolean("dark", dark).apply();
                applySystemBars(dark);
                if (webView != null) {
                    webView.setBackgroundColor(dark ? 0xFF000000 : 0xFFFFFFFF);
                    getWindow().getDecorView().setBackgroundColor(dark ? 0xFF000000 : 0xFFFFFFFF);
                }
            });
        }

        @JavascriptInterface
        public boolean copy(final String text) {
            if (text == null) return false;
            runOnUiThread(() -> {
                try {
                    ClipboardManager clipboard =
                            (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    if (clipboard != null) {
                        clipboard.setPrimaryClip(ClipData.newPlainText("备忘录", text));
                    }
                } catch (Throwable ignored) {
                    // Ignore clipboard failures; JS has a fallback.
                }
            });
            return true;
        }

        @JavascriptInterface
        public void pruneAutoBackups(final String prefix, final int keep) {
            if (keep < 0) return;
            final String safePrefix = (prefix == null || prefix.isEmpty()) ? "Memo自动备份-" : prefix;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                Cursor cursor = null;
                try {
                    Uri collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                    String selection = MediaStore.Downloads.DISPLAY_NAME + " LIKE ?";
                    String[] args = { safePrefix + "%" };
                    String[] projection = { MediaStore.Downloads._ID };
                    cursor = getContentResolver().query(
                            collection,
                            projection,
                            selection,
                            args,
                            MediaStore.Downloads.DATE_ADDED + " DESC");
                    if (cursor != null) {
                        int idColumn = cursor.getColumnIndexOrThrow(MediaStore.Downloads._ID);
                        int count = 0;
                        while (cursor.moveToNext()) {
                            count += 1;
                            if (count > keep) {
                                long id = cursor.getLong(idColumn);
                                try {
                                    getContentResolver().delete(
                                            ContentUris.withAppendedId(collection, id), null, null);
                                } catch (Throwable ignored) {
                                    // Leave an old backup if it cannot be removed.
                                }
                            }
                        }
                    }
                } catch (Throwable ignored) {
                    // Query or delete may be restricted on some devices.
                } finally {
                    if (cursor != null) {
                        try { cursor.close(); } catch (Throwable ignored) { /* noop */ }
                    }
                }
                return;
            }
            try {
                File dir = getApplicationContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (dir == null || !dir.isDirectory()) return;
                File[] files = dir.listFiles((file, name) -> file.isFile() && name.startsWith(safePrefix));
                if (files == null) return;
                java.util.Arrays.sort(files, (a, b) -> Long.compare(b.lastModified(), a.lastModified()));
                for (int i = keep; i < files.length; i += 1) {
                    //noinspection ResultOfMethodCallIgnored
                    files[i].delete();
                }
            } catch (Throwable ignored) {
                // Best effort.
            }
        }

        @JavascriptInterface
        public boolean share(final String text) {
            runOnUiThread(() -> {
                try {
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("text/plain");
                    send.putExtra(Intent.EXTRA_TEXT, text == null ? "" : text);
                    startActivity(Intent.createChooser(send, "分享备忘录"));
                } catch (Throwable ignored) {
                    // Fall back handled by JS copy.
                }
            });
            return true;
        }

        @JavascriptInterface
        public boolean saveFile(String filename, String mime, String base64) {
            if (base64 == null) return false;
            String safeName = filename == null ? "memo-backup.json" : new File(filename).getName();
            if (safeName.trim().isEmpty()) safeName = "memo-backup.json";
            String mimeType = (mime == null || mime.trim().isEmpty())
                    ? "application/octet-stream" : mime;

            byte[] bytes;
            try {
                bytes = Base64.decode(base64, Base64.DEFAULT);
            } catch (IllegalArgumentException e) {
                return false;
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                values.put(MediaStore.Downloads.IS_PENDING, 1);

                Uri uri = null;
                try {
                    uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) return false;
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                        if (out == null) throw new IOException("No output stream");
                        out.write(bytes);
                    }
                } catch (Exception e) {
                    if (uri != null) {
                        try { getContentResolver().delete(uri, null, null); } catch (Exception ignored) { }
                    }
                    return false;
                }

                try {
                    ContentValues done = new ContentValues();
                    done.put(MediaStore.Downloads.IS_PENDING, 0);
                    getContentResolver().update(uri, done, null, null);
                } catch (Exception ignored) { }
                return true;
            }

            try {
                File dir = getApplicationContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (dir == null) return false;
                if (!dir.exists() && !dir.mkdirs()) return false;
                File target = new File(dir, safeName);
                try (FileOutputStream out = new FileOutputStream(target)) {
                    out.write(bytes);
                }
                return true;
            } catch (Exception e) {
                return false;
            }
        }
    }

    private static boolean isTextMime(String mime) {
        if (mime == null) return false;
        return mime.startsWith("text/")
                || mime.equals("application/javascript")
                || mime.equals("application/json")
                || mime.equals("application/manifest+json")
                || mime.equals("image/svg+xml");
    }

    private static String mimeType(String path) {
        String lower = path.toLowerCase();
        if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".js")) return "application/javascript";
        if (lower.endsWith(".json")) return "application/json";
        if (lower.endsWith(".webmanifest")) return "application/manifest+json";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".woff")) return "font/woff";
        if (lower.endsWith(".ttf")) return "font/ttf";
        if (lower.endsWith(".txt")) return "text/plain";
        return "application/octet-stream";
    }
}
