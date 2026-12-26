# 签名配置

发布 APK 必须持续使用同一把签名密钥。签名密钥和密码**不要**提交到仓库。

## 使用方式

`android/build.sh` 支持以下签名来源，优先级从高到低：

1. 环境变量：`MEMO_KEYSTORE`、`MEMO_KEY_ALIAS`、`MEMO_STORE_PASS`、`MEMO_KEY_PASS`
2. `MEMO_SIGNING_ENV` 指向的文件
3. 本目录的 `signing.env`（已被 `.gitignore` 忽略）
4. `~/.config/memo/signing.env`

`signing.env.example` 是模板。推荐放在仓库之外，例如：

```bash
mkdir -p ~/.config/memo
cp android/signing/signing.env.example ~/.config/memo/signing.env
chmod 600 ~/.config/memo/signing.env
# 编辑 ~/.config/memo/signing.env
```

也可以直接在终端里环境变量：

```bash
export MEMO_KEYSTORE="/absolute/path/to/memo-release.keystore"
export MEMO_KEY_ALIAS="memo"
export MEMO_STORE_PASS="..."
export MEMO_KEY_PASS="..."
./android/build.sh
```

没有签名配置时，可以构建未签名包：

```bash
MEMO_SKIP_SIGN=1 ./android/build.sh
```

## 生成新密钥

只在该项目第一次发布或确定更换签名时执行。密码通过交互输入，不要写进仓库：

```bash
keytool -genkeypair -v \
  -keystore /secure/path/memo-release.keystore \
  -storetype PKCS12 \
  -alias memo \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=Memo Local, OU=Mobile, O=DSH, L=Local, ST=Local, C=CN"
```

更换签名后，已经安装旧版本的用户无法覆盖升级。请备份好密钥和密码。
