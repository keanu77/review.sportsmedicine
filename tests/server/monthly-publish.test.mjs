import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateBundle } from '../../scripts/monthly-bundle.mjs';

const sha = 'a'.repeat(40);
const pkg = { name: 'test', version: '1.0.0', dependencies: { react: '^18.3.1' } };
const lock = { name: 'test', version: '1.0.0', lockfileVersion: 3, packages: { '': pkg,
  'node_modules/react': { version: '18.3.1', resolved: 'https://registry.npmjs.org/react/-/react-18.3.1.tgz', integrity: 'sha512-' + Buffer.alloc(64).toString('base64') } } };
const bundle = () => ({ base: sha, mode: 'maintenance', files: { 'package-lock.json': JSON.stringify(lock), 'docs/maintenance/2026-09-maintenance.md': '# Report\n' } });
test('monthly publisher rejects code, traversal, wrong mode/base, malformed and oversized content', () => {
  assert.equal(validateBundle(bundle(), { base: sha, mode: 'maintenance', pkg }).length, 2);
  for (const name of ['package.json', '.github/workflows/sync-data.yml', '../secret', 'docs/maintenance/../../scripts/a.mjs', 'docs/maintenance/a.md']) {
    assert.throws(() => validateBundle({ ...bundle(), files: { [name]: 'bad' } }, { base: sha, mode: 'maintenance', pkg }));
  }
  for (const patch of [{ base: 'b'.repeat(40) }, { mode: 'sync' }, { files: { 'package-lock.json': '{}' } },
    { files: { 'docs/maintenance/2026-09-maintenance.md': 'x'.repeat(100001) } }]) {
    assert.throws(() => validateBundle({ ...bundle(), ...patch }, { base: sha, mode: 'maintenance', pkg }));
  }
});
test('day-2 maintenance and day-1 sync reports live in separate files', () => {
  assert.throws(() => validateBundle({ ...bundle(), files: { 'docs/maintenance/2026-09.md': '# overwrite sync report\n' } }, { base: sha, mode: 'maintenance', pkg }));
  assert.throws(() => validateBundle({ base: sha, mode: 'sync', files: { 'docs/maintenance/2026-09-maintenance.md': '# x\n' } }, { base: sha, mode: 'sync', pkg }));
  assert.equal(validateBundle({ base: sha, mode: 'sync', files: { 'docs/maintenance/2026-09.md': '# sync\n' } }, { base: sha, mode: 'sync', pkg }).length, 1);
});
test('dependency artifact cannot change root scripts or install from attacker URLs/local paths', () => {
  for (const edit of [l => { l.packages[''].scripts = { postinstall: 'malicious' }; },
    l => { l.packages[''].dependencies.react = '*'; },
    l => { l.packages['node_modules/react'].resolved = 'https://registry.npmjs.org.evil.test/x'; },
    l => { l.packages['node_modules/react'].resolved = 'file:../private'; },
    l => { l.packages['node_modules/react'].integrity = ''; },
    l => { l.packages['../.github/workflows/pwn'] = l.packages['node_modules/react']; }]) {
    const next = structuredClone(lock); edit(next);
    assert.throws(() => validateBundle({ ...bundle(), files: { 'package-lock.json': JSON.stringify(next) } }, { base: sha, mode: 'maintenance', pkg }));
  }
});

