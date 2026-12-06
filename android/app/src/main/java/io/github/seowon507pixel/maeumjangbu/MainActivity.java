package io.github.seowon507pixel.maeumjangbu;

import android.Manifest;
import android.annotation.SuppressLint;
import android.annotation.TargetApi;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.webkit.ConsoleMessage;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** 마음장부 웹 화면(앱 안의 assets/www)을 띄우고, 웹 화면과 휴대폰 기능을 이어 줍니다. */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String HOME = "https://" + HOST + "/www/index.html";
    /** 알림을 눌러 열었을 때: 찾은 내역 확인 화면을 엽니다. */
    static final String EXTRA_OPEN_INBOX = "mj_open_inbox";
    /** 디버그 빌드에서만(에뮬레이터 시험용): 동의 화면 없이 알림 확인을 켭니다. */
    static final String EXTRA_TEST_CONSENT = "mj_test_consent";

    private static final String TAG = "MJWeb";
    private static final int REQ_OPEN = 1;
    private static final int REQ_SAVE = 2;
    private static final int REQ_NOTIFY = 3;

    private static WeakReference<MainActivity> current = new WeakReference<>(null);

    private WebView web;
    private boolean debuggable;
    private boolean pageReady;
    private final List<String> queue = new ArrayList<>();
    private ValueCallback<Uri[]> fileCallback;
    private byte[] pendingSave;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        current = new WeakReference<>(this);
        debuggable = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        WebView.setWebContentsDebuggingEnabled(debuggable);

        layoutEdgeToEdge();
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.bg));
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.setOnApplyWindowInsetsListener(this::applyInsets);
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setSupportZoom(false);
        s.setSupportMultipleWindows(false);
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.addJavascriptInterface(new Bridge(this), "MJNative");

        if (Build.VERSION.SDK_INT >= 33) Api33.registerBack(this);

        Intent intent = getIntent();
        allowTestConsent(intent);
        if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
        if (state == null) handleIntent(intent);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        allowTestConsent(intent);
        handleIntent(intent);
    }

    @Override
    protected void onResume() {
        super.onResume();
        current = new WeakReference<>(this);
        if (web != null) web.onResume();
        // 설정 화면에서 돌아왔을 때 알림 접근 허용 여부 등을 다시 확인하게 합니다.
        if (pageReady) send("resume", null);
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        if (current.get() == this) current.clear();
        if (fileCallback != null) {
            fileCallback.onReceiveValue(null);
            fileCallback = null;
        }
        destroyWebView();
        super.onDestroy();
    }

    private void destroyWebView() {
        if (web == null) return;
        ViewGroup parent = (ViewGroup) web.getParent();
        if (parent != null) parent.removeView(web);
        web.destroy();
        web = null;
        pageReady = false;
    }

    // ---------- 화면 배치: 상태 표시줄·내비게이션 바·키보드만큼 여백을 둡니다 ----------

    @SuppressWarnings("deprecation")
    private void layoutEdgeToEdge() {
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
            return;
        }
        int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
        if (!night) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        w.getDecorView().setSystemUiVisibility(flags);
    }

    @SuppressWarnings("deprecation")
    private WindowInsets applyInsets(View v, WindowInsets insets) {
        if (Build.VERSION.SDK_INT >= 30) {
            Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsets.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
            return WindowInsets.CONSUMED;
        }
        v.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
        return insets.consumeSystemWindowInsets();
    }

    // ---------- 뒤로 가기: 열린 창을 닫거나 홈으로, 홈이면 앱을 뒤로 보냅니다 ----------

    /** 안드로이드 12 이하용. 13 이상은 Api33.registerBack 의 OnBackInvokedCallback 이 처리합니다. */
    @Override
    @SuppressWarnings("deprecation")
    @SuppressLint("GestureBackNavigation")
    public void onBackPressed() {
        handleBack();
    }

    void handleBack() {
        if (web == null || !pageReady) {
            moveTaskToBack(true);
            return;
        }
        web.evaluateJavascript(
                "(function(){try{return !!(window.MJ&&MJ.handleBack&&MJ.handleBack());}catch(e){return false;}})()",
                result -> {
                    if (!"true".equals(result)) moveTaskToBack(true);
                });
    }

    @TargetApi(33)
    private static final class Api33 {
        static void registerBack(MainActivity a) {
            a.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, a::handleBack);
        }
    }

    // ---------- 다른 앱에서 들어온 요청 ----------

    private void allowTestConsent(Intent intent) {
        if (debuggable && intent != null && intent.getBooleanExtra(EXTRA_TEST_CONSENT, false)) {
            Options.setConsent(this, true);
        }
    }

    private void handleIntent(Intent intent) {
        if (intent == null || (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        if (intent.getBooleanExtra(EXTRA_OPEN_INBOX, false)) {
            send("open-inbox", null);
        } else if (Intent.ACTION_SEND.equals(intent.getAction())) {
            String text = sharedText(intent);
            if (!text.isEmpty()) send("shared", text);
        }
    }

    private static String sharedText(Intent intent) {
        CharSequence subject = intent.getCharSequenceExtra(Intent.EXTRA_SUBJECT);
        CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        StringBuilder sb = new StringBuilder();
        if (subject != null && subject.length() > 0 && (text == null || !text.toString().contains(subject))) {
            sb.append(subject).append('\n');
        }
        if (text != null) sb.append(text);
        String s = sb.toString().trim();
        return s.length() > 20000 ? s.substring(0, 20000) : s;
    }

    // ---------- 웹 화면에 신호 보내기 (UI 스레드) ----------

    /** 화면이 준비되기 전이면 모아 두었다가 준비되면 보냅니다. */
    void send(String type, String data) {
        String js = "window.MJ&&MJ.native&&MJ.native.emit(" + JSONObject.quote(type) + ","
                + (data == null ? "null" : JSONObject.quote(data)) + ")";
        if (pageReady && web != null) web.evaluateJavascript(js, null);
        else queue.add(js);
    }

    void onPageReady() {
        if (web == null) return;
        pageReady = true;
        for (String js : queue) web.evaluateJavascript(js, null);
        queue.clear();
    }

    /** 알림에서 새 내역을 찾았을 때 (MoneyListener 가 부릅니다) */
    static void notifyPendingChanged() {
        MainActivity a = current.get();
        if (a != null) a.runOnUiThread(() -> {
            if (a.pageReady) a.send("pending", null);
        });
    }

    // ---------- 휴대폰 설정·권한 ----------

    void openAccessSettings() {
        if (Build.VERSION.SDK_INT >= 30) {
            Intent detail = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                    .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                            new ComponentName(this, MoneyListener.class).flattenToString());
            if (tryStart(detail)) return;
        }
        tryStart(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
    }

    void requestNotify() {
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            SharedPreferences p = Options.prefs(this);
            boolean asked = p.getBoolean("notifyAsked", false);
            if (!asked || shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) {
                p.edit().putBoolean("notifyAsked", true).apply();
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFY);
                return;
            }
        }
        // 이미 거절했거나 알림을 꺼 둔 경우: 앱 알림 설정 화면을 엽니다.
        tryStart(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == REQ_NOTIFY) Notifier.update(this, true);
    }

    void openExternal(String url) {
        if (url == null) return;
        Uri u = Uri.parse(url);
        String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
        if (!scheme.equals("https") && !scheme.equals("http") && !scheme.equals("mailto")) return;
        tryStart(new Intent(Intent.ACTION_VIEW, u));
    }

    private boolean tryStart(Intent intent) {
        try {
            startActivity(intent);
            return true;
        } catch (ActivityNotFoundException | SecurityException e) {
            return false;
        }
    }

    // ---------- 파일 열기·저장 ----------

    void saveFile(String name, String content, String mime) {
        pendingSave = (content == null ? "" : content).getBytes(StandardCharsets.UTF_8);
        String type = mime == null || mime.isEmpty() ? "application/octet-stream" : mime.split(";")[0].trim();
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType(type)
                .putExtra(Intent.EXTRA_TITLE, name == null ? "마음장부" : name);
        try {
            startActivityForResult(intent, REQ_SAVE);
        } catch (ActivityNotFoundException e) {
            pendingSave = null;
            send("file-failed", null);
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == REQ_OPEN) {
            if (fileCallback != null) {
                fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
                fileCallback = null;
            }
        } else if (code == REQ_SAVE) {
            byte[] bytes = pendingSave;
            pendingSave = null;
            if (result != RESULT_OK || data == null || data.getData() == null) return; // 사용자가 취소
            send(bytes != null && write(data.getData(), bytes) ? "file-saved" : "file-failed", null);
        }
    }

    private boolean write(Uri uri, byte[] bytes) {
        try (OutputStream out = getContentResolver().openOutputStream(uri, "w")) {
            if (out == null) return false;
            out.write(bytes);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    // ---------- WebView ----------

    private final class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            return LocalAssets.serve(MainActivity.this, request.getUrl());
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if ("https".equals(u.getScheme()) && HOST.equals(u.getHost())) return false;
            // 앱 밖 주소는 휴대폰 브라우저로 엽니다.
            if (request.isForMainFrame()) openExternal(u.toString());
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap favicon) {
            pageReady = false;
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // 화면을 그리는 프로세스가 멈추면 앱이 꺼지지 않게 화면을 새로 만듭니다.
            if (view == web) {
                destroyWebView();
                recreate();
            }
            return true;
        }
    }

    private final class Chrome extends WebChromeClient {
        @Override
        public boolean onConsoleMessage(ConsoleMessage m) {
            if (debuggable) {
                int level = m.messageLevel() == ConsoleMessage.MessageLevel.ERROR ? Log.ERROR : Log.INFO;
                Log.println(level, TAG, m.message() + " @" + m.sourceId() + ":" + m.lineNumber());
            }
            return true;
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            // 은행 앱이 내려받은 엑셀은 형식 정보가 제각각이라 모든 파일을 보여 줍니다.
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*");
            try {
                startActivityForResult(intent, REQ_OPEN);
                return true;
            } catch (ActivityNotFoundException e) {
                fileCallback = null;
                return false;
            }
        }
    }
}
