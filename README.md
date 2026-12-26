# 备忘录 · 本地版

贴近 iPhone 备忘录使用习惯的 Android 本地备忘录。

**所有数据只保存在这台手机上。** 没有网络权限、没有账号、没有广告、没有内购、没有云同步。

- 当前版本：**1.8**（versionCode 12）
- 包名：`com.dsh.memo`
- 最低系统：Android 8.0（API 26）
- 下载：仓库 **Releases** 里的 `Memo-1.8.apk`
- 完整更新日志：[CHANGELOG.md](CHANGELOG.md)
- 隐私说明：[docs/PRIVACY.md](docs/PRIVACY.md)

| 文件夹 | 编辑器 |
| --- | --- |
| ![文件夹](docs/screenshots/folders.png) | ![编辑器](docs/screenshots/editor.png) |
| **批量选择** | **子文件夹** |
| ![批量选择](docs/screenshots/batch.png) | ![子文件夹](docs/screenshots/folders-nested.png) |

<p align="center">
  <img src="docs/screenshots/dark.png" width="300" alt="深色模式">
</p>

截图里的笔记是演示数据。

## 更新日志

### 1.8

- 更新公告和欢迎笔记补充隐私空间入口说明：在主页搜索框输入 `小北制作` 可以打开「隐私空间设置」，设置自己的隐私关键词。
- 设置里新增自动备份：每天首次打开应用时保存到下载目录，保留最近 5 份；备份包含隐私密文，关键词不会写入。
- 编辑器菜单新增导出 PDF，可经系统打印保存为 PDF。
- 顶部返回不再重复压入历史记录，按系统返回时会沿实际来路回退。
- 备忘录列表新增选择模式，可批量移动、删除和置顶。
- 文件夹支持子文件夹，并可按名称或创建时间排序；删除文件夹会连同子文件夹一起处理。
- 插入图片进一步压缩：最长边 1600 像素、WebP 质量 0.82，保留透明背景。

完整历史见 [CHANGELOG.md](CHANGELOG.md)，1.8 发布说明见 [docs/releases/v1.8.md](docs/releases/v1.8.md)。

## 功能

### 记录

- 富文本编辑：标题、加粗、斜体、下划线、删除线、引用、代码块、对齐和缩进。
- 清单、表格、图片和涂鸦。
- 编辑器顶部撤销 / 重做，覆盖标题、正文、格式、清单、表格和图片操作。
- 自动保存，离开备忘录后写入本机数据库。

### 整理

- 文件夹、所有备忘录、标签、最近删除和全局搜索。
- 嵌套子文件夹。文件夹可以按创建时间或名称排序；删除文件夹会连同子文件夹一起处理。
- 收件箱式批量操作：选择备忘录后批量移动、删除或置顶。
- 置顶、修改日期 / 创建日期 / 标题排序、30 天最近删除。
- 正文输入 `#标签` 自动归类。

### 数据

- 手动导出和导入 JSON 备份。
- 设置中开启自动备份后，每天首次打开应用时备份到手机下载目录，保留最近 5 份。
- 单篇备忘录可经系统打印面板导出 PDF。
- 备份包含普通备忘录、文件夹、设置、隐私密文和隐私配置；不包含隐私关键词。

### 隐私空间

- **怎么开启**：在主页搜索框输入 `小北制作`，点「隐私空间设置」，再点「设置隐私关键词」。关键词至少 4 个字符；请一定记住，忘记后无法找回。
- **怎么进入**：在主页搜索框输入你自己设置的隐私关键词，点「进入隐私空间」或按键盘搜索键。
- `小北制作` 只是打开设置页的固定入口词，不是你的隐私关键词，也不参与加密。
- 独立加密存储；普通文件夹、标签、搜索和最近删除都看不到其中的内容。
- 使用自定义关键词解锁，AES-GCM 256 加密，关键词经 PBKDF2-SHA256 派生。
- 可以把外部备忘录预览后转入隐私空间，转入时删除外部原件。
- 离开或切到后台自动上锁；锁屏或熄屏后退出应用；原生截屏和最近任务预览保护。

### 其他

- 浅色 / 深色 / 跟随系统。
- 推入 / 返回页面过渡、返回时滚动位置记忆。
- 分享文本、复制文本。
- 无广告、无内购、无任何收费。

## 安装

1. 打开仓库的 [Releases](../../releases) 页面，下载 `Memo-1.8.apk`。
2. 首次安装时，按系统提示允许安装未知来源应用。
3. 升级时使用同一把签名密钥，可以直接覆盖安装。

> 覆盖安装前建议先导出备份。卸载应用或清除应用数据会删除手机里的全部备忘录和隐私空间。

当前 APK 不申请任何 Android 权限，包括网络权限。系统打印、分享和从文件选择器导入文件由 Android 系统界面完成。

## Web 版本

仓库根目录同时是一个可通过静态服务器运行的 PWA：

```bash
python3 -m http.server 8000
```

然后打开 `http://localhost:8000/`。Service Worker 需要 `localhost` 或 HTTPS。

