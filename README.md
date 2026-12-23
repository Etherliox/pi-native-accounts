# pi-native-accounts

[简体中文](README.zh-CN.md)

Use multiple OpenAI Codex accounts in Pi. One extra command, no separate account database, no background jobs, no extra runtime dependencies.

## Try locally

From the checkout, run `pi -e .` to try it once or `pi install .` to install it. Tested with Pi 1.11.0. Disable any other extension that registers `openai-codex-<name>` first.

1. `/account-add work` registers a provider for this session.
2. `/login openai-codex-work` signs in through Pi. Use the browser account you want for this label.
3. `/model` switches between `openai-codex` and `openai-codex-work`. If your model list is scoped, include `openai-codex-work/*` in `/scoped-models`.

Repeat with another label as needed. Labels are case-sensitive, 1–48 ASCII letters, digits, `_` or `-`, starting with a letter or digit. A label is not saved until login succeeds. Use `/logout` to remove a saved login, then `/reload` to remove its entry from the model list. Uninstalling the extension does not delete credentials.

## Scope and privacy

Codex OAuth only. No automatic account rotation, quota tracking or model tweaks. Pi handles browser login, credential storage, token refresh and logout. The extension reads the agent directory’s `auth.json` locally to discover OAuth provider IDs and checks `models.json` to avoid custom provider conflicts. It does not write credentials or contact a separate service. Keep your Pi configuration private.

## Development

To inspect release contents, run `npm pack --dry-run`.
