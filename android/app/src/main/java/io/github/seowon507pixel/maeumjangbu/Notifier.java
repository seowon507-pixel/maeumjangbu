package io.github.seowon507pixel.maeumjangbu;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.service.notification.StatusBarNotification;

/** "경조사비로 보이는 내역 n건" 알림 하나를 보여 주거나 고칩니다. */
final class Notifier {
    private static final String CHANNEL = "found";
    private static final int ID = 1;

    private Notifier() {
    }

    static boolean canNotify(Context c) {
        if (Build.VERSION.SDK_INT >= 33
                && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        return nm != null && nm.areNotificationsEnabled();
    }

    /** show=false 이면 이미 떠 있는 알림의 숫자만 고칩니다(내역이 없으면 알림을 지웁니다). */
    static void update(Context c, boolean show) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        int count = PendingStore.count(c);
        if (count == 0) {
            nm.cancel(ID);
            return;
        }
        if (!show && !isShowing(nm)) return;
        if (Build.VERSION.SDK_INT >= 33
                && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return;
        }

        NotificationChannel channel = new NotificationChannel(CHANNEL, c.getString(R.string.channel_name),
                NotificationManager.IMPORTANCE_LOW);
        channel.setDescription(c.getString(R.string.channel_desc));
        nm.createNotificationChannel(channel);

        Intent open = new Intent(c, MainActivity.class)
                .putExtra(MainActivity.EXTRA_OPEN_INBOX, true)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent tap = PendingIntent.getActivity(c, 1, open,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);

        Notification notification = new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_mj)
                .setColor(c.getColor(R.color.accent))
                .setContentTitle(c.getString(R.string.found_title, count))
                .setContentText(c.getString(R.string.found_text))
                .setContentIntent(tap)
                .setAutoCancel(true)
                .setOnlyAlertOnce(true)
                .setNumber(count)
                .setCategory(Notification.CATEGORY_REMINDER)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .build();
        nm.notify(ID, notification);
    }

    private static boolean isShowing(NotificationManager nm) {
        for (StatusBarNotification s : nm.getActiveNotifications()) {
            if (s.getId() == ID) return true;
        }
        return false;
    }
}
