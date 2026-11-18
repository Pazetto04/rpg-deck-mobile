const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const Renderer = require('react-test-renderer');
const { transformSync } = require('@babel/core');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
function component(file, mocks) {
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
  const code = transformSync(source, { configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'] }).code;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)((name) => name in mocks ? mocks[name] : require(name), module, module.exports);
  return module.exports;
}
async function checked(work) {
  const original = console.error, errors = [];
  console.error = (...args) => { if (!String(args[0]).startsWith('react-test-renderer is deprecated')) errors.push(args.map(String).join(' ')); };
  try { await work(); assert.deepEqual(errors, []); } finally { console.error = original; }
}

test('login and callbacks belong to a root Stack outside the game tab navigator', async () => checked(async () => {
  const passthrough = ({ children }) => React.createElement(React.Fragment, null, children);
  const Stack = ({ children }) => React.createElement('root-stack', null, children);
  Stack.Screen = (props) => React.createElement('stack-screen', props);
  let tabCreations = 0;
  const { default: Layout } = component('app/_layout.js', {
    'expo-router': { Stack, Tabs: () => { tabCreations++; return null; } },
    'expo-status-bar': { StatusBar: () => null },
    '../state/ThemeProvider': { ThemeProvider: passthrough, useTheme: () => ({ colors: { bg: '#101116' }, theme: { statusBar: 'light' } }) },
    '../state/MotionProvider': { MotionProvider: ({children}) => children },
    '../state/CampaignProvider': { CampaignProvider: ({children}) => children },
    '../state/AuthProvider': { AuthProvider: passthrough },
    '../state/DeckProvider': { DeckProvider: passthrough },
    '../components/Icon': { IconAssets: passthrough },
    '../components/AuthFeedback': { AuthFeedback: () => null },
    '../components/WelcomeNavigation': { WelcomeNavigation: () => null },
  });
  let tree;
  try {
    await Renderer.act(async () => { tree = Renderer.create(React.createElement(Layout)); });
    assert.equal(tree.root.findAllByType('root-stack').length, 1);
    assert.deepEqual(tree.root.findAllByType('stack-screen').map((node) => node.props.name), ['(tabs)', 'auth']);
    assert.equal(tabCreations, 0);
  } finally { if (tree) await Renderer.act(async () => tree.unmount()); }
}));

test('startup and first-login screens never mount a hidden bottom tab bar', async () => checked(async () => {
  const Context = React.createContext(null);
  const colors = { bg: '#101116', border: '#333', accent: '#d3b47b', muted: '#aaa' };
  let mounts = 0, unmounts = 0, value = { ready: false, welcomeReady: false, needsWelcome: false }, tree;
  const Tabs = ({ children, screenOptions }) => {
    React.useEffect(() => { mounts++; return () => { unmounts++; }; }, []);
    return React.createElement('game-tabs', { screenOptions }, children);
  };
  Tabs.Screen = (props) => React.createElement('tab-screen', props);
  const { default: GameTabs } = component('app/(tabs)/_layout.js', {
    'expo-router': { Tabs },
    'react-native': { View: 'view' },
    '../../state/MotionProvider': { useMotion: () => ({reduceMotion: false}) },
    '../../state/DockGlassProvider': { DockGlassProvider: ({children}) => children, renderGlassScene: ({children}) => children },
    '../../components/DeckNavigation': { renderDeckNavigation: () => null },
    '../../components/Icon': { Icon: () => null },
    '../../state/ThemeProvider': { useTheme: () => ({ colors }) },
    '../../state/CampaignProvider': { useCampaigns: () => ({unread: []}) },
    '../../state/AuthProvider': { useAuth: () => React.useContext(Context) },
  });
  const screen = () => React.createElement(Context.Provider, { value }, React.createElement(GameTabs));
  try {
    await Renderer.act(async () => { tree = Renderer.create(screen()); });
    assert.equal(mounts, 0);
    await Renderer.act(async () => { value = { ready: true, welcomeReady: true, needsWelcome: true }; tree.update(screen()); });
    for (let i = 0; i < 60; i++) await Renderer.act(async () => { value = { ...value }; tree.update(screen()); });
    assert.equal(mounts, 0, 'No native bar should measure itself while login is displayed');
    await Renderer.act(async () => { value = { ...value, needsWelcome: false }; tree.update(screen()); });
    assert.equal(mounts, 1);
    assert.deepEqual(tree.root.findAllByType('tab-screen').map((node) => node.props.name), ['index', 'dice', 'notes', 'campaigns', 'options']);
    const options = tree.root.findByType('game-tabs').props.screenOptions;
    for (let i = 0; i < 60; i++) await Renderer.act(async () => { value = { ...value }; tree.update(screen()); });
    assert.equal(mounts, 1); assert.equal(unmounts, 0);
    assert.equal(tree.root.findByType('game-tabs').props.screenOptions, options, 'Auth renders should not reconfigure native tab measurement');
  } finally { if (tree) await Renderer.act(async () => tree.unmount()); }
}));