自动备份、截屏保护和锁屏退出等能力只在 Android APK 中提供；Web 版本仍可编辑、搜索、导入导出和导出 PDF（走浏览器打印）。

## 构建 Android APK

当前脚本在 Ubuntu 22.04 / 24.04、JDK 17、Android SDK Platform 34 上验证。

需要：

- JDK 17（`JAVA_HOME`）
- Android SDK Platform 34（`ANDROID_SDK_ROOT`）
- Android build-tools 34.0.0（`d8`）
- 可用的 `aapt`、`zipalign`、`apksigner`、`zip`

```bash
export ANDROID_SDK_ROOT="$HOME/Android/Sdk"
export JAVA_HOME="/path/to/jdk-17"
./android/build.sh
```

构建过程会从仓库根目录同步 Web 资源到 `android/assets/`，然后输出：

- `android/build/Memo.apk`
- `android/build/Memo-<版本名>.apk`

这两个文件和 `android/assets/` 都是生成物，已被 `.gitignore` 忽略。

### 签名

签名密钥和密码**不在仓库中**。构建脚本会依次读取：

1. 环境变量 `MEMO_KEYSTORE`、`MEMO_KEY_ALIAS`、`MEMO_STORE_PASS`、`MEMO_KEY_PASS`
2. `MEMO_SIGNING_ENV` 指向的文件
3. `android/signing/signing.env`（被忽略）
4. `~/.config/memo/signing.env`

推荐将配置放在 `~/.config/memo/signing.env`：

```bash
mkdir -p ~/.config/memo
cat > ~/.config/memo/signing.env <<'EOF'
export MEMO_KEYSTORE="/secure/path/memo-release.keystore"
export MEMO_KEY_ALIAS="memo"
export MEMO_STORE_PASS="..."
export MEMO_KEY_PASS="..."
EOF
chmod 600 ~/.config/memo/signing.env

./android/build.sh
```

密钥模板和生成命令见 [android/signing/README.md](android/signing/README.md)。只构建未签名包时：

```bash
MEMO_SKIP_SIGN=1 ./android/build.sh
```

### 版本号

- 版本名由 `app.js` 顶部的 `APP_VERSION` 自动读取。
- `versionCode` 通过环境变量提供，当前默认值是 `12`。下个版本发布前必须递增：

```bash
VERSION_CODE=13 ./android/build.sh
```

发布新版本时，请同步更新：

1. `app.js` 的 `APP_VERSION`
2. `app.js` 里 `changelogHtml()` 的更新公告
3. 本文档的当前版本和版本号
4. `CHANGELOG.md`
5. `docs/releases/` 下的版本说明

## 目录结构

```text
.
├── index.html                  WebView 入口和图标 SVG
├── app.js                      应用逻辑
├── styles.css                  界面样式
├── sw.js                       PWA Service Worker
├── manifest.webmanifest        PWA 清单
├── fonts/                      Inter 字体
├── icons/                      应用图标
├── android/
│   ├── AndroidManifest.xml
│   ├── build.sh
│   ├── src/                    WebView 原生壳
│   ├── res/                    Android 资源
│   └── signing/                签名文档（不存放密钥）
├── docs/
│   ├── PRIVACY.md
│   ├── releases/               发布说明
│   └── screenshots/            README 截图
├── CHANGELOG.md
└── THIRD_PARTY_NOTICES.md
```

## 隐私与数据流

- 笔记数据保存在本机 WebView 的 IndexedDB 中。
- APK 的 `AndroidManifest.xml` 不声明任何权限，没有 `INTERNET` 权限；`allowBackup="false"`。
- 隐私空间使用独立加密记录保存，不进入普通搜索、标签和回收站。
- 手动备份和自动备份是本地 JSON 文件。普通备忘录在备份里是明文，隐私备忘录是密文，隐私关键词不在备份里。请妥善保存备份文件。
- 导出 PDF 时，内容会交给 Android 系统打印服务。选择云打印时，数据会离开本机，由系统打印服务处理。
- 应用本身不发起网络请求，不包含统计、遥测或广告 SDK。

更完整的说明、限制和恢复建议见 [docs/PRIVACY.md](docs/PRIVACY.md)。

## 已知限制

- 不支持 iCloud、云同步和协作。
- 隐私空间忘记关键词后无法找回。
- 图片压缩后仍内嵌在备忘录 HTML 中，没有独立图片库。
- 自动备份依赖 Android 原生壳；Web 版本只能手动导出。
- 首次安装会生成一条「更新公告」和一条「欢迎使用备忘录」，属于应用内置内容。

## 第三方资源

- [Ionicons](https://ionicons.com/)：MIT License。
- [Inter](https://rsms.me/inter/)：SIL Open Font License 1.1。

完整许可证文本见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。`THIRD_PARTY_NOTICES.md` 也会被同步进 APK 的 `assets/`。

## 许可证

本项目采用 [MIT License](LICENSE)。第三方资源的许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 作者

小北（zl）

制作原因：市面上的同类应用广告太多，不然就要收费，于是干脆自己做一个。
