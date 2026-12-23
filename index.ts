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

export default function accounts(pi: ExtensionAPI) {
  // Only discover names. Pi owns login, credential writes, refresh and logout.
  const custom = config('models.json').providers ?? {};
  const saved = Object.entries(config('auth.json'))
    .filter(([id, entry]) => id.startsWith(prefix) && valid.test(id.slice(prefix.length)) &&
      (entry as { type?: string } | null)?.type === 'oauth' && !Object.hasOwn(custom, id))
    .map(([id]) => id);

  let codex: ReturnType<typeof builtinProviders>[number] | undefined;
  function add(id: string) {
    codex ??= builtinProviders().find(p => p.id === 'openai-codex');
    if (!codex?.auth.oauth) throw new Error('This Pi version does not provide Codex OAuth.');
    const label = id.slice(prefix.length);
    const name = `OpenAI Codex · ${label}`;
    // Both catalogs must retain the alias, including on responses used to resume sessions.
    const models = codex.getModels().map(model => ({ ...model, provider: id }));
    pi.registerProvider({
      ...codex, id, name,
      auth: { oauth: { ...codex.auth.oauth, name } },
      getModels: () => models,
      getAllModels: () => models,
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
      if (ctx.modelRegistry.getProvider(id) || Object.hasOwn(custom, id) || Object.hasOwn(config('auth.json'), id)) {
        ctx.ui.notify(`${id} already exists. Choose another name or use /model.`, 'warning');
        return;
      }
      add(id);
      ctx.ui.notify(`Next: /login ${id} then select ${id} in /model.`, 'info');
    },
  });
}
