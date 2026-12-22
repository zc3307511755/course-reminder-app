package com.student.coursereminder;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.chinese.ChineseTextRecognizerOptions;
import java.io.InputStream;

/**
 * 纯本地离线图片文字识别插件（v6.0 修复版）：
 * 1. 复用单例 TextRecognizer，仅在插件销毁时 close()，彻底解决连续识别几次后失效的问题
 * 2. 通过 ContentResolver 流式读取并安全降采样 Bitmap（上限 1800px），防止大图 OOM 或 URI 权限失效
 */
@CapacitorPlugin(name = "CourseOcr")
public class CourseOcrPlugin extends Plugin {

    private static final int MAX_IMAGE_DIM = 1800;
    private TextRecognizer recognizer;
    private boolean isProcessing = false;

    private synchronized TextRecognizer getRecognizer() {
        if (recognizer == null) {
            recognizer = TextRecognition.getClient(
                new ChineseTextRecognizerOptions.Builder().build()
            );
        }
        return recognizer;
    }

    @Override
    protected void handleOnDestroy() {
        if (recognizer != null) {
            try {
                recognizer.close();
            } catch (Exception ignored) {
            }
            recognizer = null;
        }
        super.handleOnDestroy();
    }

    @PluginMethod
    public void pickAndRecognize(PluginCall call) {
        if (isProcessing) {
            call.reject("上一张图片仍在识别中，请稍候再试");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.setType("image/*");
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            startActivityForResult(call, Intent.createChooser(intent, "选择课程表图片"), "onImagePicked");
        } catch (Exception e) {
            Intent fallback = new Intent(Intent.ACTION_GET_CONTENT);
            fallback.setType("image/*");
            fallback.addCategory(Intent.CATEGORY_OPENABLE);
            startActivityForResult(call, Intent.createChooser(fallback, "选择课程表图片"), "onImagePicked");
        }
    }

    private Bitmap decodeSampledBitmap(Uri uri) throws Exception {
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        try (InputStream is = getContext().getContentResolver().openInputStream(uri)) {
            if (is == null) throw new Exception("无法打开图片输入流");
            BitmapFactory.decodeStream(is, null, bounds);
        }

        int width = bounds.outWidth;
        int height = bounds.outHeight;
        if (width <= 0 || height <= 0) {
            throw new Exception("图片尺寸无效或格式不支持");
        }

        int inSampleSize = 1;
        while ((width / inSampleSize) > MAX_IMAGE_DIM || (height / inSampleSize) > MAX_IMAGE_DIM) {
            inSampleSize *= 2;
        }

        BitmapFactory.Options opts = new BitmapFactory.Options();
        opts.inSampleSize = inSampleSize;
        opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
        try (InputStream is = getContext().getContentResolver().openInputStream(uri)) {
            if (is == null) throw new Exception("无法读取图片内容");
            Bitmap bmp = BitmapFactory.decodeStream(is, null, opts);
            if (bmp == null) throw new Exception("图片解码失败");
            return bmp;
        }
    }

    @ActivityCallback
    private void onImagePicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK
            || result.getData() == null
            || result.getData().getData() == null) {
            JSObject cancelled = new JSObject();
            cancelled.put("cancelled", true);
            call.resolve(cancelled);
            return;
        }

        Uri imageUri = result.getData().getData();
        isProcessing = true;
        Bitmap bitmap = null;
        try {
            bitmap = decodeSampledBitmap(imageUri);
            final Bitmap finalBitmap = bitmap;
            final int imgWidth = finalBitmap.getWidth();
            final int imgHeight = finalBitmap.getHeight();
            InputImage image = InputImage.fromBitmap(finalBitmap, 0);

            getRecognizer().process(image)
                .addOnSuccessListener(visionText -> {
                    JSArray blocks = new JSArray();
                    for (Text.TextBlock block : visionText.getTextBlocks()) {
                        for (Text.Line line : block.getLines()) {
                            Rect box = line.getBoundingBox();
                            if (box == null) continue;
                            JSObject item = new JSObject();
                            item.put("text", line.getText());
                            item.put("left", box.left);
                            item.put("top", box.top);
                            item.put("right", box.right);
                            item.put("bottom", box.bottom);
                            blocks.put(item);
                        }
                    }
                    JSObject res = new JSObject();
                    res.put("cancelled", false);
                    res.put("imageWidth", imgWidth);
                    res.put("imageHeight", imgHeight);
                    res.put("fullText", visionText.getText());
                    res.put("blocks", blocks);
                    if (!finalBitmap.isRecycled()) finalBitmap.recycle();
                    isProcessing = false;
                    call.resolve(res);
                })
                .addOnFailureListener(err -> {
                    if (!finalBitmap.isRecycled()) finalBitmap.recycle();
                    isProcessing = false;
                    // 若识别器异常损坏，下次重建实例
                    if (recognizer != null) {
                        try {
                            recognizer.close();
                        } catch (Exception ignored) {
                        }
                        recognizer = null;
                    }
                    call.reject("离线识别失败: " + (err != null ? err.getMessage() : "未知错误"));
                });
        } catch (Exception e) {
            if (bitmap != null && !bitmap.isRecycled()) bitmap.recycle();
            isProcessing = false;
            call.reject("无法读取所选图片: " + e.getMessage());
        }
    }
}
