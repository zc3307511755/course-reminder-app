/**
 * 版本号自动递增脚本：按 2.0 -> 3.0 -> 4.0 顺序同步更新
 * package.json、android/app/build.gradle 与 www/index.html
 */
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const gradlePath = path.join(root, 'android', 'app', 'build.gradle');
const pkgPath = path.join(root, 'package.json');
const htmlPath = path.join(root, 'www', 'index.html');

const gradleText = fs.readFileSync(gradlePath, 'utf8');
const codeMatch = gradleText.match(/versionCode\s+(\d+)/);
if (!codeMatch) {
  throw new Error('未在 android/app/build.gradle 中找到 versionCode');
}

const nextCode = Number(codeMatch[1]) + 1;
const nextVersionName = `${nextCode}.0`;
const nextPkgVersion = `${nextCode}.0.0`;

const updatedGradle = gradleText
  .replace(/versionCode\s+\d+/, `versionCode ${nextCode}`)
  .replace(/versionName\s+"[^"]+"/, `versionName "${nextVersionName}"`);
fs.writeFileSync(gradlePath, updatedGradle, 'utf8');

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
pkg.version = nextPkgVersion;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');

const htmlText = fs.readFileSync(htmlPath, 'utf8');
const updatedHtml = htmlText.replace(/当前版本：v[0-9.]+/, `当前版本：v${nextVersionName}`);
fs.writeFileSync(htmlPath, updatedHtml, 'utf8');

console.log(`已自动升级版本至 v${nextVersionName} (versionCode=${nextCode})`);
