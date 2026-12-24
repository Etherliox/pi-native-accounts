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
      export const catalog = { chat: ['chat'], all: ['chat', 'image'] };
      const dispatch = (...args) => calls.push(args);
      export const builtinProviders = () => [{
        id: 'openai-codex', auth: { oauth: {} },
        getModels: () => catalog.chat.map(id => ({ id, provider: 'openai-codex' })),
        getAllModels: () => catalog.all === null ? undefined : catalog.all.map(id => ({ id, provider: 'openai-codex' })),
        stream: dispatch, streamSimple: dispatch,
      }];`],
  ]);
  const hooks = registerHooks({ resolve(name, ctx, next) {
    if (!mocks.has(name)) return next(name, ctx);
    return { shortCircuit: true, url: `data:text/javascript,${encodeURIComponent(mocks.get(name))}` };
  } });
  t.after(() => hooks.deregister());
  const { default: accounts } = await import('../index.ts');
  const { calls, catalog } = await import('@earendil-works/pi-ai/providers/all');
  const id = 'openai-codex-work';
  const token = (account, user) => `x.${Buffer.from(JSON.stringify({
    'https://api.openai.com/auth': { chatgpt_account_id: account, chatgpt_user_id: user },
  })).toString('base64url')}.y`;
  const save = (access, accountId = 'work', alias = id) => writeFileSync(join(dir, 'auth.json'), JSON.stringify(access ? {
    [alias]: { type: 'oauth', accountId, access },
  } : {}));
  save(token('work'));
  const providers = new Map();
  let command;
  const load = () => accounts({
    registerProvider(p) { providers.set(p.id, p); },
    registerCommand(_, cmd) { command = cmd; },
  });
  load();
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
  await t.test('a complete login replacement before first use is blocked', () => {
    save(token('other'), 'other');
    assert.throws(() => provider.stream({ provider: id }, {}, { apiKey: token('other') }), /account changed/);
    assert.equal(calls.length, 0);
  });
  await t.test('new alias pins the first verified user across both stream methods', () => {
    const alias = 'openai-codex-new';
    const p = providers.get(alias);
    const [model] = p.getModels();
    const alice = token('work', 'alice');
    const bob = token('work', 'bob');
    save(bob, 'work', alias);
    assert.throws(() => p.stream(model, {}, { apiKey: alice }), /Request blocked/);
    save(alice, 'work', alias);
    p.stream(model, {}, { apiKey: alice });
    for (const apiKey of [bob, token('work')]) {
      save(apiKey, 'work', alias);
      assert.throws(() => p.streamSimple(model, {}, { apiKey }), /account changed/);
    }
    assert.equal(calls.length, 1);
  });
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
    assert.throws(() => send(token('work')), /token differs/);
    send(refreshed);
    save(null);
    assert.throws(() => send(refreshed), /Request blocked/);
    assert.equal(calls.length, before + 2);
  }
  await t.test('an invalid saved login cannot bind silently after repair', () => {
    save('invalid');
    load();
    save(token('work'));
    const send = () => providers.get(id).stream({ provider: id }, {}, { apiKey: token('work') });
    assert.throws(send, /cannot confirm/);
    load();
    assert.doesNotThrow(send);
  });
  await t.test('alias models follow base catalog updates', () => {
    const p = providers.get(id);
    catalog.chat.push('chat-2');
    catalog.all.push('image-2');
    assert.deepEqual(p.getModels(), [
      { id: 'chat', provider: id },
      { id: 'chat-2', provider: id },
    ]);
    assert.deepEqual(p.getAllModels(), [
      { id: 'chat', provider: id },
      { id: 'image', provider: id },
      { id: 'image-2', provider: id },
    ]);
    assert.notEqual(p.getModels(), p.getModels());
  });
  await t.test('getAllModels falls back to getModels when base returns undefined', () => {
    const p = providers.get(id);
    const saved = catalog.all;
    catalog.all = null;
    try {
      assert.deepEqual(p.getAllModels(), p.getModels());
    } finally {
      catalog.all = saved;
    }
  });
});
