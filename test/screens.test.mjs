// Guard: privacy, honesty — without it the phone's mobile data could go on being lent behind another screen, or a real person could be shown made-up jobs as theirs.
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {test} from 'node:test';
import {JOBS, SAVED, STEPS} from '../lib/example.mjs';
import {afterAsking, canLeave, formInFront} from '../lib/front.mjs';
import {countOf, found, logoOf, shown, strong, toggled, focusOf, placeLine, modeSaid} from '../lib/lists.mjs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('an open form is always in front, and no way back is offered over it: its Close ends the connection first', () => {
  for (const was of [true, false]) assert.equal(formInFront(was, 'form'), true);
  assert.equal(canLeave('form'), false);
  assert.equal(canLeave('wait'), false, 'nor while its connection is being made');
});
test('a link brings the form forward; closing it, or a start that finds nothing, shows the screens', () => {
  assert.equal(formInFront(false, 'ready'), true);
  assert.equal(formInFront(true, 'home'), false);
  for (const name of ['wait', 'offline', 'refused']) { assert.equal(formInFront(false, name), false); assert.equal(formInFront(true, name), true); }
});
test('a kept form found behind the screens only waits: no mobile data is lent for a form nobody sees', () => {
  const kept = {status: 200, form: {held: true}};
  assert.equal(afterAsking(kept, true), 'waits');
  assert.equal(afterAsking(kept, false), 'open');
  for (const behind of [true, false]) assert.deepEqual([{status: 200, form: {held: false}}, {status: 401}, {status: 410}, {status: 0}, {status: 503}].map(reply => afterAsking(reply, behind)), ['home', 'home', 'home', 'offline', 'refused']);
  assert.match(read('App.js'), /<FormFlow [^>]*behind=\{!front\}/);
  assert.match(read('FormFlow.js'), /afterAsking\(reply, covered\.current\)/);
});
test('every screen the form has is known to the rule', () => {
  const names = [...read('FormFlow.js').split('const SCREENS = {')[1].matchAll(/^ {4}'?([\w-]+)'?: \(\) =>/gm)].map(found => found[1]);
  assert.deepEqual(names.sort(), ['ended', 'form', 'home', 'no-data', 'no-relay', 'offline', 'ready', 'refused', 'wait']);
});
test('the made-up jobs are shown only in an example build, or on a press and under words that say so', () => {
  assert.match(read('App.js'), /const EXAMPLE = process\.env\.EXPO_PUBLIC_EXAMPLE === '1';/);
  assert.match(read('App.js'), /\{EXAMPLE \? <View[^\n]*<Example /);
  const [before, ...uses] = read('screens/Connect.js').split('<Example ');
  assert.equal(uses.length, 1);
  assert.match(before, /function ExamplePage\([\s\S]*This is an example\.<\/T> The jobs are made up\.[^]*$/);
  assert.match(read('App.js'), /\{EXAMPLE \? null : <View[^\n]*<Connect /, 'a normal build starts with connecting, or the person\'s own lists');
  assert.match(read('screens/Connect.js'), /view\.lists \? <Home lists=\{\{\.\.\.view\.lists, kept: view\.kept, unseen: view\.unseen\}\}/, 'a connected phone draws its own lists');
  assert.ok(!/\b(JOBS|NEXT|SAVED|STEPS)\b/.test(read('screens/Home.js').split('export function Example')[0].split('export default function Home')[1]), 'and never the made-up ones in their place');
  for (const file of ['.github/workflows/ci.yml', 'tools/phone.sh', 'app.json']) assert.ok(!/EXPO_PUBLIC_EXAMPLE/.test(read(file)), file);
});
test('a dismissed job is gone from every list; a saved one is no longer new', () => {
  const ids = jobs => jobs.map(job => job.id);
  assert.ok(!ids(shown(JOBS, {saved: SAVED, dismissed: ['sre'], only: false})).includes('sre'));
  assert.deepEqual(ids(shown(JOBS, {saved: ['sre', 'infra'], dismissed: ['sre'], only: true})), ['infra']);
  assert.deepEqual(ids(strong(JOBS, {saved: ['devops'], dismissed: ['sre']})), ['cloud', 'infra']);
  assert.deepEqual(toggled(toggled([], 'a'), 'a'), []);
  assert.equal(countOf(STEPS.needs), 3);
});
test('a company has the letters and colour the desktop gives it', () => {
  assert.deepEqual(logoOf('Larch Robotics').text, 'LR');
  assert.deepEqual(logoOf('Acme').text, 'AC');
});
test('every icon a screen asks for is there in the three sizes', () => {
  const files = new Set(readdirSync(new URL('../assets/icons', import.meta.url)));
  for (const [, name] of read('screens/icons.js').matchAll(/icons\/([\w-]+)\.png/g)) for (const size of ['', '@2x', '@3x']) assert.ok(files.has(`${name}${size}.png`), name + size);
});
test('VoiceOver can reach Save and Dismiss on a job card: they are the card\'s actions, and the card opens the job', () => {
  const card = read('screens/Jobs.js').split('{list.map(job => (')[1].split('</Pressable>))}')[0];
  assert.match(card, /<Pressable key=\{job\.id\} accessibilityRole="button" onPress=\{\(\) => openJob\(job\)\}/);
  assert.match(card, /accessibilityActions=\{\[\{name: 'save', label: saved\.includes\(job\.id\) \? 'Saved' : 'Save'\}, \{name: 'dismiss', label: 'Dismiss'\}\]\}/);
  assert.match(card, /actionName === 'save' \? save\(job\.id\) : nativeEvent\.actionName === 'dismiss' \? dismiss\(job\.id\)/);
  assert.ok(!/<IconButton|<Button/.test(card), 'nothing else on the card is pressed');
});
test('Back from a job returns to the same place in the list: the list stays on the screen underneath', () => {
  const home = read('screens/Home.js');
  assert.match(home, /<View style=\{\[styles\.grow, open && \{display: 'none'\}\]\}>\{screens\[tab\]\(\)\}<\/View>/);
  assert.match(home, /\{open \? <Job [^\n]*\/> : null\}/);
});
test('the search ignores capitals and accents, and looks at title, company and place', () => {
  const jobs = [{id: 'a', title: 'Réceptionniste', company: 'Northwind', place: 'Zürich'}, {id: 'b', title: 'Accounts Clerk', company: 'Café Lumière', place: 'Genève'}, {id: 'c', title: 'Driver', company: 'Quarry', place: ''}];
  const ids = query => found(jobs, query).map(job => job.id);
  assert.deepEqual(ids('zurich'), ['a']);
  assert.deepEqual(ids('ZÜRICH'), ['a']);
  assert.deepEqual(ids('receptio'), ['a']);
  assert.deepEqual(ids('cafe lumiere'), ['b']);
  assert.deepEqual(ids('clerk geneve'), ['b'], 'every word, wherever it stands');
  assert.deepEqual(ids('   '), ['a', 'b', 'c']);
  assert.deepEqual(ids('nurse'), []);
});
test('the search also reads the letters that are not a letter with an accent', () => {
  const jobs = [{id: 'a', title: 'Straßenwärter', company: 'Ørsted', place: 'Łódź'}, {id: 'b', title: 'Lærer', company: 'Sœur', place: 'ÆRØ'}];
  const ids = query => found(jobs, query).map(job => job.id);
  assert.deepEqual(ids('strassenwarter orsted lodz'), ['a']);
  assert.deepEqual(ids('STRAẞE'), ['a']);
  assert.deepEqual(ids('laerer soeur aero'), ['b']);
  assert.deepEqual(ids('ørsted'), ['a']);
});
test('the job list has a search field over both of its sources, and says so when nothing matches', () => {
  const home = read('screens/Home.js'), jobs = read('screens/Jobs.js');
  assert.match(home, /\[query, setQuery\] = useState\(''\)/, 'held above the list and the opened job, so it stays');
  assert.match(jobs, /placeholder="Search title, company or place" accessibilityLabel="Search title, company or place"/);
  assert.match(jobs, /const live_ = found\(beside, query\), list = found\(jobs, query\);/);
  assert.match(jobs, /No job matches that\./);
  assert.match(jobs, /keyboardShouldPersistTaps="handled"/, 'a job opens with one press while the keyboard is up');
});
test('opening a job puts the keyboard away: the list with the search field stays underneath', () => {
  const home = read('screens/Home.js');
  assert.match(home, /const openJob = job => \{ Keyboard\.dismiss\(\); setOpen\(job\); \};/);
  assert.ok(!/openJob: setOpen|setOpen\(jobs\.find|setOpen\(item\.job\)/.test(home), 'every way into a job goes through it');
});
test('a job with a field missing does not match the word for nothing', () => {
  const jobs = [{id: 'a', title: 'Clerk', company: 'Quarry'}, {id: 'b', title: 'Driver', company: null, place: undefined}];
  const ids = query => found(jobs, query).map(job => job.id);
  assert.deepEqual([ids('undef'), ids('null'), ids('un')], [[], [], []]);
  assert.deepEqual([ids('clerk quarry'), ids('driver')], [['a'], ['b']]);
});

test('a Dismiss can be undone from a bar over the list, and VoiceOver hears it', () => {
  const home = read('screens/Home.js');
  assert.match(home, /\{undo && !open \? <Undo key=\{undo\} said=\{[^\n]*'Dismissed\.'\} onPress=\{onUndo\} \/> : null\}/);
  assert.match(home, /announceForAccessibility\(said\)/);
  assert.match(home, />\{said\}</);
  assert.match(home, /<Button text="Undo"/);
  assert.match(read('screens/Connect.js'), /undo=\{view\.undo\} onUndo=\{\(\) => at\.undo\(\)\}/);
});
test('the app tells the connection whether a screen reader is on, also when that changes', () => {
  const connect = read('screens/Connect.js');
  assert.match(connect, /AccessibilityInfo\.isScreenReaderEnabled\(\)\.then\(on => at\.reader\(on\)\)/);
  assert.match(connect, /AccessibilityInfo\.addEventListener\('screenReaderChanged', on => at\.reader\(on\)\)/);
});
test('a new job says New on its card, and the list tells the phone it was looked at', () => {
  const jobs = read('screens/Jobs.js');
  assert.match(read('screens/Connect.js'), /lists=\{\{\.\.\.view\.lists, kept: view\.kept, unseen: view\.unseen\}\} looked=\{\(\) => at\.looked\(\)\}/);
  assert.match(read('screens/Home.js'), /unseen=\{unseen\} looked=\{looked\}/);
  assert.match(jobs, /useEffect\(\(\) => \{ looked\?\.\(\); \}, \[there\]\);/);
  assert.equal(jobs.split('<Pill text="New" tone="info" />').length, 3, 'both kinds of card');
});
const row = (id, extra) => ({id, title: `Role ${id}`, company: 'Quarry', job: `job ${id}`, lines: [], ...extra});
const many = {filling: [{rows: [row('f')]}], sent: [{rows: [row('s')]}], needs: [{title: 'One step', count: false, rows: [row('a'), row('b')]}, {title: 'Answer questions', count: true, rows: [row('c'), row('d'), row('e')]}], ready: [{rows: [row('r')]}]};
test('Focus: what waits on the person, the first few with the whole count; filling and sent ask nothing', () => {
  const focus = focusOf(many, []);
  assert.deepEqual(focus.needs.groups.map(group => [group.title, group.rows.map(one => one.id), group.total]), [['One step', ['a', 'b'], 2], ['Answer questions', ['c'], 3]]);
  assert.deepEqual([focus.needs.total, focus.ready.total], [5, 1]);
  assert.deepEqual([...focus.taken].sort(), ['job a', 'job b', 'job c', 'job d', 'job e', 'job r'], 'none of these is offered again as a strong match');
});
test('Focus lists no job twice: with a step under Up next (a reply came, so it was sent), only that step shows', () => {
  const focus = focusOf(many, [{id: 'n', role: 'Role a', company: 'Quarry'}, {id: 'm', role: 'Role r', company: 'Another'}]);
  assert.deepEqual([focus.needs.total, focus.needs.groups[0].rows.map(one => one.id), focus.ready.total], [4, ['b'], 1]);
  assert.equal(focus.taken.has('job a'), true);
});
test('Focus draws them in order: Needs you, Up next, Ready to send, new strong matches', () => {
  const focus = read('screens/Focus.js'), at = text => focus.indexOf(text);
  const order = ['section(\'Needs you\'', '>Up next<', 'section(\'Ready to send\'', 'Strong matches to look at<'].map(at);
  assert.deepEqual([order.includes(-1), [...order].sort((a, b) => a - b)], [false, order]);
  assert.match(focus, /const none = !next\.length && !suggestions\.length && !needs\.total && !ready\.total && !matches\.length && !mail\.length;/, 'never "Nothing needs you" over one that does');
});
test('New matches holds no saved job, as the computer\'s New matches holds the undecided ones only; Saved holds the saved ones', () => {
  const jobs = [{id: 'a'}, {id: 'b'}, {id: 'c'}], ids = only => shown(jobs, {saved: ['b'], dismissed: ['c'], only}).map(job => job.id);
  assert.deepEqual([ids(false), ids(true)], [['a'], ['b']]);
});

test('a row says a place in one short line: the first of the list and how many more, never counting a city\'s own country', () => {
  const countries = 'Austria, Croatia, Denmark, Estonia, Finland, France, Germany, Greece, Ireland, Italy, Latvia, Netherlands, Poland, Portugal, Spain, Switzerland';
  for (const [full, short] of [
    [`Remote (${countries})`, 'Remote · Austria +15'],
    [countries, 'Austria +15'],
    ['Basel, Switzerland', 'Basel, Switzerland'],
    ['Zürich, CH', 'Zürich, CH'],
    ['London, UK; Berlin, Germany; Paris, France', 'London +2'],
    ['Vienna, Austria, Zagreb, Croatia', 'Vienna +1'],
    ['London, Paris, Berlin', 'London +2'],
    ['Austin, Texas, United States', 'Austin'],
    ['City of London, Greater London', 'City of London'],
    ['Remote (Europe)', 'Remote · Europe'],
    ['Remote (Zürich, CH)', 'Remote · Zürich, CH'],
    ['Remote', 'Remote'], ['Geneva', 'Geneva'], ['', ''],
  ]) assert.equal(placeLine(full), short, full);
});
test('only a job that is remote everywhere is said as remote, and the mode is left out only where the place already says it', () => {
  assert.equal(placeLine('Remote (Austria); Berlin, Germany'), 'Austria +1');
  assert.equal(placeLine('Berlin, Germany; Remote (Austria)'), 'Berlin +1');
  assert.equal(placeLine('Remote (Austria); Remote (Spain)'), 'Remote · Austria +1');
  assert.deepEqual([placeLine('Remote (Austria); Remote'), placeLine('Remote; Remote'), placeLine('Remote; Berlin, Germany')], ['Remote · Austria', 'Remote', 'Remote +1']);
  assert.deepEqual([modeSaid('Remote · Austria +1', 'Remote'), modeSaid('Remote', 'Remote'), modeSaid('remote · Europe', 'Remote'), modeSaid('Remote Valley, CA', 'Remote'), modeSaid('Austria +1', 'Remote')], [true, true, true, false, false]);
});
test('text grows only to the top of the iPhone\'s normal slider, and only the shared text and the search box draw it', () => {
  assert.match(read('screens/parts.js'), /export const GROWS = 1\.35;[\s\S]*<Text \{\.\.\.more\} maxFontSizeMultiplier=\{limitOf\(more\.maxFontSizeMultiplier\)\}/);
  assert.match(read('screens/Jobs.js'), /<TextInput maxFontSizeMultiplier=\{GROWS\}/);
  for (const file of readdirSync(new URL('../screens', import.meta.url))) {
    const code = read(`screens/${file}`);
    if (file !== 'parts.js') assert.doesNotMatch(code, /<Text[\s>]/, `${file} draws its own text, which would grow without a limit`);
    for (const [, cap] of code.matchAll(/maxFontSizeMultiplier=\{([^}]*)\}/g)) assert.ok(cap === 'GROWS' || cap === 'limitOf(more.maxFontSizeMultiplier)' || (Number(cap) > 0 && Number(cap) <= 1.35), `${file}: ${cap}`);
  }
});
test('no caller\'s value lifts the text limit: not a larger one, not 0, not a non-number', () => {
  const [, body] = read('screens/parts.js').match(/export const limitOf = asked => (.*);\n/), limitOf = new Function('asked', 'GROWS', `return ${body}`);
  assert.deepEqual([1.2, 1.6, 0, -1, NaN, undefined, null].map(asked => limitOf(asked, 1.35)), [1.2, 1.35, 1.35, 1.35, 1.35, 1.35, 1.35]);
});
