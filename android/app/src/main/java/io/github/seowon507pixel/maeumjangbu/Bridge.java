package io.github.seowon507pixel.maeumjangbu;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.pm.PackageManager;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONException;

import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;

/**
 * 웹 화면(js/native.js)에서 window.MJNative 로 부르는 기능입니다.
 * 이 메서드들은 WebView 의 별도 스레드에서 불리므로, 화면을 바꾸는 일은 UI 스레드로 넘깁니다.
 */
final class Bridge {
    private final MainActivity activity;

    Bridge(MainActivity activity) {
        this.activity = activity;
    }

    /** 알림에서 모아 둔 내역: [{id, pkg, app, title, text, time}] */
    @JavascriptInterface
    public String getPending() {
        return PendingStore.json(activity);
    }

    @JavascriptInterface
    public void removePending(String idsJson) {
        Set<String> ids = new HashSet<>();
        try {
            JSONArray list = new JSONArray(idsJson);
            for (int i = 0; i < list.length(); i++) ids.add(list.optString(i));
        } catch (JSONException e) {
            return;
        }
        PendingStore.remove(activity, ids);
        Notifier.update(activity, false);
    }

    @JavascriptInterface
    public boolean hasAccess() {
        return Options.hasAccess(activity);
    }

    @JavascriptInterface
    public void openAccessSettings() {
        activity.runOnUiThread(activity::openAccessSettings);
    }

    @JavascriptInterface
    public boolean canNotify() {
        return Notifier.canNotify(activity);
    }

    @JavascriptInterface
    public void requestNotify() {
        activity.runOnUiThread(activity::requestNotify);
    }

    /** {consent, cards} */
    @JavascriptInterface
    public String getOptions() {
        return Options.toJson(activity);
    }

    @JavascriptInterface
    public void setOptions(String json) {
        Options.fromJson(activity, json);
    }

    @JavascriptInterface
    public void saveFile(String name, String content, String mime) {
        activity.runOnUiThread(() -> activity.saveFile(name, content, mime));
    }

    @JavascriptInterface
    public String readClipboard() {
        FutureTask<String> task = new FutureTask<>(() -> {
            ClipboardManager cm = activity.getSystemService(ClipboardManager.class);
            if (cm == null || !cm.hasPrimaryClip()) return "";
            ClipData clip = cm.getPrimaryClip();
            if (clip == null || clip.getItemCount() == 0) return "";
            CharSequence text = clip.getItemAt(0).coerceToText(activity);
            return text == null ? "" : text.toString();
        });
        activity.runOnUiThread(task);
        try {
            return task.get(3, TimeUnit.SECONDS);
        } catch (Exception e) {
            return "";
        }
    }

    @JavascriptInterface
    @SuppressWarnings("deprecation")
    public String appVersion() {
        try {
            return activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException e) {
            return "";
        }
    }

    @JavascriptInterface
    public void openUrl(String url) {
        activity.runOnUiThread(() -> activity.openExternal(url));
    }

    /** 웹 화면이 다 준비됐다는 신호. 모아 둔 신호(공유받은 글, 알림 열기 등)를 보냅니다. */
    @JavascriptInterface
    public void ready() {
        activity.runOnUiThread(activity::onPageReady);
    }
}
