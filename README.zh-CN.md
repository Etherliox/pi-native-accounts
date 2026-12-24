# pi-native-accounts

[English](README.md)

让 Pi 同时登录多个 OpenAI Codex 账号。只增加一个命令，不建账号库，不启动后台任务，不引入额外运行时依赖。

## 使用手册

### 安装

请先安装 Pi（本插件在 Pi 1.11.0 测试），然后安装本扩展：

```bash
# 从 npm 安装（推荐）
pi install npm:pi-native-accounts

# 从 GitHub 安装
pi install git:github.com/EtherLiox/pi-native-accounts

# 从本地仓库安装（在仓库根目录执行）
pi install .
```

只想临时试用、不写入 Pi 设置时，把 `pi install` 换成 `pi -e`（同样适用于以上来源）：

```bash
pi -e npm:pi-native-accounts
```

在来源后加 `@<版本>` 可固定版本，例如 `pi install npm:pi-native-accounts@0.1.1`。

如果已安装其他注册 `openai-codex-<名称>` 的扩展，请先停用，避免 Provider 冲突。

### 添加账号
1. `/account-add work`：为当前会话注册一个账号入口。
2. `/login openai-codex-work`：通过 Pi 登录，注意在浏览器中选择对应账号。
3. `/model`：在默认 `openai-codex` 和 `openai-codex-work` 之间切换。

添加更多账号时换个名称即可。名称区分大小写，允许 1–48 个英文字母、数字、下划线或连字符，须以字母或数字开头，登录成功后才会持久保存。若限制了可见模型，请在 `/scoped-models` 中加入 `openai-codex-work/*`。别名会自动跟随 Pi 的 Codex 模型目录更新。

### 管理账号
- **把某个名称换成另一个账号**：先 `/logout` 选择该别名，再 `/login openai-codex-work`，确认浏览器登录的账号后执行 `/reload`，让别名绑定新身份。
- **移除登录**：先 `/logout` 选择该别名，再执行 `/reload` 从模型列表移除该入口。
- 卸载插件不会删除登录凭据。

## 账号校验

每次通过别名发起请求前，扩展都会重新读取 `auth.json`；只要模型不属于该别名、保存的 Codex OAuth 令牌与登录的 `accountId` 不一致或不是本次发送的令牌、账号身份与别名绑定不一致，就会阻止请求。

已登录别名在加载时绑定到其 `accountId` 及令牌中可用的用户 ID（`chatgpt_user_id`、`user_id` 或 `sub`），新别名在首次通过校验的请求时绑定。同身份的令牌刷新不受影响；换成另一身份，或加载时记录无效，会保持拦截。绑定仅在内存中，`/reload` 或重启后会按当前登录重新建立，因此 reload 前请先核对登录账号。

只有本扩展注册的别名会经过校验；使用内置 `openai-codex` 的请求不会被检查。

被阻止的请求不会切换账号：

| 提示 | 原因与处理 |
|---|---|
| `cannot confirm` | Provider 不对、登录缺失或无效，或修复登录后需要 `/reload` |
| `account changed` | 保存的登录与绑定身份不一致，核对账号后再 `/reload` |
| `token differs` | 请求令牌与 `auth.json` 不一致，尝试 `/reload` 并检查 `/model` |

## 功能边界与隐私

仅支持 Codex OAuth，不自动轮换账号、不查配额、不修改模型参数。登录、凭据存储、刷新和退出全部由 Pi 处理。扩展在本地读取 Pi 配置目录下的 `auth.json` 识别 OAuth Provider，并解码已保存 access token 的 payload 以核对账号和用户 ID，同时检查 `models.json` 避免与自定义 Provider 重名。扩展不校验令牌签名、不记录令牌内容、不自行写入凭据，也不连接额外服务。请勿公开个人 Pi 配置。

## 开发

可运行 `node --test test/accounts.test.mjs` 跑测试，或运行 `npm pack --dry-run` 检查打包内容。
