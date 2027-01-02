// Guard: release — without it a screen that names something it was never given passes every test and crashes on the phone.
// Every screen's real code is run and every drawn button is pressed. React Native is stood in for, so this says nothing about how a screen looks.
import {boardOf} from '../lib/board.mjs';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname, join} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {createConnection} from '../lib/connection.mjs';
import {drawn} from '../lib/copy.mjs';
import {JOBS, LIVE, NEXT, SAVED, STEPS} from '../lib/example.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const babel = createRequire(import.meta.url)('@babel/core');
const libs = Object.fromEntries(await Promise.all(readdirSync(join(root, 'lib')).map(async name => [name, await import(`../lib/${name}`)])));

const element = (type, props) => { assert.ok(type, 'a component that does not exist is drawn'); return {type, props}; };
const nothing = () => {}, stub = new Proxy(function () {}, {get: (_, key) => (key === 'then' ? undefined : key === Symbol.toPrimitive ? () => '' : stub), apply: () => stub});
const react = {useState: first => [typeof first === 'function' ? first() : first, nothing], useEffect: nothing, useRef: current => ({current}), useMemo: make => make(), useCallback: run => run};
const native = new Proxy({
  StyleSheet: {create: styles => styles, hairlineWidth: 1, absoluteFill: {}}, Animated: {View: 'View', Value: function () {}, timing: () => ({start: () => {}, stop: () => {}})}, useColorScheme: () => 'dark', PanResponder: {create: () => ({panHandlers: {}})},
}, {get: (own, name) => (name in own ? own[name] : /^(View|Text|Pressable|ScrollView|TextInput|Image|ActivityIndicator)$/.test(name) ? name : stub)});
const OUTSIDE = {
  react, 'react/jsx-runtime': {jsx: element, jsxs: element, Fragment: 'Fragment'}, 'react-native': native,
  'react-native-safe-area-context': {SafeAreaView: 'SafeAreaView', SafeAreaProvider: 'SafeAreaProvider'}, 'expo-status-bar': {StatusBar: 'StatusBar'},
  '../modules/code-scanner': {CodeScanner: 'CodeScanner', mayScan: async () => true}, '../modules/phone-keys': {keys: {}},
  './modules/app-build': {signedUntil: () => null}, './modules/mobile-socket': {openSocket: async () => stub},
  'expo-keep-awake': stub, 'expo-clipboard': stub, 'expo-linking': stub, 'expo-updates': {}, 'react-native-webview': {WebView: 'WebView'},
  './app.json': JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')), '../app.json': JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')), '../modules/app-build': {signedUntil: () => null},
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
    if (/^\.\.?\/lib\//.test(name)) return libs[name.split('lib/')[1]];
    return load(join(dirname(path), `${name}.js`));
  };
  new Function('exports', 'require', code)(exports, need);
  return exports;
}
const screen = name => load(join(root, 'screens', `${name}.js`));

