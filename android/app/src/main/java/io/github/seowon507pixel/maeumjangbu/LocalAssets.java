package io.github.seowon507pixel.maeumjangbu;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * https://appassets.androidplatform.net/www/... 주소를 앱 안의 assets/www 파일로 돌려줍니다.
 * 다른 인터넷 주소는 막습니다(앱은 인터넷을 쓰지 않습니다).
 */
final class LocalAssets {
    private LocalAssets() {
    }

    static WebResourceResponse serve(Context context, Uri url) {
        String scheme = url.getScheme();
        // data: 같은 주소는 WebView 가 직접 처리하게 둡니다.
        if (!"https".equals(scheme) && !"http".equals(scheme)) return null;
        if (!MainActivity.HOST.equals(url.getHost())) return error(403, "Forbidden");

        String path = url.getPath();
        if (path == null || !path.startsWith("/www/") || path.contains("..")) return error(404, "Not Found");
        String asset = path.substring(1);
        if (asset.endsWith("/")) asset += "index.html";
        try {
            InputStream in = context.getAssets().open(asset);
            String mime = mimeOf(asset);
            boolean text = mime.startsWith("text/") || mime.contains("json") || mime.contains("svg");
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-cache");
            return new WebResourceResponse(mime, text ? "utf-8" : null, 200, "OK", headers, in);
        } catch (IOException e) {
            return error(404, "Not Found");
        }
    }

    private static WebResourceResponse error(int status, String reason) {
        return new WebResourceResponse("text/plain", "utf-8", status, reason, new HashMap<>(),
                new ByteArrayInputStream(new byte[0]));
    }

    private static String mimeOf(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        if (p.endsWith(".html") || p.endsWith(".htm")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".webmanifest")) return "application/manifest+json";
        if (p.endsWith(".ico")) return "image/x-icon";
        return "application/octet-stream";
    }
}
