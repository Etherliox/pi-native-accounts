# pi-native-accounts

[简体中文](README.zh-CN.md)

Use multiple OpenAI Codex accounts in Pi. One extra command, no separate account database, no background jobs, no extra runtime dependencies.

## Usage

### Install

Install Pi first (tested with Pi 1.11.0), then install this extension:

```bash
# From npm (recommended)
pi install npm:pi-native-accounts

# From GitHub
pi install git:github.com/EtherLiox/pi-native-accounts

# From a local checkout (run in the repository root)
pi install .
```

To try it for one Pi run without saving it to settings, use `pi -e` with any source instead of `pi install`:

```bash
pi -e npm:pi-native-accounts
```

Append `@<version>` to pin a version, e.g. `pi install npm:pi-native-accounts@0.1.1`.

Disable any other extension that registers `openai-codex-<name>` first to avoid provider conflicts.

### Add an account
1. `/account-add work` registers a provider for this session.
2. `/login openai-codex-work` signs in through Pi. Use the browser account you want for this label.
3. `/model` switches between `openai-codex` and `openai-codex-work`.

Repeat with another label as needed. Labels are case-sensitive, 1–48 ASCII letters, digits, `_` or `-`, starting with a letter or digit. A label is not saved until login succeeds. If your model list is scoped, include `openai-codex-work/*` in `/scoped-models`. Aliases follow Pi’s Codex model catalog automatically.

### Manage accounts
- **Move a label to another account**: run `/logout`, choose the alias, run `/login openai-codex-work`, verify the browser account, then `/reload` so the alias pins the new identity.
- **Remove a login**: run `/logout`, choose the alias, then `/reload` to remove its entry from the model list.
- Uninstalling the extension does not delete credentials.

## Account checks

Before each request through an alias, the extension rereads `auth.json` and blocks unless the model belongs to this alias, the saved Codex OAuth token matches the login’s `accountId` and is the token being sent, and the identity matches the alias pin.

Saved aliases are pinned at load to their `accountId` and, when present, the token’s user ID (`chatgpt_user_id`, `user_id` or `sub`); new aliases pin on the first verified request. Same-identity token refreshes are allowed. A different identity, or an invalid login at load time, stays blocked. Pins are in memory only and rebuild from the current login on `/reload` or restart, so check which account is logged in before reloading.

Only aliases registered by this extension are verified; requests through the built-in `openai-codex` provider are not checked.

Blocked requests never switch accounts:

| Message | Cause and action |
|---|---|
| `cannot confirm` | Wrong provider, missing/invalid login, or `/reload` needed after fixing it |
| `account changed` | Saved login differs from the pinned identity; verify the account before `/reload` |
| `token differs` | Request token does not match `auth.json`; try `/reload` and check `/model` |

## Scope and privacy

Codex OAuth only. No automatic account rotation, quota tracking or model tweaks. Pi handles browser login, credential storage, token refresh and logout. The extension reads the agent directory’s `auth.json` locally to discover OAuth provider IDs, decodes the saved access token’s payload locally to compare account and user IDs, and checks `models.json` to avoid custom provider conflicts. It does not verify token signatures, log token contents, write credentials, or contact a separate service. Keep your Pi configuration private.

## Development

Run `node --test test/accounts.test.mjs` to run the tests, or `npm pack --dry-run` to inspect release contents.
