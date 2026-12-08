# 课程表提醒（Course Reminder）

一款面向在校大学生的本地离线安卓课程表提醒应用，基于原生 **HTML / CSS / JavaScript + Capacitor 9** 构建，数据完全保存在手机本地，无需服务器。

## 核心功能

- **课程管理**：手动添加、编辑、删除课程，支持课程名、星期几、起止时间、教室、教师（选填）、起始/结束周次与单双周设置。
- **今日课表**：自动读取手机当前时间与当前教学周次，顶部突出显示距离最近一节课的倒计时，已上完变灰、正在上课高亮。
- **图片离线导入**：内置 Google ML Kit 中文离线文字识别模型，无需联网与 API Key，即可对课表截图按表格坐标解析并预览编辑导入。
- **精准提醒与灵动岛**：
  - 支持提前 30 分钟 / 1 小时 / 2 小时（及 5 分钟测试用）提醒，后台关闭或锁屏状态下准时唤醒。
  - **灵动岛悬浮胶囊**：亮屏使用手机时在屏幕顶部状态栏区域弹出纯黑 OLED 胶囊（自动避让居中挖孔），点击展开详情、左右/上滑手动关闭；锁屏时自动以高优先级系统通知兜底。
- **完全本地存储**：所有课表与设置保存在手机本地 `localStorage` 中。

## 本地开发与打包命令

```bash
# 安装依赖
npm install

# 运行单元测试
npm test

# 修改 www/ 后同步到 Android 工程
npx cap sync android

# 升级主版本号（2.0 -> 3.0 -> 4.0）
npm run bump

# 编译调试版 APK（Windows PowerShell）
cd android
.\gradlew.bat assembleDebug
```

## GitHub 自动部署说明

本项目已配置 [.github/workflows/deploy.yml](.github/workflows/deploy.yml)：
1. **自动编译 APK**：每次推送到 `main` 分支，GitHub Actions 会自动运行测试并打包生成 APK（可在仓库 `Actions` 页面下载 Artifact）。
2. **自动发布 Release**：推送版本标签（例如 `git tag v2.0 && git push origin v2.0`）时，会自动在仓库 `Releases` 页面创建版本并附上 APK 安装包。
3. **GitHub Pages 网页预览**：推送到 `main` 后会自动把 `www/` 部署为在线预览网页（需在仓库 `Settings -> Pages -> Source` 选择 `GitHub Actions`）。
