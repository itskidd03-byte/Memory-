package com.hauntehall.nightfall;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * In-app updater for the Android build. It reads the APK part URLs from the
 * web settings button, downloads them, checks SHA-256 and opens the system
 * package installer. The same signing key means the app updates in place and
 * keeps all saves. No uninstall is needed.
 */
@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private final ExecutorService io = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void getVersion(PluginCall call) {
        try {
            Context ctx = getContext();
            PackageInfo info = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            long code = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;
            JSObject out = new JSObject();
            out.put("versionName", info.versionName);
            out.put("versionCode", code);
            call.resolve(out);
        } catch (Exception e) {
            call.reject("Could not read the app version.");
        }
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        final Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && !ctx.getPackageManager().canRequestPackageInstalls()) {
            try {
                Intent intent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + ctx.getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            } catch (Exception ignored) { /* the user can enable it in Android settings */ }
            call.reject(
                "Allow Haunte Hall to install unknown apps in Settings, then tap the update button again.",
                "install_permission"
            );
            return;
        }

        final String sha256 = call.getString("sha256", "").toLowerCase();
        final String version = call.getString("version", "update")
            .replaceAll("[^0-9A-Za-z._-]", "_");
        final JSONArray partsArr = call.getArray("parts");
        final List<String> parts = new ArrayList<>();
        if (partsArr != null) {
            for (int i = 0; i < partsArr.length(); i++) {
                String url = partsArr.optString(i, "");
                if (url.startsWith("https://")) parts.add(url);
            }
        }
        if (parts.isEmpty() || !sha256.matches("[0-9a-f]{64}")) {
            call.reject("The update file information is not valid.");
            return;
        }

        io.execute(() -> {
            File dir = new File(ctx.getCacheDir(), "updates");
            if (!dir.exists() && !dir.mkdirs()) {
                call.reject("Could not prepare the update folder.");
                return;
            }
            File tmp = new File(dir, "HaunteHall-" + version + ".apk.download");
            File apk = new File(dir, "HaunteHall-" + version + ".apk");
            try {
                if (tmp.exists()) tmp.delete();
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                long total = 0;
                try (OutputStream out = new FileOutputStream(tmp)) {
                    for (int i = 0; i < parts.size(); i++) {
                        HttpURLConnection conn = (HttpURLConnection) new URL(parts.get(i)).openConnection();
                        conn.setConnectTimeout(30000);
                        conn.setReadTimeout(60000);
                        conn.setInstanceFollowRedirects(true);
                        conn.setRequestProperty("Cache-Control", "no-cache");
                        int code = conn.getResponseCode();
                        if (code != HttpURLConnection.HTTP_OK) {
                            conn.disconnect();
                            throw new IllegalStateException("Download failed (HTTP " + code + ") on part " + (i + 1) + ".");
                        }
                        long partLength = conn.getContentLengthLong();
                        long got = 0;
                        byte[] buf = new byte[64 * 1024];
                        try (InputStream in = new BufferedInputStream(conn.getInputStream())) {
                            int n;
                            while ((n = in.read(buf)) > 0) {
                                out.write(buf, 0, n);
                                digest.update(buf, 0, n);
                                got += n;
                                total += n;
                            }
                        } finally {
                            conn.disconnect();
                        }
                        if (partLength > 0 && got != partLength) {
                            throw new IllegalStateException("The download was cut off. Try again.");
                        }
                        JSObject progress = new JSObject();
                        progress.put("part", i + 1);
                        progress.put("parts", parts.size());
                        progress.put("percent", Math.round(((i + 1) * 100.0) / parts.size()));
                        getActivity().runOnUiThread(() -> notifyListeners("progress", progress));
                    }
                }
                String actual = toHex(digest.digest());
                if (!actual.equals(sha256)) {
                    throw new IllegalStateException("The update file did not pass its safety check. Try again.");
                }
                if (apk.exists()) apk.delete();
                if (!tmp.renameTo(apk)) {
                    throw new IllegalStateException("Could not save the update file.");
                }
                final long bytes = total;
                Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apk);
                getActivity().runOnUiThread(() -> {
                    try {
                        Intent intent = new Intent(Intent.ACTION_VIEW);
                        intent.setDataAndType(uri, "application/vnd.android.package-archive");
                        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                        ctx.startActivity(intent);
                        JSObject out = new JSObject();
                        out.put("ok", true);
                        out.put("bytes", bytes);
                        call.resolve(out);
                    } catch (Exception e) {
                        call.reject("Could not open the installer: " + (e.getMessage() != null ? e.getMessage() : "unknown error"));
                    }
                });
            } catch (Exception e) {
                if (tmp.exists()) tmp.delete();
                String message = e.getMessage() != null ? e.getMessage() : "The update failed. Try again.";
                call.reject(message);
            }
        });
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) sb.append(String.format("%02x", b));
        return sb.toString();
    }
}