const flat = style => Object.assign({}, ...[style].flat(9).filter(Boolean));
const tight = new Set();   // headings beside something in a row that may not shrink: at a large text size they run off a small iPhone
const words_of = node => (Array.isArray(node) ? node.map(words_of).join('') : typeof node === 'object' ? '' : String(node ?? ''));
const spoken = [];   // the labels of what was drawn: a button that is only a picture has no words
/** Draws `node` down to native parts, presses everything that can be pressed, and returns the words on it. */
function draw(node, words = []) {
  if (node == null || typeof node === 'boolean') return words;
  if (Array.isArray(node)) { for (const each of node) draw(each, words); return words; }
  if (typeof node !== 'object') { words.push(String(node)); return words; }
  const {type, props} = node;
  if (typeof type === 'function') return draw(type(props), words);
  if (props.accessibilityLabel) spoken.push(props.accessibilityLabel);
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
test('with nothing from the computer for days, Filling does not say it is filling by itself', () => {
  const {default: Home} = screen('Home'), said = away => draw(element(Home, {...full, away, state: 'list', start: {tab: 'Applying', step: 'filling'}})).join(' ');
  assert.match(said(null), /filling these by itself/);
  assert.match(said({title: 'Nothing from your computer since 30 Dec', text: ''}), /Your computer fills these when Jobadabra is open on it\./);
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

// Why (owner, 1 January 2027): an update may go out before the app was started on a Mac, and one that throws after the first screen is not undone by itself.
test('a row\'s ⋯ offers the posting and its way out, and an interview is asked about before it is dismissed', () => {
  const opened = [], sheets = [], alerts = [], pressed = [];
  native.ActionSheetIOS = {showActionSheetWithOptions: (options, chosen) => sheets.push({options, chosen})};
  native.Alert = {alert: (title, text, buttons) => alerts.push({title, text, buttons})};
  OUTSIDE['expo-linking'] = stub;
  const {Focus} = screen('Focus');
  const item = {id: '1', icon: 'mic', tone: 'bad', title: 'Prepare for Quarry', company: 'Quarry', lines: [], pill: '', button: '', does: '', app: 'app-9', ways: [{press: 'interview_cancelled', label: 'Dismiss interview', ask: 'Really?'}]};
  const find = node => (Array.isArray(node) ? node.flatMap(find) : !node || typeof node !== 'object' ? [] : node.props?.text === '⋯' ? [node] : typeof node.type === 'function' ? find(node.type(node.props)) : find(node.props?.children));
  const [more] = find(element(Focus, {state: 'list', next: [item], needs: {groups: [], total: 0}, ready: {groups: [], total: 0}, matches: [], does: nothing, done: (what, app) => pressed.push([what, app])}));
  assert.equal(more.props.label, 'More for Prepare for Quarry');
  more.props.onPress();
  assert.deepEqual([sheets[0].options.options, sheets[0].options.cancelButtonIndex], [['Dismiss interview', 'Cancel'], 1]);
  sheets[0].chosen(1); assert.deepEqual([alerts.length, pressed], [0, []], 'Cancel does nothing');
  sheets[0].chosen(0); assert.deepEqual([alerts[0].title, alerts[0].text, pressed], ['Dismiss interview', 'Really?', []]);
  alerts[0].buttons[1].onPress(); assert.deepEqual(pressed, [['interview_cancelled', 'app-9']]);
  delete native.ActionSheetIOS; delete native.Alert;
});
test('Suggestions rows ask what the Mac asks: notes after "Yes", a confirm after "No", the mail before "I sent the request"; Skip asks nothing', () => {
  const sheets = [], alerts = [], prompts = [], pressed = [];
  native.ActionSheetIOS = {showActionSheetWithOptions: (options, chosen) => sheets.push({options, chosen})};
  native.Alert = {alert: (title, text, buttons) => alerts.push({title, text, buttons}), prompt: (title, text, buttons) => prompts.push({title, text, buttons})};
  const {Focus} = screen('Focus');
  const row = (app, acts, more = {}) => ({id: app, icon: 'mic', tone: 'warn', title: app, company: 'Quarry', lines: [], pill: '', button: '', does: '', app, ways: [], acts, ...more});
  const suggestions = [row('app-1', [{text: 'Yes, it happened', does: 'held', press: 'interview_held'}, {text: 'No', does: 'notheld', press: 'interview_cancelled'}]),
    row('app-2', [{text: 'Skip', does: 'press', press: 'details_skipped'}]), row('app-3', [{text: 'Ask for feedback', does: 'feedback', press: 'feedback_request'}], {mail: 'https://mail.google.com/m'})];
  const find = node => (Array.isArray(node) ? node.flatMap(find) : !node || typeof node !== 'object' ? [] : node.props?.onPress && node.props.text ? [node.props] : typeof node.type === 'function' ? find(node.type(node.props)) : find(node.props?.children));
  const buttons = Object.fromEntries(find(element(Focus, {state: 'list', next: [], suggestions, needs: {groups: [], total: 0}, ready: {groups: [], total: 0}, matches: [], does: nothing, done: (...said) => pressed.push(said)})).map(one => [one.text, one.onPress]));
  buttons['Yes, it happened'](); assert.deepEqual([prompts[0].title, pressed], ['How did it go?', []]);
  prompts[0].buttons[1].onPress(' Met the team ');
  buttons.No(); assert.equal(pressed.length, 1, 'No asks first');
  assert.match(alerts[0].text, /\n\nMoved to a new date\? Change it on your computer\.$/, 'someone whose interview moved is not left with only "Cancelled"');
  alerts[0].buttons[1].onPress();
  buttons.Skip();
  buttons['Ask for feedback'](); assert.deepEqual(sheets[0].options.options, ['Open email', 'I sent the request', 'Close']);
  sheets[0].chosen(1);
  assert.deepEqual(pressed, [['interview_held', 'app-1', 'Met the team'], ['interview_cancelled', 'app-1', undefined], ['details_skipped', 'app-2', undefined], ['feedback_request', 'app-3', undefined]]);
  delete native.ActionSheetIOS; delete native.Alert;
});
test('lists with nothing in them draw on every tab', () => {
  const {default: Home} = screen('Home');
  const none = drawn({version: 1, made: LIVE.made, focus: [], jobs: [], applying: []});
  for (const tab of ['Focus', 'Jobs', 'Applying']) draw(element(Home, {...full, lists: none, live: null, away: null, state: 'list', start: {tab}}));
});
test('a computer\'s row with no title, no place and no score draws, on every tab and in every step', () => {
  const {default: Home} = screen('Home');
  const row = (id, step) => ({id, role: '', company: 'Quarry', place: '', fit: null, step, section: '', mark: '', sent: '', form: ''});
  const bare = drawn({version: 1, made: LIVE.made, focus: [{kind: '', title: '', company: '', line: '', due: '', tone: '', button: '', link: '', job: ''}],
    jobs: [{id: 'j', role: '', company: '', place: '', mode: '', fit: null, reason: '', fits: [], check: [], found: '', posted: '', link: '', about: ''}],
    applying: ['filling', 'needs', 'ready', 'sent'].map((step, n) => row(`a${n}`, step))});
  for (const tab of ['Focus', 'Jobs', 'Applying']) draw(element(Home, {...full, lists: bare, state: 'list', start: {tab}}));
  for (const step of ['filling', 'needs', 'ready', 'sent']) draw(element(Home, {...full, lists: bare, state: 'list', start: {tab: 'Applying', step}}));
  draw(element(Home, {...full, lists: bare, state: 'list', start: {tab: 'Jobs', job: bare.jobs[0]}}));
});
test('a locked copy that cannot be opened leaves a screen that draws', async () => {
  const saved = JSON.stringify({now: {id: 'p', name: 'n', token: 't', key: 'k', n: 1}, next: null, leaving: []});
  const keys = {load: async () => saved, save: async () => {}, kept: async () => JSON.stringify({n: 1, key: 'k', copy: 'AAAA'}),
    openCopy: async () => { throw new Error('cannot be opened'); }, sha256: () => new Uint8Array(32), hmac: () => new Uint8Array(32), random: n => new Uint8Array(n)};
  const phone = createConnection({keys, call: async () => ({status: 0})});
  await phone.load();
  assert.deepEqual([phone.view().screen, phone.view().lists], ['connected', null]);
  const {default: Connect} = screen('Connect');
  draw(element(Connect, {openForm: nothing, start: {view: phone.view()}}));
});
test('the app\'s shell and the form\'s first screen draw', () => {
  draw(element(load(join(root, 'App.js')).default, {}));
  draw(element(load(join(root, 'FormFlow.js')).default, {onScreen: nothing, behind: false}));
});

test('the opening screen covers the kept lists while they are checked, and the phone\'s page says which version runs', () => {
  const {default: Connect} = screen('Connect');
  const connected = {screen: 'connected', number: '', offline: false, telling: false, lists, kept: {}, live: LIVE.live, made: LIVE.made};
  const covered = draw(element(Connect, {openForm: nothing, start: {view: {...connected, checking: true}}}));
  has(covered, 'Jobadabra');
  assert.ok(!draw(element(Connect, {openForm: nothing, start: {view: connected}})).includes('Jobadabra'), 'no cover once checked');
  has(draw(element(Connect, {openForm: nothing, start: {page: 'phone', view: connected}})), 'Version ');
});
test('the words about where the lists come from change only for an account whose data has moved', () => {
  const {default: Connect} = screen('Connect');
  const connected = {screen: 'connected', number: '', offline: false, telling: false, lists, kept: {}, live: null, made: ''};
  const words = view => draw(element(Connect, {openForm: nothing, start: view}));
  for (const [moved, said, unsaid] of [
    [false, ['Connected to your computer', 'This iPhone shows the lists from your computer.'], ['our servers']],
    [true, ['Connected', 'This iPhone shows your lists from our servers.'], ['your computer']]]) {
    const page = words({page: 'phone', view: {...connected, moved}});
    for (const one of said) has(page, one);
    for (const one of unsaid) assert.ok(!page.join(' ').includes(one), `${moved}: ${one}`);
    const wait = words({view: {...connected, moved, lists: null}});
    has(wait, moved ? 'Your lists are on their way.' : 'Your lists are on their way. Keep Jobadabra open on your computer.');
    assert.equal(wait.join(' ').includes('your computer'), !moved);
  }
});


test('Always on\'s mail is not followed by "From your computer" where nothing came from a computer', () => {
  const {default: Connect} = screen('Connect');
  const view = made => ({screen: 'connected', number: '', offline: false, telling: false, lists, kept: {}, live: {pill: 'Live, 11:00', fresh: true, jobs: [], mail: [{id: 'm', title: 'Interview', who: 'Larkfield', line: '', tone: 'bad'}]}, made, moved: !made});
  for (const [made, shown] of [['2027-01-05T08:00:00Z', true], ['', false]]) {
    const words = draw(element(Connect, {openForm: nothing, start: {view: view(made)}}));
    has(words, 'New from Always on');
    assert.equal(words.join(' ').includes('From your computer'), shown);
  }
});

test('a "Needs you" row opens a page that says what waits and what to do', () => {
  const row = (section, mark) => ({id: section, role: 'Role', company: 'Example Robotics', place: '', fit: null, step: 'needs', section, mark, sent: '', form: ''});
  const {steps} = drawn({focus: [], jobs: [], applying: [row('answer', 'Answer'), row('start', ''), row('one', 'Sign in')]});
  assert.deepEqual(steps.needs.map(group => group.rows[0].note), [['Sign in', 'Finish this on your computer'], ['Answer questions', 'Finish this on your computer'], ['Not started yet', 'Finish this on your computer']]);
  const {Job} = screen('Jobs');
  const page = draw(element(Job, {job: {...lists.jobs[0]}, note: ['Answer questions', 'Finish this on your computer'], from: 'Focus', back: nothing, saved: false, save: nothing, dismiss: nothing}));
  has(page, 'Answer questions'); has(page, 'Finish this on your computer');
});

test('the opened job shows the one-line reason its card in the list shows', () => {
  const {Job} = screen('Jobs');
  has(draw(element(Job, {job: {...lists.jobs[0], why: 'Strong match for platform skills', facts: []}, from: 'Jobs', back: nothing, saved: false, save: nothing, dismiss: nothing})), 'Strong match for platform skills');
});

test('a job with a reason and nothing else does not open empty', () => {
  const job = {id: 'only', role: 'Senior Platform Engineer', company: 'Example Robotics', place: '', mode: '', fit: 82, reason: 'Strong match for platform engineering', fits: [], check: [], found: '', posted: '', link: '', about: '', saved: false};
  const [drawnJob] = drawn({focus: [], jobs: [job], applying: []}).jobs;
  const {Job} = screen('Jobs');
  has(draw(element(Job, {job: drawnJob, from: 'Jobs', back: nothing, saved: false, save: nothing, dismiss: nothing})), 'Strong match for platform engineering');
});

test('"About the job" shows headings and lists without their marks', () => {
  const {Job} = screen('Jobs');
  const page = draw(element(Job, {job: {...lists.jobs[0], about: '## About Example\n- Run **clusters**'}, from: 'Jobs', back: nothing, saved: false, save: nothing, dismiss: nothing}));
  has(page, 'About Example'); has(page, 'clusters'); assert.ok(!JSON.stringify(page).includes('##'));
});

test('Focus draws the computer\'s board: both tabs with their counts, three suggestions, then all of them', () => {
  const {default: Home} = screen('Home');
  const item = n => ({id: `s${n}`, kind: 'nudge', title: `Suggestion ${n}`, lines: [], buttons: n ? [] : [{does: 'mac', text: 'Add details'}]});
  const board = boardOf({yourMove: {total: 0, items: []}, waiting: {total: 3, items: [{...item(9), title: 'Platform Engineer'}]}, suggestions: {total: 15, items: [0, 1, 2, 3].map(item)}});
  const page = draw(element(Home, {...full, lists: {...lists, board}, start: {tab: 'Focus'}}));
  for (const said of ['Your move (0)', 'Waiting on them (3)', 'Suggestions', '3 of 4', 'Platform Engineer', 'Suggestion 2', 'Show all 4', 'Add details: finish this on your computer']) has(page, said);   // the Mac's button is named (2 January 2027)
  assert.ok(!page.join(' ').includes('Suggestion 3'));
});

test('with a board and nothing in either tab, Up next says so in the computer\'s words', () => {
  const {default: Home} = screen('Home');
  const board = boardOf({yourMove: {total: 0, items: []}, waiting: {total: 0, items: []}, suggestions: {total: 0, items: []}});
  const page = draw(element(Home, {...full, lists: {...lists, next: [], board}, start: {tab: 'Focus'}})).join(' ');
  assert.match(page, /Nothing waits for you right now\.|No conversation is waiting on them\./);   // whichever tab an earlier draw pressed last
});

test('a board with totals and nothing that can be drawn leaves Up next as it was', () => {
  const {default: Home} = screen('Home');
  const board = boardOf({yourMove: {total: 2, items: []}, waiting: {total: 1, items: []}, suggestions: {total: 5, items: []}});
  const next = [{id: 'n', icon: 'chat', tone: 'info', title: 'Reply to Example Robotics', company: '', lines: [], pill: '', button: '', does: ''}];
  has(draw(element(Home, {...full, lists: {...lists, next, board}, start: {tab: 'Focus'}})), 'Reply to Example Robotics');
});

test('a job with no posting text says so where "About the job" would be, with the one button that opens it', () => {
  const {Job} = screen('Jobs');
  for (const decide of [true, false]) {
    spoken.length = 0;
    const page = draw(element(Job, {job: {...lists.jobs[0], about: '', state: decide ? '' : 'applied'}, decide, from: 'Jobs', back: nothing, saved: false, save: nothing, dismiss: nothing, openPosting: nothing}));
    has(page, 'About the job'); has(page, 'We don’t have this job’s description. Open the posting to read it.');
    assert.equal([...page, ...spoken].filter(word => word === (decide ? 'Apply' : 'Open job page')).length, 1, 'one way to open it: the bottom one');
  }
  const nowhere = draw(element(Job, {job: {...lists.jobs[0], about: ''}, from: 'Jobs', back: nothing, saved: false, save: nothing, dismiss: nothing}));
  assert.ok(!nowhere.includes('About the job'), 'nothing to open, nothing to say');
});

// Why (2 January 2027, the owner's iPhone): "Open job" left the app for Chrome, or for the mail of a recruiter's job.
test('"Open job" asks for the application\'s own page, and opens the address only when that cannot be had', async () => {
  const {default: Home} = screen('Home'), asked = [], opened = [];
  native.Linking = {openURL: link => { opened.push(link); return Promise.resolve(); }};
  const row = (app, link) => ({id: app, app, kind: 'waiting', icon: 'mic', tone: 'info', title: app, company: 'Quarry', lines: [], pill: '', buttons: link ? [{does: 'job', text: 'Open job', link}] : []});
  const items = [row('recruited', 'https://mail.google.com/mail/u/0/#inbox/a'), row('employer', 'https://jobs.example/9'), row('no-address', '')];
  const find = node => (Array.isArray(node) ? node.flatMap(find) : !node || typeof node !== 'object' ? [] : node.props?.onPress && node.props.text === 'Open job' ? [node.props] : typeof node.type === 'function' ? find(node.type(node.props)) : find(node.props?.children));
  const buttons = page => find(element(Home, {...full, state: 'list', page, lists: {...lists, board: {yourMove: {total: 0, items: []}, waiting: {total: 3, items}, suggestions: {total: 0, items: []}}}}));
  const press = async page => { for (const button of buttons(page)) { button.onPress(); await new Promise(setImmediate); } };
  assert.equal(buttons(nothing).length, 2, 'a job with no address has no such button, as before');
  await press(async app => { asked.push(app); return {id: app, title: app}; });
  assert.deepEqual([asked, opened], [['recruited', 'employer'], []]);
  await press(async () => null);
  await press(async () => { throw new Error('offline'); });
  await press(undefined);
  assert.deepEqual(opened, Array(3).fill(['https://mail.google.com/mail/u/0/#inbox/a', 'https://jobs.example/9']).flat());
  delete native.Linking;
});

// Why (owner, 2 January 2027): "the apply button is the most important if the job was not applied".
test('an opened job\'s buttons follow its state, and only Apply or "Open job page" is filled', () => {
  const {Job} = screen('Jobs');
  const buttons = (job, more = {}) => {
    const found = [], walk = node => (Array.isArray(node) ? node.forEach(walk) : !node || typeof node !== 'object' ? null : typeof node.type === 'function' ? (node.props?.text && node.props.onPress ? found.push(node.props) : walk(node.type(node.props))) : walk(node.props?.children));
    walk(element(Job, {job: {...lists.jobs[0], canApply: false, waiting: false, refused: '', ...job}, decide: true, from: 'Jobs', back: nothing, saved: false, save: nothing, dismiss: nothing, openPosting: nothing, apply: nothing, ...more}));
    return found.map(one => (one.kind === 'solid' ? `*${one.text}` : one.text));
  };
  assert.deepEqual(buttons({}), ['*Apply', 'Dismiss', 'Save'], 'not applied, the phone cannot ask: Apply opens the page, which is not offered twice');
  assert.deepEqual(buttons({canApply: true}), ['*Apply', 'Open job page', 'Dismiss', 'Save'], 'not applied, the computer takes it');
  assert.deepEqual(buttons({state: 'applied'}, {decide: false}), ['*Open job page']);
  assert.deepEqual(buttons({state: 'underway'}, {decide: false}), ['Open job page'], 'being filled, needs you, closed');
  assert.deepEqual(buttons({waiting: true}), ['Open job page', 'Dismiss', 'Save'], 'asked already');
  assert.deepEqual(buttons({refused: 'No.'}), ['Open job page', 'Dismiss', 'Save']);
  assert.deepEqual(buttons({}, {openPosting: null}), ['Dismiss', 'Save'], 'no address: no Apply that leads nowhere');
});
