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

// Check the final request options after Pi applies OAuth refresh and any key overrides.
function checkAccount(id: string, provider: string, token?: string) {
  const saved = config('auth.json')[id];
  if (provider === id && saved?.type === 'oauth' && token && token === saved.access &&
      typeof saved.accountId === 'string' && saved.accountId) {
    const parts = token.split('.');
    if (parts.length === 3) {
      try {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
        if (payload?.['https://api.openai.com/auth']?.chatgpt_account_id === saved.accountId) return;
      } catch {
        // Never include token data or parser errors in diagnostics.
      }
    }
  }
  throw new Error(`Request blocked: cannot confirm the account for ${id}. Check /model and /login ${id}.`);
}

export default function accounts(pi: ExtensionAPI) {
  // Pi owns login, credential writes, refresh and logout.
  const custom = config('models.json').providers ?? {};
  const saved = Object.entries(config('auth.json'))
    .filter(([id, entry]) => id.startsWith(prefix) && valid.test(id.slice(prefix.length)) &&
      (entry as { type?: string } | null)?.type === 'oauth' && !Object.hasOwn(custom, id))
    .map(([id]) => id);

  let codex: ReturnType<typeof builtinProviders>[number] | undefined;
  function add(id: string) {
    codex ??= builtinProviders().find(p => p.id === 'openai-codex');
    if (!codex?.auth.oauth) throw new Error('This Pi version does not provide Codex OAuth.');
    const base = codex;
    const label = id.slice(prefix.length);
    const name = `OpenAI Codex · ${label}`;
    // Keep the alias in both catalogs without dropping non-chat models.
    const models = base.getModels().map(model => ({ ...model, provider: id }));
    const allModels = base.getAllModels?.().map(model => ({ ...model, provider: id })) ?? models;
    pi.registerProvider({
      ...codex, id, name,
      auth: { oauth: { ...codex.auth.oauth, name } },
      getModels: () => models,
      getAllModels: () => allModels,
      stream(model, context, options) {
        checkAccount(id, model.provider, options?.apiKey);
        return base.stream(model, context, options);
      },
      streamSimple(model, context, options) {
        checkAccount(id, model.provider, options?.apiKey);
        return base.streamSimple(model, context, options);
      },
    });
  }
  saved.forEach(add);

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
