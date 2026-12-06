package io.github.seowon507pixel.maeumjangbu;

import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;

import org.json.JSONException;
import org.json.JSONObject;

/** 알림 자동 확인 설정: 사용자 동의(consent), 카드 결제 알림도 찾기(cards) */
final class Options {
    private Options() {
    }

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("options", Context.MODE_PRIVATE);
    }

    static boolean consent(Context c) {
        return prefs(c).getBoolean("consent", false);
    }

    static boolean cards(Context c) {
        return prefs(c).getBoolean("cards", false);
    }

    static void setConsent(Context c, boolean on) {
        SharedPreferences p = prefs(c);
        if (p.getBoolean("consent", false) == on) return;
        SharedPreferences.Editor e = p.edit().putBoolean("consent", on);
        if (on) e.putLong("consentAt", System.currentTimeMillis());
        e.apply();
    }

    static String toJson(Context c) {
        try {
            return new JSONObject().put("consent", consent(c)).put("cards", cards(c)).toString();
        } catch (JSONException e) {
            return "{}";
        }
    }

    static void fromJson(Context c, String json) {
        try {
            JSONObject o = new JSONObject(json);
            if (o.has("consent")) setConsent(c, o.optBoolean("consent"));
            if (o.has("cards")) prefs(c).edit().putBoolean("cards", o.optBoolean("cards")).apply();
        } catch (JSONException ignored) {
            // 잘못된 값은 무시합니다.
        }
    }

    /** 휴대폰 설정에서 마음장부의 '알림 접근'이 허용돼 있는지 */
    static boolean hasAccess(Context c) {
        ComponentName me = new ComponentName(c, MoneyListener.class);
        if (Build.VERSION.SDK_INT >= 27) {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            return nm != null && nm.isNotificationListenerAccessGranted(me);
        }
        String flat = Settings.Secure.getString(c.getContentResolver(), "enabled_notification_listeners");
        if (flat == null) return false;
        for (String item : flat.split(":")) {
            if (me.equals(ComponentName.unflattenFromString(item))) return true;
        }
        return false;
    }
}
