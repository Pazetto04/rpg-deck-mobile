const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const Renderer = require('react-test-renderer');
const { transformSync } = require('@babel/core');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
function component(file, mocks) {
  const code = transformSync(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'), { configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-react-jsx','@babel/plugin-transform-modules-commonjs'] }).code;
  const mod = { exports: {} };
  new Function('require','module','exports',code)((name) => name in mocks ? mocks[name] : require(name), mod,mod.exports);
  return mod.exports;
}
const { usePageRefresh } = component('components/usePageRefresh.js', { react: React });
async function harness(platform, work) {
  let tree, resolve, reject, calls = 0, account = { id: 'account-a' };
  const refreshNow = () => { calls++; return new Promise((yes,no) => { resolve = yes; reject = no; }); };
  const { Page } = component('components/ui.js', {
    react: React,
    'react-native': { Text: 'text', View: 'view', ScrollView: 'scroll', RefreshControl: 'refresh', Platform: { OS: platform }, Pressable: 'button', ActivityIndicator: 'spinner' },
    'react-native-safe-area-context': { SafeAreaView: 'safe-area' },
    '../state/DockGlassProvider': { useDockGlass: () => ({padding: 0}) },
    '../state/AuthProvider': { useAuth: () => ({ account, ready: true, welcomeReady: true }) },
    '../state/DeckProvider': { useDeck: () => ({ account, ready: true, writable: true, saved: true, refreshNow }) },
    '../state/ThemeProvider': { useTheme: () => ({ colors: { accent: '#abc', panel: '#123' }, s: {}, theme: { name: 'Default' } }) },
    './Icon': { Icon: () => null }, './CharacterSelector': { CharacterSelector: () => null }, './controls': { Card: 'card', Button: 'control' },
    './usePageRefresh': { usePageRefresh },
  });
  const screen = (pull = true) => React.createElement(Page, { pullToRefresh: pull, title: 'Test', subtitle: 'Test', showCharacterSelector: false, showSaveStatus: false });
  const original = console.error, errors = [];
  console.error = (...args) => { if (!String(args[0]).startsWith('react-test-renderer is deprecated')) errors.push(args.map(String).join(' ')); };
  try {
    await Renderer.act(async () => { tree = Renderer.create(screen()); });
    const trigger = async () => Renderer.act(async () => {
      if (platform === 'web') tree.root.findByType('button').props.onPress();
      else tree.root.findByType('scroll').props.refreshControl.props.onRefresh();
    });
    await work({ tree, trigger, count: () => calls, success: async (message = 'Dados e perfil atualizados.') => Renderer.act(async () => resolve({ kind: 'success', message })), fail: async () => Renderer.act(async () => reject(Error('Sem conexão'))), switchAccount: async () => { account = { id: 'account-b' }; await Renderer.act(async () => tree.update(screen())); }, disable: async () => Renderer.act(async () => tree.update(screen(false))) });
    assert.deepEqual(errors, []);
  } finally { if (tree) await Renderer.act(async () => tree.unmount()); console.error = original; }
}
test('native pull-to-refresh spins until completion, deduplicates pulls and shows brief feedback', async () => harness('ios', async ({ tree, trigger, count, success }) => {
  const refresh = () => tree.root.findByType('scroll').props.refreshControl.props;
  assert.equal(refresh().refreshing, false);
  assert.equal(tree.root.findByType('scroll').props.alwaysBounceVertical, true);
  await trigger(); await trigger(); assert.equal(count(), 1); assert.equal(refresh().refreshing, true);
  await success(); assert.equal(refresh().refreshing, false);
  assert.ok(tree.root.findAllByType('text').some((node) => node.children.includes('Dados e perfil atualizados.')));
}));
test('failed refresh clears the spinner, preserves retry and never shows another account stale result', async () => harness('android', async ({ tree, trigger, count, fail, success, switchAccount }) => {
  await trigger(); await fail();
  assert.equal(tree.root.findByType('scroll').props.refreshControl.props.refreshing, false);
  assert.ok(tree.root.findAllByType('text').some((node) => node.props.accessibilityRole === 'alert' && node.children.includes('Sem conexão')));
  await trigger(); assert.equal(count(), 2); await switchAccount(); await success('Old account result');
  assert.ok(tree.root.findAllByType('text').every((node) => !node.children.includes('Old account result')));
}));
test('web uses the same refresh action through an accessible icon; other pages have no refresh control', async () => harness('web', async ({ tree, trigger, success, disable }) => {
  assert.equal(tree.root.findByType('scroll').props.refreshControl, undefined);
  assert.equal(tree.root.findByType('button').props.accessibilityLabel, 'Atualizar dados');
  await trigger(); assert.equal(tree.root.findAllByType('spinner').length, 1); await success();
  await disable(); assert.equal(tree.root.findAllByType('button').length, 0);
}));
