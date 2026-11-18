const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const Renderer = require('react-test-renderer');
const { transformSync } = require('@babel/core');
const load = require('./helpers/loadLib.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const host = (name) => (props) => React.createElement(name, props, props.children);
function component(file, mocks) {
  const code = transformSync(fs.readFileSync(path.join(__dirname, '../src', file), 'utf8'), { configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'] }).code;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', code)((name) => name in mocks ? mocks[name] : require(name), mod, mod.exports);
  return mod.exports;
}
async function checked(work) {
  const original = console.error, errors = [];
  console.error = (...args) => { if (!String(args[0]).startsWith('react-test-renderer is deprecated')) errors.push(args.map(String).join(' ')); };
  try { await work(); assert.deepEqual(errors, []); } finally { console.error = original; }
}
test('the nine saved theme IDs use the requested font families and corner treatments', async () => {
  const { themes } = await load('themes');
  const requested = { default: ['Cormorant','suaves'], infernal: ['Cinzel','em lâmina'], blood: ['Cinzel','retos'], divine: ['Cinzel','amplos'], ocean: ['Cormorant','de maré'], woods: ['IM Fell','de folha'], vacum: ['Space Grotesk','orbitais'], frost: ['Space Grotesk','chanfrados'], parchment: ['IM Fell','de papel'] };
  for (const theme of themes) {
    assert.deepEqual([theme.fontName, theme.cornerName], requested[theme.id]);
    assert.equal(theme.corners.length, 4);
    assert.ok(theme.corners.every((n) => Number.isFinite(n) && n >= 0));
  }
  const source = fs.readFileSync(path.join(__dirname, '../src/lib/themeFonts.js'), 'utf8');
  for (const [, relative] of source.matchAll(/from "([^"]+\.ttf)"/g)) {
    const font = fs.readFileSync(path.resolve(__dirname, '../src/lib', relative));
    assert.equal(font.subarray(0,4).toString('hex'), '00010000');
    assert.ok(font.length > 10000);
  }
  for (const family of ['cormorant','cinzel','imfelldwpica','spacegrotesk']) assert.match(fs.readFileSync(path.join(__dirname, '../assets/fonts/licenses', `${family}-OFL.txt`), 'utf8'), /SIL OPEN FONT LICENSE/);
});
test('theme outlines stay bounded at mobile sizes and preserve cut versus curved corners', async () => {
  const { themes } = await load('themes'), { surfacePath } = await load('themeGeometry');
  for (const theme of themes) for (const [width, height] of [[360,220],[120,100],[48,46],[1,1]]) {
    const result = surfacePath(width, height, theme, 5);
    assert.doesNotMatch(result, /NaN|Infinity/);
    const coordinates = result.match(/-?\d+(?:\.\d+)?/g).map(Number);
    assert.ok(coordinates.every((n) => n >= 0 && n <= Math.max(width,height)));
    assert.equal(result.includes('Q'), !['blade','bevel'].includes(theme.shape));
  }
});
test('resource pips represent exact small resources and bound large custom resource rendering', async () => {
  const { resourcePipState } = await load('themeGeometry');
  assert.deepEqual(resourcePipState(8,10), { count: 10, filled: 8 });
  assert.deepEqual(resourcePipState(0,10), { count: 10, filled: 0 });
  assert.deepEqual(resourcePipState(99999,99999), { count: 20, filled: 20 });
  assert.deepEqual(resourcePipState(50000,99999), { count: 20, filled: 10 });
});
test('repeated surface layout events settle without a render loop and reflow only on size changes', async () => checked(async () => {
  const { resolveTheme } = await load('themes'), geometry = await load('themeGeometry');
  const { SurfaceBackdrop } = component('components/SurfaceBackdrop.js', {
    react: React, 'react-native': { View: 'view', StyleSheet: { absoluteFill: {} } },
    'react-native-svg': { __esModule: true, default: host('svg'), Path: host('path') },
    '../state/ThemeProvider': { useTheme: () => ({ theme: resolveTheme('frost') }) }, '../lib/themeGeometry': geometry,
  });
  let tree;
  try {
    await Renderer.act(async () => { tree = Renderer.create(React.createElement(SurfaceBackdrop, { variant: 'hero' })); });
    const measure = async (width,height) => Renderer.act(async () => tree.root.findByType('view').props.onLayout({ nativeEvent: { layout: { width,height } } }));
    await measure(320,180);
    const first = tree.root.findAllByType('path')[0].props.d;
    for (let i=0; i<25; i++) await measure(320,180);
    assert.equal(tree.root.findAllByType('path')[0].props.d, first);
    assert.equal(tree.root.findAllByType('path').length, 2);
    await measure(300,220);
    assert.notEqual(tree.root.findAllByType('path')[0].props.d, first);
  } finally { if (tree) await Renderer.act(async () => tree.unmount()); }
}));
test('quick-roll silhouettes write only the selected character history and retain its 50-entry cap', async () => checked(async () => {
  const { resolveTheme } = await load('themes'), geometry = await load('themeGeometry');
  const Context = React.createContext(null);
  let latest, tree;
  const { QuickRollCard } = component('components/DeckVisuals.js', {
    react: React, 'react-native': { Pressable: 'button', Text: 'text', View: 'view' },
    'react-native-svg': { __esModule: true, default: host('svg'), Path: host('path') },
    '../state/ThemeProvider': { useTheme: () => ({ colors: resolveTheme('default').colors, s: {} }) },
    '../state/DeckProvider': { useDeck: () => React.useContext(Context) },
    '../lib/themeGeometry': geometry,
    '../lib/game': { rollDice: (expression) => ({ id: 'new-roll', expression, total: 17 }) },
    './controls': { Card: host('card') },
  });
  function Sheet() {
    const [data,setData] = React.useState({ id: 'hero', resources: [{ current: 8, max: 10 }], history: Array.from({ length: 50 }, (_, i) => ({ id: String(i), expression: '1d6', total: 4 })) });
    React.useEffect(() => { latest = data; }, [data]);
    return React.createElement(Context.Provider, { value: { data, update: setData } }, React.createElement(QuickRollCard));
  }
  try {
    await Renderer.act(async () => { tree = Renderer.create(React.createElement(Sheet)); });
    await Renderer.act(async () => tree.root.findAllByType('button').find((node) => node.props.accessibilityLabel === 'Rolar d20').props.onPress());
    assert.equal(latest.history.length, 50);
    assert.deepEqual(latest.history[0], { id: 'new-roll', expression: '1d20', total: 17 });
    assert.deepEqual(latest.resources, [{ current: 8, max: 10 }]);
    assert.equal(latest.id, 'hero');
  } finally { if (tree) await Renderer.act(async () => tree.unmount()); }
}));
test('font readiness gates startup once and theme changes preserve mounted app state', async () => checked(async () => {
  const themeModel = await load('themes'), geometry = await load('themeGeometry');
  const { createStyles } = component('components/themeStyles.js', { 'react-native': { StyleSheet: { create: (styles) => styles } }, '../lib/themeGeometry': geometry });
  let loaded = false, api, mounts = 0, tree;
  const writes = [];
  const { ThemeProvider, useTheme } = component('state/ThemeProvider.js', {
    react: React,
    'react-native': { ActivityIndicator: 'spinner', View: 'view' },
    'expo-font': { useFonts: () => [loaded, null] }, '../lib/themeFonts': { themeFonts: {} },
    '@react-native-async-storage/async-storage': { getItem: async () => 'default', setItem: async (...args) => writes.push(args) },
    '../lib/themes': themeModel, '../components/themeStyles': { createStyles },
  });
  function Probe() { const value = useTheme(); React.useEffect(() => { mounts++; }, []); React.useEffect(() => { api = value; }, [value]); return React.createElement('screen'); }
  const screen = () => React.createElement(ThemeProvider, null, React.createElement(Probe));
  try {
    await Renderer.act(async () => { tree = Renderer.create(screen()); });
    assert.equal(tree.root.findAllByType('screen').length, 0);
    loaded = true;
    await Renderer.act(async () => tree.update(screen()));
    assert.equal(mounts, 1); assert.equal(api.s.title.fontFamily, 'DeckCormorant');
    await Renderer.act(async () => api.selectTheme('blood'));
    assert.equal(mounts, 1); assert.equal(api.s.title.fontFamily, 'DeckCinzel');
    assert.equal(api.theme.cornerName, 'retos');
    assert.deepEqual(writes, [['@rpg-deck/theme/v1', 'blood']]);
  } finally { if (tree) await Renderer.act(async () => tree.unmount()); }
}));
