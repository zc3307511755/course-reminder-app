# 保留本应用全部插件、桌面小组件、广播接收器与灵动岛服务类（防止 R8 Release 混淆裁剪）
-keep class com.student.coursereminder.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}
# 保留 ML Kit 离线中文文字识别相关类
-keep class com.google.mlkit.** { *; }
-keep class com.google.android.gms.** { *; }
-dontwarn com.google.mlkit.**
