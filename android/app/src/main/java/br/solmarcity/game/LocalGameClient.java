package br.solmarcity.game;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Serve the bundled game from a secure, same-origin URL. Never falls back to the network. */
class LocalGameClient extends WebViewClient {
    static final String HOST = "appassets.androidplatform.net";
    static final String START_URL = "https://" + HOST + "/index.html";
    private final AssetManager assets;

    LocalGameClient(AssetManager assets) {
        this.assets = assets;
    }

    private static boolean isLocal(Uri uri) {
        return "https".equalsIgnoreCase(uri.getScheme())
                && HOST.equalsIgnoreCase(uri.getHost())
                && uri.getUserInfo() == null
                && (uri.getPort() == -1 || uri.getPort() == 443);
    }

    private static String assetPath(Uri uri) {
        String path = uri.getPath();
        if (path == null || path.equals("/")) return "index.html";
        if (!path.startsWith("/")) return null;
        path = path.substring(1);
        for (String segment : path.split("/", -1)) {
            if (segment.isEmpty() || segment.equals(".") || segment.equals("..")
                    || !segment.matches("[A-Za-z0-9._-]+")) return null;
        }
        if (path.equals("index.html") || path.equals("LICENCAS.txt")
                || path.startsWith("js/") || path.startsWith("lib/")
                || path.startsWith("models/") || path.startsWith("img/")
                || path.startsWith("audio/") || path.startsWith("video/")) return path;
        return null;
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        return !isLocal(request.getUrl()) || assetPath(request.getUrl()) == null;
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri uri = request.getUrl();
        // Data and Blob content are generated locally by the game (icons, fonts, photos).
        if ("data".equalsIgnoreCase(uri.getScheme()) || "blob".equalsIgnoreCase(uri.getScheme()))
            return null;
        if (!isLocal(uri)) return error(403, "Forbidden");
        String path = assetPath(uri);
        if (path == null) return error(404, "Not Found");
        String method = request.getMethod();
        if (!"GET".equals(method) && !"HEAD".equals(method))
            return error(405, "Method Not Allowed");
        String range = null;
        for (Map.Entry<String, String> h : request.getRequestHeaders().entrySet())
            if ("Range".equalsIgnoreCase(h.getKey())) { range = h.getValue(); break; }
        return serve(path, "HEAD".equals(method), range);
    }

    private WebResourceResponse serve(String path, boolean head, String range) {
        InputStream input = null;
        try {
            input = assets.open(path, AssetManager.ACCESS_STREAMING);
            final long total = input.available();
            long start = 0, end = total - 1;
            int status = 200;
            String message = "OK";
            Map<String, String> headers = headers();
            headers.put("Accept-Ranges", "bytes");
            if (range != null) {
                try {
                    if (!range.startsWith("bytes=") || range.indexOf(',') >= 0)
                        throw new IllegalArgumentException();
                    String[] pair = range.substring(6).split("-", -1);
                    if (pair.length != 2 || (pair[0].isEmpty() && pair[1].isEmpty()))
                        throw new IllegalArgumentException();
                    if (pair[0].isEmpty()) {
                        long suffix = Long.parseLong(pair[1]);
                        if (suffix <= 0) throw new IllegalArgumentException();
                        start = Math.max(0, total - suffix);
                    } else {
                        start = Long.parseLong(pair[0]);
                        if (!pair[1].isEmpty()) end = Math.min(end, Long.parseLong(pair[1]));
                    }
                    if (start < 0 || start >= total || end < start) throw new IllegalArgumentException();
                } catch (RuntimeException badRange) {
                    input.close();
                    headers.put("Content-Range", "bytes */" + total);
                    return new WebResourceResponse("text/plain", "UTF-8", 416,
                            "Range Not Satisfiable", headers, new ByteArrayInputStream(new byte[0]));
                }
                status = 206;
                message = "Partial Content";
                headers.put("Content-Range", "bytes " + start + "-" + end + "/" + total);
                long skipped = 0;
                while (skipped < start) {
                    long n = input.skip(start - skipped);
                    if (n > 0) skipped += n;
                    else if (input.read() == -1) throw new IOException("Fim inesperado");
                    else skipped++;
                }
            }
            long length = Math.max(0, end - start + 1);
            headers.put("Content-Length", Long.toString(length));
            String mime = mime(path);
            String encoding = mime.startsWith("text/") || mime.equals("application/javascript")
                    || mime.equals("application/json") || mime.equals("model/gltf+json") ? "UTF-8" : null;
            if (head) {
                input.close();
                input = new ByteArrayInputStream(new byte[0]);
            } else input = new LimitedStream(input, length);
            return new WebResourceResponse(mime, encoding, status, message, headers, input);
        } catch (IOException e) {
            if (input != null) try { input.close(); } catch (IOException ignored) {}
            return error(404, "Not Found");
        }
    }

    private static Map<String, String> headers() {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put("X-Content-Type-Options", "nosniff");
        return headers;
    }

    private static WebResourceResponse error(int status, String reason) {
        return new WebResourceResponse("text/plain", "UTF-8", status, reason, headers(),
                new ByteArrayInputStream(reason.getBytes(StandardCharsets.UTF_8)));
    }

    private static String mime(String path) {
        String ext = path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        switch (ext) {
            case "html": return "text/html";
            case "css": return "text/css";
            case "js": case "mjs": return "application/javascript";
            case "json": return "application/json";
            case "txt": return "text/plain";
            case "jpeg": case "jpg": return "image/jpeg";
            case "webp": return "image/webp";
            case "png": return "image/png";
            case "svg": return "image/svg+xml";
            case "mp3": return "audio/mpeg";
            case "wav": return "audio/wav";
            case "ogg": return "audio/ogg";
            case "mp4": return "video/mp4";
            case "woff": return "font/woff";
            case "woff2": return "font/woff2";
            case "glb": return "model/gltf-binary";
            case "gltf": return "model/gltf+json";
            case "wasm": return "application/wasm";
            default: return "application/octet-stream";
        }
    }

    private static final class LimitedStream extends FilterInputStream {
        private long remaining;

        LimitedStream(InputStream in, long length) {
            super(in);
            remaining = length;
        }

        @Override public int read() throws IOException {
            if (remaining <= 0) return -1;
            int c = in.read();
            if (c != -1) remaining--;
            return c;
        }

        @Override public int read(byte[] bytes, int offset, int length) throws IOException {
            if (length == 0) return 0;
            if (remaining <= 0) return -1;
            int n = in.read(bytes, offset, (int)Math.min(remaining, length));
            if (n > 0) remaining -= n;
            return n;
        }

        @Override public long skip(long length) throws IOException {
            if (length <= 0 || remaining <= 0) return 0;
            long n = in.skip(Math.min(length, remaining));
            remaining -= n;
            return n;
        }

        @Override public int available() throws IOException {
            return (int)Math.min(remaining, in.available());
        }
    }
}
