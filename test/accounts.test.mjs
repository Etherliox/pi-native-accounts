import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('Codex account aliases', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'pi-accounts-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const mocks = new Map([
    ['@earendil-works/pi-coding-agent', `export const getAgentDir = () => ${JSON.stringify(dir)}`],
    ['@earendil-works/pi-ai/providers/all', `
      export const calls = [];
      const dispatch = (...args) => calls.push(args);
      export const builtinProviders = () => [{
        id: 'openai-codex', auth: { oauth: {} },
        getModels: () => [{ id: 'chat', provider: 'openai-codex' }],
        getAllModels: () => ['chat', 'image'].map(id => ({ id, provider: 'openai-codex' })),
        stream: dispatch, streamSimple: dispatch,
      }];`],
  ]);
  const hooks = registerHooks({ resolve(name, ctx, next) {
    if (!mocks.has(name)) return next(name, ctx);
    return { shortCircuit: true, url: `data:text/javascript,${encodeURIComponent(mocks.get(name))}` };
  } });
  t.after(() => hooks.deregister());
  const { default: accounts } = await import('../index.ts');
  const { calls } = await import('@earendil-works/pi-ai/providers/all');
  const id = 'openai-codex-work';
  const token = account => `x.${Buffer.from(JSON.stringify({
    'https://api.openai.com/auth': { chatgpt_account_id: account },
  })).toString('base64url')}.y`;
  const save = access => writeFileSync(join(dir, 'auth.json'), JSON.stringify(access ? {
    [id]: { type: 'oauth', accountId: 'work', access },
  } : {}));
  save(token('work'));
  const providers = new Map();
  let command;
  accounts({
    registerProvider(p) { providers.set(p.id, p); },
    registerCommand(_, cmd) { command = cmd; },
  });
  const ctx = { modelRegistry: { getProvider: id => providers.get(id) }, ui: { notify() {} } };
  await t.test('account-add checks models.json again after startup', async () => {
    const file = join(dir, 'models.json');
    writeFileSync(file, JSON.stringify({ providers: { 'openai-codex-new': {} } }));
    await command.handler('new', ctx);
    assert.equal(providers.size, 1);
    writeFileSync(file, '{}');
    await command.handler('new', ctx);
    assert.equal(providers.size, 2);
  });
  await t.test('each alias preserves both model catalogs', () => {
    for (const [provider, p] of providers) {
      const chat = { id: 'chat', provider };
      assert.deepEqual(p.getModels(), [chat]);
      assert.deepEqual(p.getAllModels(), [chat, { id: 'image', provider }]);
    }
  });
  const provider = providers.get(id);
  for (const method of ['stream', 'streamSimple']) {
    const [model] = provider.getModels();
    const send = (apiKey, m = model) => provider[method](m, {}, { apiKey });
    const before = calls.length;
    save(token('work'));
    send(token('work'));
    assert.throws(() => send(token('work'), { provider: 'openai-codex' }), /Request blocked/);
    assert.throws(() => send(token('other')), /Request blocked/);
    assert.throws(() => send(undefined), /Request blocked/);
    for (const bad of [token('other'), 'x.invalid.y']) {
      save(bad);
      assert.throws(() => send(bad), /Request blocked/);
    }
    const refreshed = token('work') + '2';
    save(refreshed);
    assert.throws(() => send(token('work')), /Request blocked/);
    send(refreshed);
    save(null);
    assert.throws(() => send(refreshed), /Request blocked/);
    assert.equal(calls.length, before + 2);
  }
});
