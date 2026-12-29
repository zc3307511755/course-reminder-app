package com.student.coursereminder;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * 应用内检查更新、带进度下载 APK（支持取消）并调起系统安装器插件
 */
@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean cancelled = new AtomicBoolean(false);

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        cancelled.set(true);
        JSObject res = new JSObject();
        res.put("ok", true);
        call.resolve(res);
    }

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        Context context = getContext();
        try {
            PackageManager pm = context.getPackageManager();
            PackageInfo pInfo = pm.getPackageInfo(context.getPackageName(), 0);
            long versionCode = PackageInfoCompat.getLongVersionCode(pInfo);
            String versionName = pInfo.versionName != null ? pInfo.versionName : "1.0";

            JSObject res = new JSObject();
            res.put("versionCode", versionCode);
            res.put("versionName", versionName);
            res.put("packageName", context.getPackageName());
            call.resolve(res);
        } catch (Exception e) {
            call.reject("读取应用版本失败: " + e.getMessage());
        }
    }

    @PluginMethod
    public void canRequestPackageInstalls(PluginCall call) {
        boolean granted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            granted = getContext().getPackageManager().canRequestPackageInstalls();
        }
        JSObject res = new JSObject();
        res.put("granted", granted);
        call.resolve(res);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String downloadUrl = call.getString("url");
        if (downloadUrl == null || downloadUrl.trim().isEmpty()) {
            call.reject("缺少更新包下载地址");
            return;
        }

        Context context = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.getPackageManager().canRequestPackageInstalls()) {
            call.reject("MISSING_INSTALL_PERMISSION");
            return;
        }

        cancelled.set(false);
        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                File dir = new File(context.getCacheDir(), "updates");
                if (!dir.exists()) dir.mkdirs();
                File apkFile = new File(dir, "course-reminder-update.apk");
                if (apkFile.exists()) apkFile.delete();

                String currentUrl = downloadUrl;
                for (int hop = 0; hop < 8; hop++) {
                    URL url = new URL(currentUrl);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setInstanceFollowRedirects(false);
                    conn.setRequestProperty("User-Agent", "CourseReminder-Android-Updater");
                    conn.setRequestProperty("Accept", "*/*");
                    int code = conn.getResponseCode();
                    if (code >= 300 && code < 400) {
                        String loc = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (loc == null || loc.isEmpty()) break;
                        currentUrl = new URL(url, loc).toString();
                    } else {
                        break;
                    }
                }

                if (conn == null || conn.getResponseCode() < 200 || conn.getResponseCode() >= 300) {
                    int status = conn != null ? conn.getResponseCode() : -1;
                    call.reject("下载失败，服务器返回状态码: " + status);
                    return;
                }

                long totalBytes = conn.getContentLengthLong();
                long downloadedBytes = 0L;
                int lastPercent = -1;

                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(apkFile)) {
                    byte[] buffer = new byte[16384];
                    int len;
                    while ((len = in.read(buffer)) != -1) {
                        if (cancelled.get()) {
                            apkFile.delete();
                            call.reject("已取消下载");
                            return;
                        }
                        out.write(buffer, 0, len);
                        downloadedBytes += len;
                        int percent = totalBytes > 0 ? (int) ((downloadedBytes * 100L) / totalBytes) : -1;
                        if (percent != lastPercent && (percent % 2 == 0 || percent == 100 || percent < 0)) {
                            lastPercent = percent;
                            JSObject progress = new JSObject();
                            progress.put("percent", percent);
                            progress.put("downloadedBytes", downloadedBytes);
                            progress.put("totalBytes", totalBytes);
                            notifyListeners("updateProgress", progress);
                        }
                    }
                }

                if (!apkFile.exists() || apkFile.length() < 100_000L) {
                    call.reject("下载的安装包文件不完整，请稍后重试");
                    return;
                }

                // 覆盖安装前校验签名是否一致，避免系统安装器模糊报错
                if (!hasMatchingSignature(context, apkFile.getAbsolutePath())) {
                    apkFile.delete();
                    call.reject("新版本签名与当前安装版本不一致，无法直接覆盖安装。请先卸载旧版或使用同签名正式包。");
                    return;
                }

                Uri apkUri = FileProvider.getUriForFile(
                    context,
                    context.getPackageName() + ".fileprovider",
                    apkFile
                );

                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(installIntent);

                JSObject res = new JSObject();
                res.put("ok", true);
                call.resolve(res);
            } catch (Exception e) {
                call.reject("更新包下载失败: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    @SuppressWarnings("deprecation")
    private boolean hasMatchingSignature(Context context, String apkPath) {
        try {
            PackageManager pm = context.getPackageManager();
            int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? PackageManager.GET_SIGNING_CERTIFICATES
                : PackageManager.GET_SIGNATURES;

            PackageInfo installed = pm.getPackageInfo(context.getPackageName(), flags);
            PackageInfo archive = pm.getPackageArchiveInfo(apkPath, flags);
            if (installed == null || archive == null) return true;

            Signature[] installedSigs = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && installed.signingInfo != null
                ? installed.signingInfo.getApkContentsSigners()
                : installed.signatures;
            Signature[] archiveSigs = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && archive.signingInfo != null
                ? archive.signingInfo.getApkContentsSigners()
                : archive.signatures;

            if (installedSigs == null || archiveSigs == null || installedSigs.length == 0 || archiveSigs.length == 0) {
                return true;
            }
            return installedSigs[0].equals(archiveSigs[0]);
        } catch (Exception ignored) {
            return true;
        }
    }
}
