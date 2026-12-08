package com.student.coursereminder;

import android.app.Activity;
import android.content.Intent;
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

/**
 * 纯本地离线图片文字识别插件：
 * 通过系统图片选择器读取课表截图，调用打包在本地的 ML Kit 中文离线模型提取文字与坐标
 */
@CapacitorPlugin(name = "CourseOcr")
public class CourseOcrPlugin extends Plugin {

    @PluginMethod
    public void pickAndRecognize(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
        intent.setType("image/*");
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        startActivityForResult(call, Intent.createChooser(intent, "选择课程表图片"), "onImagePicked");
    }

    @ActivityCallback
    private void onImagePicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject cancelled = new JSObject();
            cancelled.put("cancelled", true);
            call.resolve(cancelled);
            return;
        }

        Uri imageUri = result.getData().getData();
        try {
            InputImage image = InputImage.fromFilePath(getContext(), imageUri);
            TextRecognizer recognizer = TextRecognition.getClient(
                new ChineseTextRecognizerOptions.Builder().build()
            );

            recognizer.process(image)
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
                    res.put("imageWidth", image.getWidth());
                    res.put("imageHeight", image.getHeight());
                    res.put("fullText", visionText.getText());
                    res.put("blocks", blocks);
                    recognizer.close();
                    call.resolve(res);
                })
                .addOnFailureListener(err -> {
                    recognizer.close();
                    call.reject("离线识别失败: " + err.getMessage());
                });
        } catch (Exception e) {
            call.reject("无法读取所选图片: " + e.getMessage());
        }
    }
}
