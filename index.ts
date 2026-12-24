import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { builtinProviders } from '@earendil-works/pi-ai/providers/all';
import { getAgentDir, type ExtensionAPI } from '@earendil-works/pi-coding-agent';

const prefix = 'openai-codex-';
const valid = /^[a-z0-9][a-z0-9_-]{0,47}$/i;

function config(file: string) {
  try {
    const data = JSON.parse(readFileSync(join(getAgentDir(), file), 'utf8'));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
  }
  throw new Error(`Cannot read ${file}. Check its format before adding accounts.`);
}

type Login = { type?: unknown; access?: unknown; accountId?: unknown };

function identity(saved: Login | undefined) {
  if (saved?.type !== 'oauth' || typeof saved.access !== 'string' ||
      typeof saved.accountId !== 'string' || !saved.accountId.trim()) return;
  const parts = saved.access.split('.');
  if (parts.length !== 3 || parts.some(part => !part)) return;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    const auth = payload?.['https://api.openai.com/auth'];
    if (auth?.chatgpt_account_id !== saved.accountId) return;
    // Different users can share a workspace account ID.
    const user = auth.chatgpt_user_id ?? auth.user_id ?? payload.sub;
    if (user !== undefined && (typeof user !== 'string' || !user.trim())) return;
    return { account: saved.accountId, user };
  } catch {
    // Never include token data or parser errors in diagnostics.
    return;
  }
}

export default function accounts(pi: ExtensionAPI) {
  // Pi owns login, credential writes, refresh and logout.
  const custom = config('models.json').providers ?? {};
  const saved = Object.entries<Login>(config('auth.json'))
    .filter(([id, entry]) => id.startsWith(prefix) && valid.test(id.slice(prefix.length)) &&
      entry?.type === 'oauth' && !Object.hasOwn(custom, id));

  let codex: ReturnType<typeof builtinProviders>[number] | undefined;
  function add(id: string, initial?: Login) {
    // Only new aliases (null) may bind on first use. Invalid logins stay blocked.
    let pinned = initial ? identity(initial) : null;
    function checkAccount(provider: string, token?: string) {
      const saved = config('auth.json')[id];
      const current = provider === id && identity(saved);
      if (!current || pinned === undefined || !token) {
        throw new Error(`Request blocked: cannot confirm the account for ${id}. Check /model, /login ${id} and /reload.`);
      }
      if (pinned && (current.account !== pinned.account || current.user !== pinned.user)) {
        throw new Error(`Request blocked: account changed for ${id}. Verify the login before /reload.`);
      }
      if (token !== saved.access) {
        throw new Error(`Request blocked: token differs from the saved login for ${id}. Try /reload and check API key overrides.`);
      }
      pinned ??= current;
    }

    codex ??= builtinProviders().find(p => p.id === 'openai-codex');
    if (!codex?.auth.oauth) throw new Error('This Pi version does not provide Codex OAuth.');
    const base = codex;
    const label = id.slice(prefix.length);
    const name = `OpenAI Codex · ${label}`;
    pi.registerProvider({
      ...codex, id, name,
      auth: { ...codex.auth, oauth: { ...codex.auth.oauth, name } },
      getModels: () => base.getModels().map(model => ({ ...model, provider: id })),
      getAllModels: () => (base.getAllModels?.() ?? base.getModels()).map(model => ({ ...model, provider: id })),
      stream(model, context, options) {
        checkAccount(model.provider, options?.apiKey);
        return base.stream(model, context, options);
      },
      streamSimple(model, context, options) {
        checkAccount(model.provider, options?.apiKey);
        return base.streamSimple(model, context, options);
      },
    });
  }
  saved.forEach(([id, entry]) => add(id, entry));

  pi.registerCommand('account-add', {
    description: 'Prepare a Codex account for /login, e.g. /account-add work',
    async handler(args, ctx) {
      const label = args.trim();
      if (!valid.test(label)) {
        ctx.ui.notify('Use /account-add work (1–48 letters, digits, _ or -, starting with a letter or digit).', 'warning');
        return;
      }
      const id = prefix + label;
      const currentProviders = config('models.json').providers ?? {};
      if (ctx.modelRegistry.getProvider(id) || Object.hasOwn(currentProviders, id) || Object.hasOwn(config('auth.json'), id)) {
        ctx.ui.notify(`${id} already exists. Choose another name or use /model.`, 'warning');
        return;
      }
      add(id);
      ctx.ui.notify(`Next: /login ${id} then select ${id} in /model.`, 'info');
    },
  });
}
