// Guard: release — without it a screen that names something it was never given passes every test and crashes on the phone.
// Every screen's real code is run and every drawn button is pressed. React Native is stood in for, so this says nothing about how a screen looks.
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname, join} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {JOBS, LIVE, NEXT, SAVED, STEPS} from '../lib/example.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const babel = createRequire(import.meta.url)('@babel/core');
const libs = Object.fromEntries(await Promise.all(readdirSync(join(root, 'lib')).map(async name => [name, await import(`../lib/${name}`)])));

const element = (type, props) => { assert.ok(type, 'a component that does not exist is drawn'); return {type, props}; };
const nothing = () => {}, stub = new Proxy(function () {}, {get: (_, key) => (key === 'then' ? undefined : stub), apply: () => stub});
const react = {useState: first => [typeof first === 'function' ? first() : first, nothing], useEffect: nothing, useRef: current => ({current}), useMemo: make => make(), useCallback: run => run};
const native = new Proxy({
  StyleSheet: {create: styles => styles, hairlineWidth: 1, absoluteFill: {}}, useColorScheme: () => 'dark', PanResponder: {create: () => ({panHandlers: {}})},
}, {get: (own, name) => (name in own ? own[name] : /^(View|Text|Pressable|ScrollView|TextInput|Image|ActivityIndicator)$/.test(name) ? name : stub)});
const OUTSIDE = {
  react, 'react/jsx-runtime': {jsx: element, jsxs: element, Fragment: 'Fragment'}, 'react-native': native,
  'react-native-safe-area-context': {SafeAreaView: 'SafeAreaView'}, 'expo-status-bar': {StatusBar: 'StatusBar'},
  '../modules/code-scanner': {CodeScanner: 'CodeScanner', mayScan: async () => true}, '../modules/phone-keys': {keys: {}},
};
const loaded = new Map();
function load(path) {
  if (loaded.has(path)) return loaded.get(path);
  const exports = {};
  loaded.set(path, exports);
  const {code} = babel.transformSync(readFileSync(path, 'utf8'), {babelrc: false, configFile: false, filename: path,
    plugins: [['@babel/plugin-transform-react-jsx', {runtime: 'automatic'}], '@babel/plugin-transform-modules-commonjs']});
  const need = name => {
    if (OUTSIDE[name]) return OUTSIDE[name];
    if (name.endsWith('.png')) return 1;
    if (name.startsWith('../lib/')) return libs[name.slice(7)];
    return load(join(dirname(path), `${name}.js`));
  };
  new Function('exports', 'require', code)(exports, need);
  return exports;
}
const screen = name => load(join(root, 'screens', `${name}.js`));

const flat = style => Object.assign({}, ...[style].flat(9).filter(Boolean));
const tight = new Set();   // headings beside something in a row that may not shrink: at a large text size they run off a small iPhone
const words_of = node => (Array.isArray(node) ? node.map(words_of).join('') : typeof node === 'object' ? '' : String(node ?? ''));
/** Draws `node` down to native parts, presses everything that can be pressed, and returns the words on it. */
function draw(node, words = []) {
  if (node == null || typeof node === 'boolean') return words;
  if (Array.isArray(node)) { for (const each of node) draw(each, words); return words; }
  if (typeof node !== 'object') { words.push(String(node)); return words; }
  const {type, props} = node;
  if (typeof type === 'function') return draw(type(props), words);
  const style = flat(typeof props.style === 'function' ? props.style({pressed: false}) : props.style);
  if (style.flexDirection === 'row' && style.flexWrap !== 'wrap') for (const child of [props.children].flat(9)) {
    const own = child?.props && flat(child.props.style);
    if (child?.props?.accessibilityRole === 'header' && !own.flexShrink && !own.flex) tight.add(words_of(child.props.children));
  }
  for (const press of ['onPress', 'onRefresh', 'onCode']) props[press]?.({nativeEvent: {text: ''}});
  return draw(props.children, words);
}
const has = (words, text) => assert.ok(words.join(' ').includes(text), `"${text}" is not drawn`);

const waiting = {id: 'w', title: 'Waiting Role', company: 'Quarry', lines: ['Quarry'], waiting: true, mark: ['clock', 'Waiting for your computer', 'info']};
const steps = {...STEPS, filling: [{rows: [...(STEPS.filling[0]?.rows || []), waiting]}]};
const jobs = [...JOBS, {...JOBS[0], id: 'asked', waiting: true}, {...JOBS[0], id: 'no', refused: 'No.', canApply: true}];
const lists = {next: NEXT, jobs, steps, saved: SAVED, dismissed: [], kept: {[JOBS[0].id]: 'kept'}};
const full = {lists, live: LIVE.live, made: LIVE.made, away: 'Last seen 10:00', fresh: 'Now', save: nothing, dismiss: nothing, apply: nothing, openForm: nothing, onSub: nothing, onPhone: nothing};

test('every tab, every Applying step and every opened job draws, in every state', () => {
  const {default: Home, Example} = screen('Home');
  for (const state of ['list', 'offline', 'loading']) {
    for (const tab of ['Focus', 'Jobs', 'Applying']) draw(element(Home, {...full, state, start: {tab}}));
    for (const step of ['filling', 'needs', 'ready', 'sent']) draw(element(Home, {...full, state, start: {tab: 'Applying', step}}));
    for (const job of jobs) draw(element(Home, {...full, state, start: {tab: 'Jobs', job}}));
  }
  draw(element(Home, {state: 'list', openForm: nothing}));
  draw(element(Example, {openForm: nothing}));
});
test('a form kept open on our server can be opened from Focus and from Applying', () => {
  assert.ok([...STEPS.needs, ...STEPS.ready].some(group => group.rows.some(row => row.held)), 'the example must still hold such a row');
  const {default: Home} = screen('Home');
  for (const start of [{tab: 'Focus'}, {tab: 'Applying', step: 'needs'}, {tab: 'Applying', step: 'ready'}]) {
    let opened = 0;
    const words = draw(element(Home, {...full, state: 'list', openForm: () => { opened += 1; }, start}));
    has(words, 'Open filled form');
    assert.ok(opened > 0, 'its button opens the form');
  }
});
test('every screen of connecting draws', () => {
  const {default: Connect} = screen('Connect');
  const view = (name, extra) => ({screen: name, number: '12 34', offline: false, telling: false, ...extra});
  const connected = {lists, kept: {}, live: LIVE.live, made: LIVE.made};
  const names = ['loading', 'locked', 'start', 'asking', 'number', 'replace', 'no-code', 'ended', 'failed', 'no-net', 'refused', 'stopped', 'not-yet', 'connected'];
  for (const name of names) for (const offline of [false, true]) draw(element(Connect, {openForm: nothing, start: {view: view(name, {offline, telling: offline})}}));
  for (const extra of [connected, {...connected, checking: true, offline: true}]) draw(element(Connect, {openForm: nothing, start: {view: view('connected', extra)}}));
  for (const page of ['example', 'scan', 'no-camera', 'steps', 'leave', 'phone']) draw(element(Connect, {openForm: nothing, start: {page, view: view('connected', connected)}}));
});
test('a heading that shares its row may shrink, so it wraps instead of running off a small iPhone', () => {
  const long = {...full, state: 'list'};
  const {default: Home} = screen('Home');
  for (const tab of ['Focus', 'Jobs', 'Applying']) draw(element(Home, {...long, start: {tab}}));
  for (const job of jobs) draw(element(Home, {...long, start: {tab: 'Jobs', job}}));
  assert.deepEqual([...tight], []);
});
