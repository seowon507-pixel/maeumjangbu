package io.github.seowon507pixel.maeumjangbu;

import android.app.Notification;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Log;

import java.util.HashMap;
import java.util.Map;

/**
 * 휴대폰에 오는 알림 중 입금·송금 알림만 골라 PendingStore 에 모아 둡니다.
 * 사용자가 앱 안에서 동의(Options.consent)하고, 휴대폰 설정에서 알림 접근을 허용했을 때만 동작합니다.
 */
public class MoneyListener extends NotificationListenerService {
    private static final String TAG = "MJListener";
    private static final int MAX_TITLE = 200;
    private static final int MAX_TEXT = 2000;

    /** 자주 쓰는 금융·문자 앱 이름 (안드로이드 11부터는 다른 앱 이름을 바로 읽기 어렵습니다) */
    private static final Map<String, String> KNOWN_APPS = new HashMap<>();

    static {
        KNOWN_APPS.put("com.kakao.talk", "카카오톡");
        KNOWN_APPS.put("com.kakaopay.app", "카카오페이");
        KNOWN_APPS.put("com.kakaobank.channel", "카카오뱅크");
        KNOWN_APPS.put("viva.republica.toss", "토스");
        KNOWN_APPS.put("com.kbankwith.smartbank", "케이뱅크");
        KNOWN_APPS.put("com.kbstar.kbbank", "KB스타뱅킹");
        KNOWN_APPS.put("com.shinhan.sbanking", "신한 SOL뱅크");
        KNOWN_APPS.put("com.wooribank.smart.npib", "우리WON뱅킹");
        KNOWN_APPS.put("com.kebhana.hanapush", "하나원큐");
        KNOWN_APPS.put("nh.smart.banking", "NH스마트뱅킹");
        KNOWN_APPS.put("com.ibk.android.ionebank", "IBK기업은행");
        KNOWN_APPS.put("com.epost.psf.sdsi", "우체국뱅킹");
        KNOWN_APPS.put("com.naverfin.payapp", "네이버페이");
        KNOWN_APPS.put("com.samsung.android.messaging", "메시지");
        KNOWN_APPS.put("com.google.android.apps.messaging", "메시지");
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            handle(sbn);
        } catch (RuntimeException e) {
            Log.w(TAG, "알림을 건너뜁니다: " + e.getClass().getSimpleName());
        }
    }

    private void handle(StatusBarNotification sbn) {
        if (sbn == null || sbn.isOngoing() || getPackageName().equals(sbn.getPackageName())) return;
        if (!Options.consent(this)) return;
        Notification n = sbn.getNotification();
        if (n == null || n.extras == null || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;

        Bundle extras = n.extras;
        String title = clip(extras.getCharSequence(Notification.EXTRA_TITLE), MAX_TITLE);
        String text = clip(extras.getCharSequence(Notification.EXTRA_BIG_TEXT), MAX_TEXT);
        if (text.isEmpty()) text = clip(extras.getCharSequence(Notification.EXTRA_TEXT), MAX_TEXT);
        if (text.isEmpty() || !MoneyFilter.keep(title, text, Options.cards(this))) return;

        if (PendingStore.add(this, sbn.getPackageName(), appLabel(sbn), title, text, sbn.getPostTime())) {
            Notifier.update(this, true);
            MainActivity.notifyPendingChanged();
        }
    }

    private static String clip(CharSequence cs, int max) {
        if (cs == null) return "";
        String s = cs.toString().trim();
        return s.length() > max ? s.substring(0, max) : s;
    }

    @SuppressWarnings("deprecation")
    private String appLabel(StatusBarNotification sbn) {
        String pkg = sbn.getPackageName();
        String known = KNOWN_APPS.get(pkg);
        if (known != null) return known;
        PackageManager pm = getPackageManager();
        try {
            return pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString();
        } catch (PackageManager.NameNotFoundException ignored) {
            // 볼 수 없는 앱이면 알림에 담긴 앱 정보를 씁니다.
        }
        try {
            ApplicationInfo info = sbn.getNotification().extras.getParcelable("android.appInfo");
            if (info != null) return pm.getApplicationLabel(info).toString();
        } catch (RuntimeException ignored) {
            // 앱 이름을 몰라도 내용은 읽을 수 있습니다.
        }
        return "";
    }
}
