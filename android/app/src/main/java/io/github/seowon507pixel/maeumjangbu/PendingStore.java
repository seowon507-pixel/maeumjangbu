package io.github.seowon507pixel.maeumjangbu;

import android.content.Context;
import android.util.AtomicFile;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Set;

/**
 * 알림에서 찾은, 아직 확인하지 않은 내역을 앱 안 파일(files/pending.json)에 모아 둡니다.
 * 사용자가 앱에서 저장하거나 지우면 이 목록에서 빠집니다. 휴대폰 밖으로 보내지 않습니다.
 */
final class PendingStore {
    static final String FILE = "pending.json";
    private static final int MAX = 300;
    /** 같은 알림이 이 시간 안에 다시 오면(알림 갱신) 한 번만 저장합니다. */
    private static final long SAME_WINDOW_MS = 10 * 60 * 1000L;
    private static final Object LOCK = new Object();

    private PendingStore() {
    }

    static String json(Context c) {
        synchronized (LOCK) {
            return read(c).toString();
        }
    }

    static int count(Context c) {
        synchronized (LOCK) {
            return read(c).length();
        }
    }

    /** 새로 저장했으면 true */
    static boolean add(Context c, String pkg, String app, String title, String text, long time) {
        String sig = Integer.toHexString((pkg + '\n' + title + '\n' + text).hashCode());
        synchronized (LOCK) {
            JSONArray list = read(c);
            for (int i = 0; i < list.length(); i++) {
                JSONObject o = list.optJSONObject(i);
                if (o != null && sig.equals(o.optString("sig")) && Math.abs(time - o.optLong("time")) < SAME_WINDOW_MS) {
                    return false;
                }
            }
            try {
                list.put(new JSONObject()
                        .put("id", sig + "-" + Long.toString(time, 36))
                        .put("sig", sig)
                        .put("pkg", pkg)
                        .put("app", app)
                        .put("title", title)
                        .put("text", text)
                        .put("time", time));
            } catch (JSONException e) {
                return false;
            }
            JSONArray out = list;
            if (list.length() > MAX) {
                out = new JSONArray();
                for (int i = list.length() - MAX; i < list.length(); i++) out.put(list.opt(i));
            }
            write(c, out);
            return true;
        }
    }

    static void remove(Context c, Set<String> ids) {
        if (ids.isEmpty()) return;
        synchronized (LOCK) {
            JSONArray list = read(c);
            JSONArray out = new JSONArray();
            for (int i = 0; i < list.length(); i++) {
                JSONObject o = list.optJSONObject(i);
                if (o != null && !ids.contains(o.optString("id"))) out.put(o);
            }
            if (out.length() != list.length()) write(c, out);
        }
    }

    private static AtomicFile file(Context c) {
        return new AtomicFile(new File(c.getFilesDir(), FILE));
    }

    private static JSONArray read(Context c) {
        try {
            return new JSONArray(new String(file(c).readFully(), StandardCharsets.UTF_8));
        } catch (IOException | JSONException e) {
            return new JSONArray(); // 처음이거나 읽을 수 없으면 빈 목록
        }
    }

    private static void write(Context c, JSONArray list) {
        AtomicFile f = file(c);
        FileOutputStream out = null;
        try {
            out = f.startWrite();
            out.write(list.toString().getBytes(StandardCharsets.UTF_8));
            f.finishWrite(out);
        } catch (IOException e) {
            if (out != null) f.failWrite(out);
        }
    }
}
