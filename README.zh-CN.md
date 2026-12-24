# pi-native-accounts

[English](README.md)

让 Pi 同时登录多个 OpenAI Codex 账号。只增加一个命令，不建账号库，不启动后台任务，不引入额外运行时依赖。

## 本地试用

在项目目录运行 `pi -e .` 临时试用，或用 `pi install .` 安装。已在 Pi 1.11.0 测试。请先停用其他注册 `openai-codex-<名称>` 的扩展，以免冲突。

1. `/account-add work`：为当前会话注册一个账号入口。
2. `/login openai-codex-work`：通过 Pi 登录，注意在浏览器中选择对应账号。
3. `/model`：在默认 `openai-codex` 和 `openai-codex-work` 之间切换。若限制了可见模型，请在 `/scoped-models` 中加入 `openai-codex-work/*`。

添加更多账号时换个名称即可。名称区分大小写，允许 1–48 个英文字母、数字、下划线或连字符，须以字母或数字开头。登录成功后才会持久保存。移除账号时用 `/logout` 选择相应账号，再执行 `/reload` 更新模型列表。卸载插件不会删除登录凭据。

## 请求前账号检查

本插件注册的账号每次发送聊天请求前，都会重新读取 `auth.json`，检查模型的 Provider、实际请求令牌和令牌中的账号 ID 是否与该入口的登录记录一致。无法确认时阻止请求，不自动切换账号。其他进程刷新令牌后如遇拦截，请先 `/reload`，再用 `/model` 核对账号，必要时重新登录。

此检查不接管原生 `openai-codex`，也无法判断会话恢复后选中的账号是否符合你的意图。恢复旧会话时请先检查 `/model`。

## 功能边界与隐私

仅支持 Codex OAuth，不自动轮换账号、不查配额、不修改模型参数。登录、凭据存储、刷新和退出全部由 Pi 处理。扩展在本地读取 Pi 配置目录下的 `auth.json` 以识别已登录的账号，并检查 `models.json` 避免与自定义 Provider 重名。扩展不自行写入凭据，也不连接额外服务。请勿公开个人 Pi 配置。

## 开发

可运行 `npm pack --dry-run` 检查打包内容。