const actualJson = name => JSON.parse(readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8'));
const actualPkg = actualJson('package.json');
const actualLock = actualJson('package-lock.json');
const syncFiles = Object.fromEntries(['reviews-index.json', 'new-items.json', 'bibliography.json'].map(name =>
  [`public/data/${name}`, JSON.stringify(actualJson(`public/data/${name}`))]));
syncFiles['public/feed.xml'] = readFileSync(new URL('../../public/feed.xml', import.meta.url), 'utf8');
const syncBundle = files => ({ base: sha, mode: 'sync', files });
const checkSync = files => validateBundle(syncBundle(files), { base: sha, mode: 'sync', pkg: actualPkg });
const checkLock = (value, manifest = actualPkg) => validateBundle({ base: sha, mode: 'maintenance', files: { 'package-lock.json': JSON.stringify(value) } },
  { base: sha, mode: 'maintenance', pkg: manifest });

test('publisher accepts the real dependency graph and all current public data', () => {
  assert.equal(checkLock(actualLock).length, 1);
  assert.equal(checkSync(syncFiles).length, 4);
});

test('lock metadata cannot carry lifecycle code, hidden install sources or bin escapes', () => {
  for (const [label, edit] of [
    ['transitive lifecycle', l => { l.packages['node_modules/react'].scripts = { postinstall: 'echo injected' }; }],
    ['top-level code', l => { l.scripts = { postinstall: 'echo injected' }; }],
    ['nested unexpected metadata', l => { l.packages['node_modules/react'].funding = { url: 'https://example.org', scripts: {} }; }],
    ['install configuration', l => { l.packages['node_modules/react'].installConfig = { hoistingLimits: 'none' }; }],
    ['nested shrinkwrap', l => { l.packages['node_modules/react'].hasShrinkwrap = true; }],
    ['bin traversal', l => { l.packages['node_modules/react'].bin = { react: '../../scripts/monthly-bundle.mjs' }; }],
    ['absolute bin', l => { l.packages['node_modules/react'].bin = { react: '/tmp/executable' }; }],
    ['windows bin', l => { l.packages['node_modules/react'].bin = { react: '..\\executable' }; }],
    ['bin command traversal', l => { l.packages['node_modules/react'].bin = { '../git': 'index.js' }; }],
    ['non-registry dependency', l => { l.packages['node_modules/react'].dependencies = { payload: 'file:../../scripts' }; }],
    ['prototype key', l => { l.packages['node_modules/react'].engines = JSON.parse('{"__proto__":"bad"}'); }],
    ['bundled traversal', l => { l.packages['node_modules/react'].bundleDependencies = ['../../scripts']; }],
    ['bundled object', l => { l.packages['node_modules/react'].bundleDependencies = { scripts: 'payload' }; }],
    ['wrong metadata types', l => { l.packages['node_modules/react'].hasInstallScript = 'yes'; }],
  ]) {
    const next = structuredClone(actualLock); edit(next);
    assert.throws(() => checkLock(next), undefined, label);
  }
});

test('registry tarballs must match package location, name and version', () => {
  for (const [label, edit] of [
    ['different package', p => { p.resolved = 'https://registry.npmjs.org/attacker-payload/-/attacker-payload-18.3.1.tgz'; }],
    ['different version', p => { p.resolved = 'https://registry.npmjs.org/react/-/react-18.2.0.tgz'; }],
    ['different name metadata', p => { p.name = 'attacker-payload'; }],
    ['noncanonical path', p => { p.resolved = 'https://registry.npmjs.org/other/../react/-/react-18.3.1.tgz'; }],
    ['encoded traversal', p => { p.resolved = 'https://registry.npmjs.org/react/%2e%2e/react/-/react-18.3.1.tgz'; }],
    ['query', p => { p.resolved += '?redirect=elsewhere'; }],
  ]) {
    const next = structuredClone(actualLock); edit(next.packages['node_modules/react']);
    assert.throws(() => checkLock(next), undefined, label);
  }
  const encoded = structuredClone(actualLock);
  const scoped = Object.keys(encoded.packages).find(name => name.startsWith('node_modules/@'));
  encoded.packages[scoped].resolved = encoded.packages[scoped].resolved.replace('@', '%40').replace(/(%40[^/]+)\//, '$1%2F');
  assert.doesNotThrow(() => checkLock(encoded));
});

test('bundled dependencies omit registry tarballs only inside a verified bundler subtree', () => {
  const digest = 'sha512-' + Buffer.alloc(64).toString('base64');
  const validBundledLock = () => {
    const next = structuredClone(lock);
    next.packages['node_modules/host'] = {
      version: '1.2.3',
      resolved: 'https://registry.npmjs.org/host/-/host-1.2.3.tgz',
      integrity: digest,
      bundleDependencies: ['@scope/bundled'],
      dependencies: { '@scope/bundled': '^1.0.0' },
    };
    next.packages['node_modules/host/node_modules/@scope/bundled'] = {
      version: '1.0.0',
      inBundle: true,
      license: 'MIT',
      dependencies: { 'hoisted-sub': '^1.0.0', 'nested-sub': '^2.0.0', 'registry-sub': '^1.0.0' },
    };
    next.packages['node_modules/host/node_modules/hoisted-sub'] = {
      version: '1.0.0',
      inBundle: true,
    };
    next.packages['node_modules/host/node_modules/transitive-hoisted'] = {
      version: '1.0.0',
      inBundle: true,
    };
    next.packages['node_modules/host/node_modules/@scope/bundled/node_modules/nested-sub'] = {
      version: '2.0.0',
      inBundle: true,
      dependencies: { 'nested-dep': '^1.0.0', 'transitive-hoisted': '^1.0.0' },
      bundleDependencies: ['deep-bundled'],
    };
    next.packages['node_modules/host/node_modules/@scope/bundled/node_modules/nested-sub/node_modules/nested-dep'] = {
      version: '1.0.0',
      inBundle: true,
    };
    next.packages['node_modules/host/node_modules/@scope/bundled/node_modules/nested-sub/node_modules/deep-bundled'] = {
      version: '1.0.0',
      inBundle: true,
    };
    next.packages['node_modules/host/node_modules/@scope/bundled/node_modules/registry-sub'] = {
      version: '1.0.0',
      resolved: 'https://registry.npmjs.org/registry-sub/-/registry-sub-1.0.0.tgz',
      integrity: digest,
      bundleDependencies: ['sub-bundled'],
    };
    next.packages['node_modules/host/node_modules/@scope/bundled/node_modules/registry-sub/node_modules/sub-bundled'] = {
      version: '1.0.0',
      inBundle: true,
    };
    return next;
  };

  assert.doesNotThrow(() => checkLock(validBundledLock(), pkg));
  const reordered = validBundledLock();
  reordered.packages = Object.fromEntries(Object.entries(reordered.packages).reverse());
  assert.doesNotThrow(() => checkLock(reordered, pkg));

  for (const [label, edit] of [
    ['top-level forged inBundle', l => {
      l.packages['node_modules/react'] = { version: '18.3.1', inBundle: true };
    }],
    ['extra top-level forged inBundle', l => {
      l.packages['node_modules/forged'] = { version: '1.0.0', inBundle: true };
    }],
    ['missing bundleDependencies on parent', l => {
      delete l.packages['node_modules/host'].bundleDependencies;
    }],
    ['empty bundleDependencies on parent', l => {
      l.packages['node_modules/host'].bundleDependencies = [];
    }],
    ['undeclared sibling inBundle under bundler', l => {
      l.packages['node_modules/host/node_modules/undeclared'] = { version: '1.0.0', inBundle: true };
    }],
    ['undeclared nested inBundle under bundled child', l => {
      l.packages['node_modules/host/node_modules/@scope/bundled/node_modules/undeclared'] = { version: '1.0.0', inBundle: true };
    }],
    ['unbundled registry child cannot pass parent bundle trust to undeclared children', l => {
      l.packages['node_modules/host/node_modules/@scope/bundled/node_modules/registry-sub/node_modules/sneaky'] = { version: '1.0.0', inBundle: true };
    }],
    ['nested bundler dependency cannot escape above its own bundler boundary', l => {
      l.packages['node_modules/host/node_modules/@scope/bundled/node_modules/registry-sub/node_modules/sub-bundled'].dependencies = { escaped: '^1.0.0' };
      l.packages['node_modules/react/node_modules/escaped'] = { version: '1.0.0', inBundle: true };
    }],
    ['inBundle entry with integrity but missing resolved', l => {
      l.packages['node_modules/host/node_modules/hoisted-sub'].integrity = digest;
    }],
    ['shadowed registry dependency prevents fake hoisted inBundle of same name', l => {
      l.packages['node_modules/host/node_modules/registry-sub'] = { version: '1.0.0', inBundle: true };
    }],
    ['inBundle false', l => {
      l.packages['node_modules/host/node_modules/hoisted-sub'].inBundle = false;
    }],
    ['inBundle false even with resolved and integrity', l => {
      l.packages['node_modules/react'].inBundle = false;
    }],
    ['inBundle string true', l => {
      l.packages['node_modules/host/node_modules/hoisted-sub'].inBundle = 'true';
    }],
    ['inBundle number 1', l => {
      l.packages['node_modules/host/node_modules/hoisted-sub'].inBundle = 1;
    }],
    ['inBundle null', l => {
      l.packages['node_modules/host/node_modules/hoisted-sub'].inBundle = null;
    }],
    ['bundler missing resolved', l => {
      delete l.packages['node_modules/host'].resolved;
    }],
    ['bundler non-registry resolved', l => {
      l.packages['node_modules/host'].resolved = 'https://evil.example/host/-/host-1.2.3.tgz';
    }],
    ['bundler missing integrity', l => {
      delete l.packages['node_modules/host'].integrity;
    }],
    ['bundler weak integrity', l => {
      l.packages['node_modules/host'].integrity = 'sha256-' + Buffer.alloc(32).toString('base64');
    }],
    ['unverified nested parent forging inBundle and bundleDependencies', l => {
      l.packages['node_modules/react/node_modules/unverified'] = { version: '1.0.0', inBundle: true, bundleDependencies: ['leaf'] };
      l.packages['node_modules/react/node_modules/unverified/node_modules/leaf'] = { version: '1.0.0', inBundle: true };
    }],
    ['missing bundler parent entry', l => {
      delete l.packages['node_modules/host'];
    }],
    ['top-level normal package missing integrity', l => {
      delete l.packages['node_modules/react'].integrity;
    }],
    ['top-level normal package missing resolved', l => {
      delete l.packages['node_modules/react'].resolved;
    }],
    ['nested normal package inside bundler subtree missing integrity', l => {
      delete l.packages['node_modules/host/node_modules/@scope/bundled'].inBundle;
      l.packages['node_modules/host/node_modules/@scope/bundled'].resolved = 'https://registry.npmjs.org/@scope/bundled/-/bundled-1.0.0.tgz';
    }],
    ['nested normal package inside bundler subtree missing resolved', l => {
      delete l.packages['node_modules/host/node_modules/@scope/bundled'].inBundle;
      l.packages['node_modules/host/node_modules/@scope/bundled'].integrity = digest;
    }],
    ['inBundle entry smuggling attacker resolved URL', l => {
      l.packages['node_modules/host/node_modules/hoisted-sub'].resolved = 'https://evil.example/hoisted-sub-1.0.0.tgz';
    }],
    ['inBundle entry smuggling lifecycle script', l => {
      l.packages['node_modules/host/node_modules/hoisted-sub'].scripts = { postinstall: 'echo bad' };
    }],
    ['inBundle entry smuggling bin traversal', l => {
      l.packages['node_modules/host/node_modules/hoisted-sub'].bin = { sub: '../../scripts/monthly-bundle.mjs' };
    }],
  ]) {
    const next = validBundledLock(); edit(next);
    assert.throws(() => checkLock(next, pkg), undefined, label);
  }
});

test('all declared direct dependencies must remain present within their compatible caret ranges', () => {
  for (const [label, edit] of [
    ['empty graph', l => { l.packages = { '': l.packages[''] }; }],
    ['missing development dependency', l => { delete l.packages['node_modules/vite']; }],
    ['major upgrade', l => { const p = l.packages['node_modules/react']; p.version = '19.0.0'; p.resolved = 'https://registry.npmjs.org/react/-/react-19.0.0.tgz'; }],
    ['downgrade', l => { const p = l.packages['node_modules/react']; p.version = '18.3.0'; p.resolved = 'https://registry.npmjs.org/react/-/react-18.3.0.tgz'; }],
    ['prerelease', l => { const p = l.packages['node_modules/react']; p.version = '18.4.0-next.0'; p.resolved = 'https://registry.npmjs.org/react/-/react-18.4.0-next.0.tgz'; }],
  ]) {
    const next = structuredClone(actualLock); edit(next);
    assert.throws(() => checkLock(next), undefined, label);
  }
  for (const [range, version, accepted] of [['^18.3.1', '18.4.0', true], ['^0.8.3', '0.8.4', true], ['^0.8.3', '0.9.0', false],
    ['^0.0.3', '0.0.3', true], ['^0.0.3', '0.0.4', false]]) {
    const manifest = { ...pkg, dependencies: { react: range } };
    const next = structuredClone(lock); next.packages[''] = manifest;
    Object.assign(next.packages['node_modules/react'], { version, resolved: `https://registry.npmjs.org/react/-/react-${version}.tgz` });
    if (accepted) assert.doesNotThrow(() => checkLock(next, manifest));
    else assert.throws(() => checkLock(next, manifest));
  }
});

test('bibliography rejects null records and all malformed fields consumed by the frontend', () => {
  for (const [label, edit] of [
    ['null record', d => { d.records = [null]; }],
    ['title', d => { d.records[0].title = {}; }],
    ['authors', d => { d.records[0].authors = [null]; }],
    ['year', d => { d.records[0].year = '2026'; }],
    ['source', d => { d.records[0].source = 'Unverified'; }],
    ['source URL', d => { d.records[0].sourceUrl = 'javascript:alert(1)'; }],
    ['timestamp', d => { d.records[0].verifiedAt = '2026-02-30T00:00:00.000Z'; }],
    ['match method', d => { d.records[0].matchMethod = 'guessed'; }],
    ['optional identifier', d => { d.records[0].doi = {}; }],
    ['unresolved record', d => { d.unresolved = [null]; }],
  ]) {
    const data = actualJson('public/data/bibliography.json'); edit(data);
    assert.throws(() => checkSync({ 'public/data/bibliography.json': JSON.stringify(data) }), undefined, label);
  }
});

test('review and new-item records reject malformed optional fields and unsafe links', () => {
  for (const name of ['reviews-index.json', 'new-items.json']) {
    for (const [field, value] of [['tldr', {}], ['authors', [null]], ['freeUrl', 'javascript:alert(1)'], ['doi', 42],
      ['impactFactor', '12'], ['diseases', {}], ['identityAliases', [null]], ['bibliography', { title: 'incomplete' }], ['firstPublicationDate', '2026-02-30']]) {
      const data = actualJson(`public/data/${name}`); data.items[0][field] = value;
      assert.throws(() => checkSync({ [`public/data/${name}`]: JSON.stringify(data) }), undefined, `${name}: ${field}`);
    }
  }
  const data = actualJson('public/data/new-items.json'); data.count++;
  assert.throws(() => checkSync({ 'public/data/new-items.json': JSON.stringify(data) }));
});

test('feed must equal trusted regeneration from validated new items', () => {
  for (const content of ['<?xml', '<?xml version="1.0"?><!DOCTYPE feed><feed/>', syncFiles['public/feed.xml'].replace('<title>', '<title>tampered')]) {
    assert.throws(() => checkSync({ ...syncFiles, 'public/feed.xml': content }));
  }
  assert.throws(() => checkSync({ 'public/feed.xml': syncFiles['public/feed.xml'] }));
  const generated = checkSync({ 'public/data/new-items.json': syncFiles['public/data/new-items.json'] });
  assert.equal(generated.find(([name]) => name === 'public/feed.xml')[1], syncFiles['public/feed.xml']);
  assert.equal(validateBundle(syncBundle({ 'public/feed.xml': syncFiles['public/feed.xml'] }),
    { base: sha, mode: 'sync', pkg: actualPkg, newItems: actualJson('public/data/new-items.json') }).length, 1);
});

test('publisher preserves bounded namespaced source references from the next upstream index', () => {
  const next = actualJson('public/data/reviews-index.json');
  const refs = [{ namespace: 'rss-kb', id: 'cmkwq373x001bzr017y89zf0z' }, { namespace: 'ethanai', id: '13271' }];
  next.items[0].sourceRefs = refs;
  const entries = checkSync({ 'public/data/reviews-index.json': JSON.stringify(next) });
  assert.deepEqual(JSON.parse(entries[0][1]).items[0].sourceRefs, refs);
  next.items[0].sourceRefs = [];
  assert.doesNotThrow(() => checkSync({ 'public/data/reviews-index.json': JSON.stringify(next) }));
});

test('publisher refuses malformed, duplicate, excessive or unknown source references', () => {
  const rss = { namespace: 'rss-kb', id: 'cmkwq373x001bzr017y89zf0z' };
  for (const refs of [null, {}, 'rss-kb:123', [{ ...rss, id: 123 }], [{ ...rss, id: '13271' }],
    [{ namespace: 'ethanai', id: '0' }], [{ namespace: 'ethanai', id: '13271\n' }],
    [{ ...rss, namespace: 'private-db' }], [{ ...rss, summary: 'PRIVATE' }], [{ id: rss.id }],
    [rss, rss], Array(101).fill(rss), [{ ...rss, id: rss.id+'x' }]]) {
    const next = actualJson('public/data/reviews-index.json'); next.items[0].sourceRefs = refs;
    assert.throws(() => checkSync({ 'public/data/reviews-index.json': JSON.stringify(next) }));
  }
});
