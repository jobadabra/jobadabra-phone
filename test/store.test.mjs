// Guard: privacy, honesty — without it the phone could keep showing what its person took their yes back for, keep it after Disconnect, or show a half-read or old list as the current one.
// The store here is a stand-in for jobadabra-web's /api/phone/store (not built yet; the contract: its server-store design, "The phone's read path"). Every name is made up.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createConnection} from '../lib/connection.mjs';
import {ageLine, awayOf, drawn, freshLine, pickOf} from '../lib/copy.mjs';
import {createStore, listOf} from '../lib/store.mjs';

const settle = () => new Promise(resolve => setTimeout(resolve, 5));
const MADE = '2026-12-31T08:00:00.000Z', NOW = Date.parse(MADE) + 5 * 60_000;
const job = (id, order, more = {}) => ({list: 'jobs', id, order, role: `Role ${id}`, company: 'Example Robotics', place: 'Geneva', mode: '', fit: 82, reason: '', fits: [], check: [], found: '', posted: '', link: `https://example.com/${id}`, about: '', saved: false, ...more});
const full = (items, more = {}) => ({status: 200, ok: true, rev: 'r1', full: true, made: MADE, language: 'en', items, ...more});
const same = {status: 200, ok: true, rev: 'r1', full: false, made: MADE, language: 'en', items: []};

/** The store behind `call`: `replies` are given in turn, the last one again and again. */
function server(...replies) {
  const s = {asked: [], replies, now: NOW};
  s.call = async (method, path) => { s.asked.push(path); return s.replies.length > 1 ? s.replies.shift() : s.replies[0]; };
  s.store = createStore({call: s.call, now: () => s.now});
  return s;
}
const ids = store => store.lists()?.jobs.map(one => one.id);

test('a full answer is everything, in the server\'s order; "nothing changed" keeps it; the next full one replaces it', async () => {
  const s = server(full([job('b', 1), job('a', 0), {list: 'focus', id: 'f-1', order: 0, title: 'Reply', company: 'Example Robotics'}], {rev: 'r 1&x'}), {...same, rev: 'r 1&x'}, full([job('c', 0)], {rev: 'r2'}));
  assert.equal(await s.store.see('t'), 'changed');
  assert.deepEqual([ids(s.store), s.store.lists().focus.length], [['a', 'b'], 1]);
  assert.equal(await s.store.see('t'), undefined);
  assert.deepEqual([ids(s.store), s.asked], [['a', 'b'], ['store', 'store?after=r%201%26x']]);
  assert.equal(await s.store.see('t'), 'changed');
  assert.deepEqual(ids(s.store), ['c']);
});
test('switched off (404) or an odd answer: nothing of the store is shown, and our site is asked again only after ten minutes', async () => {
  for (const reply of [{status: 404, ok: false, error: 'not found'}, {status: 200}, {status: 401}, same]) {
    const s = server(reply);
    await s.store.see('t'); await s.store.see('t');
    assert.deepEqual([s.store.lists(), s.asked.length], [null, 1], String(reply.status));
    s.now += 10 * 60_000; await s.store.see('t');
    assert.equal(s.asked.length, 2);
  }
});
test('switched off for a while: what was read is kept and comes back when the site offers it again', async () => {
  const s = server(full([job('a', 0)]), {status: 404}, same);
  await s.store.see('t');
  assert.equal(await s.store.see('t'), 'changed');
  assert.equal(s.store.lists(), null);
  s.now += 10 * 60_000;
  assert.equal(await s.store.see('t'), 'changed');
  assert.deepEqual([ids(s.store), s.asked.at(-1)], [['a'], 'store?after=r1']);
});
test('too many requests or a server error: what is shown stays, and our site is asked again after a minute', async () => {
  for (const status of [429, 500, 502, 503]) {
    const s = server(full([job('a', 0)]), {status}, same);
    await s.store.see('t');
    assert.equal(await s.store.see('t'), undefined);
    assert.deepEqual([ids(s.store), await s.store.see('t'), s.asked.length], [['a'], undefined, 2], String(status));
    s.now += 60_000; await s.store.see('t');
    assert.equal(s.asked.length, 3);
  }
});
test('the app comes back to the front: a phone allowed meanwhile is asked about at once, not ten minutes later', async () => {
  const s = server({status: 403, ok: false, error: 'not allowed'}, full([job('a', 0)]));
  await s.store.see('t');
  await s.store.see('t');
  assert.equal(s.asked.length, 1);
  s.store.retry();
  assert.equal(await s.store.see('t'), 'changed');
  assert.deepEqual(ids(s.store), ['a']);
});
/** Looks every second for `seconds`; -> the second of each ask. */
async function asksOver(s, seconds) {
  const at = [];
  for (let second = 0; second <= seconds; second++) { const had = s.asked.length; s.now = NOW + second * 1000; await s.store.see('t'); if (s.asked.length > had) at.push(second); }
  return at;
}
test('not given access yet: asked again after 15 s, 30 s, 1, 2 and 5 minutes, then only every 10', async () => {
  for (const error of ['not allowed', 'no consent']) {
    const s = server({status: 403, ok: false, error});
    assert.deepEqual(await asksOver(s, 1725), [0, 15, 45, 105, 225, 525, 1125, 1725], error);
  }
});
test('the quick asks start over when the app is opened again, when the pairing changes, and after access was had and taken away', async () => {
  const no = {status: 403, ok: false, error: 'not allowed'};
  for (const again of ['retry', 'clear']) {
    const s = server(no);
    await asksOver(s, 600);
    s.store[again]();
    const had = s.asked.length;
    for (const [second, asked] of [[601, 1], [615, 1], [616, 2]]) { s.now = NOW + second * 1000; await s.store.see('t'); assert.equal(s.asked.length - had, asked, `${again} at ${second}`); }
  }
  const s = server(no, no, no, full([job('a', 0)]), no);
  await asksOver(s, 105);   // three refusals, then given at the fourth ask
  assert.deepEqual(ids(s.store), ['a']);
  for (const [second, asked] of [[106, 5], [120, 5], [121, 6]]) { s.now = NOW + second * 1000; await s.store.see('t'); assert.equal(s.asked.length, asked, `at ${second}`); }
});
test('every tab says how old the computer\'s last send is, not when our server last answered', () => {
  const got = new Date(NOW + 60 * 60_000).toISOString(), now = Date.parse(got);
  assert.equal(ageLine({made: MADE, got, stored: true}, now), freshLine(MADE, now));
  assert.equal(ageLine({made: '', got, stored: true}, now), 'Updated just now', 'jobs the server built before the computer ever sent');
  assert.equal(ageLine({made: MADE, got: '', stored: false}, now), freshLine(MADE, now));
  assert.equal(ageLine({made: '', got: '', stored: false}, now), '');
  const screen = readFileSync(new URL('../screens/Connect.js', import.meta.url), 'utf8') + readFileSync(new URL('../screens/Home.js', import.meta.url), 'utf8');
  assert.ok(screen.includes('fresh={ageLine(view)}') && !screen.includes('focusFresh') && !screen.includes('view.got'));
});
test('the yes taken back, or a phone not given the account\'s copy: what was read is dropped and read again from the start', async () => {
  for (const error of ['no consent', 'not allowed']) {
    const s = server(full([job('a', 0)]), {status: 403, ok: false, error}, full([]));
    await s.store.see('t');
    assert.equal(await s.store.see('t'), 'changed');
    assert.equal(s.store.lists(), null, error);
    s.now += 10 * 60_000; await s.store.see('t');
    assert.equal(s.asked.at(-1), 'store');
  }
});
test('"later" and no network keep what was read; only our site\'s own word says disconnected', async () => {
  const s = server(full([job('a', 0)]), {status: 0}, {status: 503, ok: false, error: 'later'}, {status: 410, ok: false, error: 'disconnected'});
  await s.store.see('t');
  for (let look = 0; look < 2; look++) { assert.equal(await s.store.see('t'), undefined); assert.deepEqual(ids(s.store), ['a']); }
  s.now += 60_000;
  assert.equal(await s.store.see('t'), 'disconnected');
});
test('an answer still on its way when the connection ended is not taken', async () => {
  let answer;
  const store = createStore({call: () => new Promise(resolve => { answer = resolve; })});
  const seen = store.see('t'); store.clear(); answer(full([job('a', 0)])); await seen;
  assert.equal(store.lists(), null);
});
test('an item this app cannot draw is left out, not the list, and a missing word is empty, not "undefined"', async () => {
  const s = server(full([job('a', 0, {company: undefined, fits: 'x', fit: 'high'}), {list: 'jobs', id: 'b'}, {list: 'secrets', id: 'c'}, null]));
  await s.store.see('t');
  assert.deepEqual(s.store.lists().jobs.map(one => [one.id, one.company, one.fits, one.fit]), [['a', '', [], null]]);
});
test('jobs the server built show also before the computer ever pushed; an empty new store shows nothing', async () => {
  for (const [items, shown] of [[[job('a', 0)], true], [[], false]]) {
    const s = server(full(items, {made: ''}));
    await s.store.see('t');
    assert.equal(!!s.store.lists(), shown);
  }
});

/** A connected phone: its copy made at `copied`, and a store answering `reply`. */
async function phone(copied, reply, now = NOW, applying = [], jobs = [job('computer', 0, {id: 'computer'})]) {
  const copy = {version: 1, made: copied, language: 'en', focus: [], jobs, applying};
  const w = {reply, down: false, kept: [], file: JSON.stringify({n: 1, key: 'k', copy: 'locked'})};
  const call = async (method, path) => {
    if (w.down) return {status: 0};
    if (path.startsWith('lists')) return w.lists || {status: 200, n: 1, same: true};
    if (path.startsWith('store')) return w.reply;
    return {status: 404};
  };
  const keys = {load: async () => JSON.stringify({now: {id: 'i', token: 't', name: 'n', hello: 'h', key: 'k', n: 1}, next: null, leaving: []}), save: async text => { w.kept.push(text); }, kept: async () => w.file, openCopy: async () => JSON.stringify(copy), keep: async (name, text) => { w.file = text; w.kept.push(text); }, forget: async () => {}, random: count => new Uint8Array(count), lockPress: async () => new Uint8Array(8)};
  const c = createConnection({keys, call, now: () => now});
  await c.load(); await c.tick(); await settle();
  return Object.assign(c, {w});
}
const shownIds = c => c.view().lists.jobs.map(one => one.id);

test('a connected phone shows the store\'s lists', async () => {
  const newer = await phone('2026-12-30T08:00:00.000Z', full([job('server', 0)]));
  assert.deepEqual([shownIds(newer), newer.view().stored, newer.view().made, newer.view().got], [['server'], true, MADE, new Date(NOW).toISOString()]);
});
const row = (id, step) => ({list: 'applying', id, order: 0, role: `Role ${id}`, company: 'Example Robotics', place: '', fit: null, step, section: '', mark: '', sent: step === 'sent' ? '2026-12-31' : '', form: ''});
test('lists are never replaced by older ones: a copy newer than the server\'s, by a second, stays; equal or newer from the server wins', async () => {
  for (const [copied, stored] of [['2026-12-31T08:00:01.000Z', false], ['2026-12-31T08:00:00.000Z', true], ['2026-12-31T07:59:59.000Z', true]]) {
    const c = await phone(copied, full([job('server', 0), row('x', 'sent')]), NOW + 2 * 86400_000);
    assert.deepEqual([c.view().stored, shownIds(c), c.view().lists.steps.sent[0].rows.map(one => one.id)], [stored, [stored ? 'server' : 'computer'], ['x']], copied);
  }
});
test('a copy dated in the future is not newer, so a wrong clock cannot keep the phone on it; a minute ahead still counts', async () => {
  for (const [copied, stored] of [['2026-12-31T09:00:00.000Z', true], ['2026-12-31T08:06:00.000Z', false]]) {
    const c = await phone(copied, full([job('server', 0)]));   // the phone's clock reads 08:05
    assert.equal(c.view().stored, stored, copied);
  }
});
test('pushes to the store failed for hours while the copy went on: the copy is shown, with what the server knows was sent', async () => {
  const c = await phone('2026-12-31T13:00:00.000Z', full([job('server', 0), row('a', 'sent'), row('b', 'needs')]), Date.parse('2026-12-31T13:05:00.000Z'), [row('a', 'ready'), row('c', 'ready')]);
  const {steps} = c.view().lists, of = step => step.flatMap(group => group.rows.map(one => one.id));
  assert.deepEqual([shownIds(c), c.view().stored, of(steps.ready), of(steps.sent), of(steps.needs)], [['computer'], false, ['c'], ['a'], []]);
});
test('a copy with no date, or an unreadable one, does not beat the server\'s dated lists', async () => {
  for (const copied of ['', 'soon', undefined]) assert.equal((await phone(copied, full([job('server', 0)]))).view().stored, true, String(copied));
});
test('a Save pressed on this phone stays shown while the copy is on the screen', async () => {
  const c = await phone('2026-12-31T08:00:01.000Z', full([job('server', 0)]));
  await c.press('save', 'computer');
  assert.deepEqual([c.view().stored, c.view().lists.saved], [false, ['computer']]);
});
test('a moved account shows the server\'s lists, however new a copy is', async () => {
  const c = await phone('2026-12-31T08:04:00.000Z', full([job('server', 0)], {moved: true}));
  await c.tick(); await settle();
  assert.deepEqual(shownIds(c), ['server']);
});
test('a change of source with the same jobs draws the same rows in the same order, so nothing jumps', () => {
  const jobs = [job('a', 0), job('b', 1, {saved: true})], held = {made: MADE, got: MADE, focus: [], applying: [], jobs: listOf(jobs, 'jobs')};
  const copy = {made: '2026-12-31T08:00:01.000Z', focus: [], applying: [], jobs: listOf(jobs, 'jobs')};
  const rows = one => { const d = drawn(pickOf(copy, one, NOW).shown, [], NOW); return [d.jobs, d.saved]; };
  assert.deepEqual(rows(held), rows({...held, made: copy.made}));
  assert.match(readFileSync(new URL('../screens/Home.js', import.meta.url), 'utf8'), /jobs\.find\(job => job\.id === open\.id\) \|\| open/, 'the opened job stays when the other source has not got it');
});
test('a store the computer never pushed to leaves its copy on the screen', async () => {
  const c = await phone(MADE, full([job('server', 0)], {made: ''}));
  assert.deepEqual([shownIds(c), c.view().stored], [['computer'], false]);
});
test('where the site does not offer the store, the phone is as it was', async () => {
  const c = await phone(MADE, {status: 404, ok: false, error: 'not found'});
  assert.deepEqual([shownIds(c), c.view().stored, c.view().offline, c.view().away], [['computer'], false, false, null]);
});
test('offline, the store\'s lists stay with their age; nothing of the store is written to the phone; disconnected, everything goes', async () => {
  const c = await phone('2026-12-30T08:00:00.000Z', full([job('server', 0)]));
  c.w.down = true; await c.tick(); await c.tick(); await settle();   // offline is said at the second miss
  assert.deepEqual([shownIds(c), c.view().offline], [['server'], true]);
  await c.press('save', 'server');
  assert.deepEqual(c.view().lists.saved, ['server'], 'a job only the store holds can still be saved');
  assert.ok(!c.w.kept.some(text => text.includes('Example Robotics')));
  c.w.down = false; c.w.reply = {status: 410, error: 'disconnected'}; await c.tick(); await settle();
  assert.deepEqual([c.view().screen, c.view().lists, c.view().made], ['stopped', null, '']);
});
const DETAILS = {reason: 'Your daily stack', fits: ['Kubernetes'], check: ['German'], about: 'Run the platform.', salary: 'CHF 120k', does: ['On call']};
const detailsOf = c => { const [one] = c.view().lists.jobs; return [one.why, one.fits, one.check, one.about, one.does, one.facts]; };
test('the store\'s job with no details has the ones from the computer\'s copy, by the job\'s id; fit and saved stay the store\'s', async () => {
  // Why (a real iPhone, 1 January 2027): before the move the computer never sends a job's reason or posting to the account's copy, so the opened job was empty.
  const c = await phone('2026-12-31T07:00:00.000Z', full([job('a', 0, {fit: 92})]), NOW, [], [job('a', 0, {...DETAILS, fit: 70, saved: true}), job('other', 1, {about: 'Not this one.'})]);
  assert.deepEqual(detailsOf(c), ['Your daily stack', ['Kubernetes'], ['German'], 'Run the platform.', ['On call'], [['Salary', 'CHF 120k']]]);
  assert.deepEqual([c.view().stored, c.view().lists.jobs.map(one => [one.id, one.fit]), c.view().lists.saved], [true, [['a', 92]], []]);
  assert.ok(!c.w.kept.some(text => text.includes('Run the platform.')), 'nothing new is written');
});
test('what the store does say is not replaced by the copy\'s', async () => {
  const c = await phone('2026-12-31T07:00:00.000Z', full([job('a', 0, {reason: 'Newer reason', about: 'Newer posting'})]), NOW, [], [job('a', 0, DETAILS)]);
  assert.deepEqual(detailsOf(c).slice(0, 4), ['Newer reason', ['Kubernetes'], ['German'], 'Newer posting']);
});
test('a copy that is deleted, and a Disconnect, take its details with them', async () => {
  const deleted = await phone('2026-12-31T07:00:00.000Z', full([job('a', 0)]), NOW, [], [job('a', 0, DETAILS)]);
  deleted.w.lists = {status: 200, ok: true, n: 0};
  await deleted.tick(); await settle(); await deleted.tick(); await settle();
  assert.deepEqual(detailsOf(deleted), ['', [], [], '', [], []]);
  const ended = await phone('2026-12-31T07:00:00.000Z', full([job('a', 0)]), NOW, [], [job('a', 0, DETAILS)]);
  ended.w.lists = {status: 410, error: 'disconnected'};
  await ended.tick(); await settle();
  assert.equal(ended.view().lists, null);
});
test('the store may hold 130 jobs: up to 100 saved and at least 30 not yet decided on', async () => {
  const s = server(full(Array.from({length: 140}, (_, n) => job(`j${n}`, n))));
  await s.store.see('t');
  assert.equal(s.store.lists().jobs.length, 130);
});
test('how long ago, and lists over a day old are said to be old even with Always on off', () => {
  const at = minutes => freshLine(MADE, Date.parse(MADE) + minutes * 60_000);
  assert.deepEqual([at(0), at(12), at(59), freshLine('')], ['Updated just now', 'Updated 12 min ago', 'Updated 59 min ago', '']);
  assert.match(at(3 * 24 * 60), /^Updated \d{1,2} [A-Z][a-z]{2} \d\d:\d\d$/);
  const later = Date.parse(MADE) + 2 * 86400_000;
  assert.equal(awayOf(null, MADE, later, true).title, 'Nothing from your computer since 31 Dec');
  assert.equal(awayOf(null, MADE, later), null);
});
test('nothing about the store is logged or written', () => {
  const source = readFileSync(new URL('../lib/store.mjs', import.meta.url), 'utf8');
  assert.ok(!/console\.|keys\.|AsyncStorage|FileSystem/.test(source));
});

/** A phone already connected, whose account has moved (`moved: true` on the store's answers). `answers`: what our site says, by path; 0 = no internet. */
function livePhone(answers, file = {text: ''}) {
  const asked = [], sent = [];
  const s = {asked, sent, file, answers, now: NOW, forgot: 0};
  const saved = JSON.stringify({now: {id: 'p', name: 'n', token: 't', key: 'k'}, next: null, leaving: []});
  const keys = {load: async () => file.known || saved, save: async text => { file.known = text; }, kept: async () => s.file.text || null, keep: async (_, text) => { s.file.text = text; },
    forget: async () => { s.file.text = ''; s.forgot++; }, random: n => new Uint8Array(n).fill(++s.count), hmac: () => new Uint8Array(32), sha256: () => new Uint8Array(32)};
  s.count = 0;
  s.call = async (method, path, {body} = {}) => { asked.push(path); if (body) sent.push(body); const key = Object.keys(s.answers).find(each => path.startsWith(each)); if (typeof s.answers[key] === 'function') return s.answers[key](body); return s.answers[key] || {status: 404}; };
  s.phone = createConnection({keys, call: s.call, now: () => s.now});
  s.look = async () => { await s.phone.tick(); await settle(); };
  return s;
}
const FOCUS = {status: 200, ok: true, rev: 'f1', items: [{kind: 'reply', title: 'Reply to Quarry', company: 'Quarry', line: '', due: '', tone: 'info', button: '', link: '', job: ''}]};
const ONLINE = {store: full([job('a', 0)], {moved: true}), '/api/store/focus': FOCUS};

test('live: only our server is read, Focus is the site\'s own, and nothing says "from your computer"', async () => {
  const s = livePhone(ONLINE);
  await s.phone.load(); await s.look();
  const view = s.phone.view();
  assert.deepEqual([view.lists.jobs.map(one => one.id), view.lists.next.map(one => one.title), view.made, view.away, view.live, view.asOf], [['a'], ['Reply to Quarry'], '', null, null, '']);
  s.asked.length = 0;
  s.now += 20_000; await s.look();
  assert.deepEqual(s.asked, ['store?after=r1', `/api/store/focus?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`, 'live']);   // `live`: Always on's new e-mails, which no record holds while the computer is off
});
test('live: a computer that has sent nothing for over a day is said, as its Applying rows stand since then; not from a kept answer', async () => {
  const first = livePhone(ONLINE);
  first.now = NOW + 3 * 86_400_000;
  await first.phone.load(); await first.look();
  assert.equal(first.phone.view().away?.title, awayOf(null, MADE, first.now, true).title);
  const again = livePhone({store: {status: 0}}, first.file);
  again.now = first.now;
  await again.phone.load(); await again.look(); await again.look();
  assert.deepEqual([again.phone.view().lists.jobs.length, again.phone.view().away], [1, null]);
});
test('live: a Dismiss or unsave the account refuses is said on the job, not undone in silence', async () => {
  for (const what of ['dismiss', 'unsave']) {
    const s = livePhone({store: full([{...job('a', 0), saved: what === 'unsave'}], {moved: true}), '/api/store/focus': FOCUS, act: {status: 409, ok: false, error: 'sent'}});
    await s.phone.load(); await s.look();
    await s.phone.press(what, 'a'); s.phone.left(); await settle();
    assert.equal(s.sent.length, 1);
    assert.deepEqual([s.phone.view().kept, s.phone.view().lists.dismissed], [{a: what}, []]);
  }
});
test('live: with no internet the last answer shows after a restart, marked with its time', async () => {
  const first = livePhone(ONLINE);
  await first.phone.load(); await first.look();
  const again = livePhone({store: {status: 0}}, first.file);
  again.now = NOW + 3_600_000;
  await again.phone.load(); await again.look(); await again.look();
  const view = again.phone.view();
  assert.deepEqual([view.offline, view.lists.jobs.map(one => one.id), view.lists.next.length], [true, ['a'], 1]);
  assert.match(ageLine(view), /^As of \d{1,2} \w{3}, \d\d:\d\d$/);
});
test('live: the yes taken back or this phone disconnected removes what was kept', async () => {
  for (const reply of [{status: 401}, {status: 403, ok: false, error: 'no consent'}, {status: 410, ok: false, error: 'disconnected'}]) {
    const s = livePhone(ONLINE);
    await s.phone.load(); await s.look();
    assert.ok(s.file.text);
    s.answers = {store: reply};
    s.now += 61_000; await s.look();
    assert.deepEqual([s.file.text, s.phone.view().lists], ['', null], String(reply.status));
  }
});
test('live: Save is written straight to the database; "gone" ends it, no internet keeps it', async () => {
  const s = livePhone({...ONLINE, act: {status: 0}});
  await s.phone.load(); await s.look();
  await s.phone.press('save', 'a'); await settle();
  assert.deepEqual([s.sent.at(-1).what, s.sent.at(-1).job, s.phone.view().lists.saved], ['save', 'a', ['a']]);
  s.answers = {...ONLINE, act: {status: 200, ok: true, rev: 'r2'}};
  await s.look();
  assert.equal(s.sent.length, 2);
  assert.equal(s.sent[0].opId, s.sent[1].opId);
  s.answers = {...ONLINE, act: {status: 404, error: 'gone'}};
  await s.phone.press('save', 'a'); await settle(); await s.look();
  assert.equal(s.sent.length, 3);
  assert.deepEqual(s.phone.view().lists.saved, []);
});
test('an answer without `moved` is the old way: the copy is asked for and nothing of the server\'s is kept; moving back removes what was', async () => {
  const old = livePhone({store: full([job('a', 0)]), lists: {status: 200, ok: true, n: 0}});
  await old.phone.load(); await old.look(); old.now += 20_000; await old.look();
  assert.ok(old.asked.includes('lists?after=0') && !old.asked.includes('/api/store/focus'));
  assert.equal(old.file.text, '');
  const back = livePhone(ONLINE);
  await back.phone.load(); await back.look();
  assert.ok(back.file.text);
  back.answers = {store: full([job('a', 0)], {rev: 'r2'}), lists: {status: 200, ok: true, n: 0}};
  back.now += 61_000; await back.look();
  assert.equal(back.file.text, '');
});
test('Save and Dismiss of one job pressed with no internet end as the last one pressed', async () => {
  for (const order of [['save', 'dismiss'], ['dismiss', 'save'], ['save', 'unsave', 'dismiss', 'save']]) {
    const s = livePhone({...ONLINE, act: {status: 0}});
    await s.phone.load(); await s.look();
    for (const what of order) { await s.phone.press(what, 'a'); await settle(); }
    s.phone.left(); await settle();
    s.sent.length = 0;
    s.answers = {...ONLINE, act: {status: 200, ok: true, rev: 'r2'}};
    await s.look(); await settle();
    assert.equal(s.sent.at(-1)?.what, order.at(-1), order.join(' '));
    assert.equal(s.sent.filter(one => one.what !== order.at(-1)).length, 0, 'nothing pressed before it arrives after it');
  }
});

test('while the account is being moved on our server, the last lists stay and say when they are from; after it, nothing is said again', async () => {
  const s = livePhone({...ONLINE});
  await s.phone.load(); await s.look();
  const before = s.phone.view().lists;
  assert.equal(s.phone.view().asOf, '');
  s.answers = {store: {status: 503, ok: false, error: 'moving'}};
  s.now += 61_000; await s.look(); await s.look();
  assert.deepEqual(s.phone.view().lists, before);
  assert.match(s.phone.view().asOf, /^As of /);
  s.answers = {...ONLINE}; s.now += 61_000; await s.look();
  assert.equal(s.phone.view().asOf, '');
});
test('live: Done takes the step off at once, can be undone, waits for a connection and then says what happened', async () => {
  const step = (app, kind) => ({kind, app, title: `${kind} Quarry`, company: 'Quarry', line: '', due: '', tone: 'bad', button: '', link: '', job: ''});
  const s = livePhone({...ONLINE, '/api/store/focus': {status: 200, ok: true, rev: 'f1', items: [step('app-1', 'reply'), step('app-2', 'follow_up'), step('app-3', 'prepare')]}, act: {status: 0}});
  await s.phone.load(); await s.look();
  const next = () => s.phone.view().lists.next;
  assert.deepEqual(next().map(one => [one.app, one.done]), [['app-1', 'replied'], ['app-2', 'followed_up'], ['app-3', undefined]], 'an interview has no Done');
  await s.phone.press('replied', 'app-1');
  assert.deepEqual([next().length, s.phone.view().undoing], [2, 'replied']);
  await s.phone.undo(); await settle();
  assert.deepEqual([next().length, s.sent.length], [3, 0], 'taken back before it left');
  await s.phone.press('followed_up', 'app-2'); await s.phone.press('replied', 'app-1');   // the second press sends the first on its way
  await settle();
  assert.equal(next().length, 1);
  assert.deepEqual([s.sent.map(body => [body.what, body.job]).at(-1), next().length], [['followed_up', 'app-2'], 1]);
  s.phone.left(); await settle();
  s.answers = {...s.answers, act: {status: 200, ok: true, rev: 'r2'}}; s.sent.length = 0;
  await s.look();
  assert.deepEqual(s.sent.map(body => [body.what, body.job]), [['followed_up', 'app-2'], ['replied', 'app-1']]);
});
test('live: an interview is cancelled as on the Mac, taking only its own row; an offer offers its posting, no Dismiss yet', async () => {
  const step = (app, kind) => ({kind, app, title: `${kind} Quarry`, company: 'Quarry', line: '', due: '', tone: 'bad', button: 'Open email', link: 'https://mail.google.com/m', job: 'https://jobs.example/1'});
  const s = livePhone({...ONLINE, '/api/store/focus': {status: 200, ok: true, rev: 'f1', items: [step('app-1', 'offer'), step('app-2', 'reply'), step('app-2', 'prepare')]}, act: {status: 0}});
  await s.phone.load(); await s.look();
  const next = () => s.phone.view().lists.next, rows = () => next().map(one => one.title);
  assert.deepEqual(next().map(one => [one.ways?.map(way => way.label), one.posting]), [[[], 'https://jobs.example/1'], [[], 'https://jobs.example/1'], [['Dismiss interview'], 'https://jobs.example/1']]);
  assert.match(next()[2].ways[0].ask, /^Dismiss the interview with Quarry\?\n\n.*logged as cancelled\. The job itself stays as it is\.$/);
  await s.phone.press('withdraw', 'app-1'); await s.phone.press('interview_cancelled', 'app-1'); await settle();
  assert.deepEqual([rows().length, s.sent.length], [3, 0], 'a row without that way out takes no such press');
  await s.phone.press('interview_cancelled', 'app-2'); await settle();
  assert.deepEqual([rows(), s.phone.view().undoing], [['offer Quarry', 'reply Quarry'], 'interview_cancelled'], 'the reply stays');
  await s.phone.undo(); await settle();
  assert.deepEqual([rows().length, s.sent.length], [3, 0], 'taken back before it left');
  await s.phone.press('interview_cancelled', 'app-2'); await s.phone.press('replied', 'app-2'); s.phone.left(); await settle();
  assert.deepEqual(rows(), ['offer Quarry']);
  s.answers = {...s.answers, act: {status: 200, ok: true, rev: 'r2'}}; s.sent.length = 0;
  await s.look();
  assert.deepEqual(s.sent.map(body => [body.what, body.job]), [['interview_cancelled', 'app-2'], ['replied', 'app-2']], 'a Done after it does not swallow the cancel');
});
test('live: the Suggestions rows have the Mac\'s buttons, and each press is written by the application\'s id', async () => {
  const step = (app, kind, more = {}) => ({kind, app, title: `${kind} Quarry`, company: 'Quarry', line: '', due: '', tone: 'warn', button: '', link: '', job: '', applied: true, ...more});
  const items = [step('app-1', 'reply', {applied: false}), step('app-2', 'happened'), step('app-3', 'details'), step('app-4', 'feedback', {link: 'https://mail.google.com/m'}), step('app-5', 'feedback_wait'), step('app-6', 'follow_up'), step('app-7', 'kind_of_next_year')];
  const s = livePhone({...ONLINE, '/api/store/focus': {status: 200, ok: true, rev: 'f1', items}, act: {status: 200, ok: true, rev: 'r2'}});
  await s.phone.load(); await s.look();
  const lists = () => s.phone.view().lists, by = name => lists()[name].map(one => [one.kind, ...(one.acts || []).map(act => act.text), ...(one.ways || []).map(way => way.label)]);
  assert.deepEqual(by('next'), [['reply', 'Dismiss'], ['follow_up', 'I’m out: withdraw'], ['kind_of_next_year']], 'an unknown kind is drawn, with no press of its own');
  assert.deepEqual(by('suggestions'), [['happened', 'Yes, it happened', 'No', 'I’m out: withdraw'], ['details', 'Skip', 'I’m out: withdraw'], ['feedback', 'Ask for feedback', 'Dismiss'], ['feedback_wait', 'Dismiss']]);
  assert.deepEqual([lists().suggestions[2].mail, lists().suggestions[2].button], ['https://mail.google.com/m', '']);
  s.sent.length = 0;
  await s.phone.press('dismiss', 'app-1'); await s.phone.press('interview_held', 'app-2', 'Met the team'); await s.phone.press('details_skipped', 'app-3'); await s.phone.press('feedback_request', 'app-4');
  await s.phone.press('feedback_skip', 'app-5'); await s.phone.press('withdraw', 'app-6'); s.phone.left(); await settle(); await s.look(); await s.look();
  // One that can be undone leaves once its Undo is over, so the order is not the order pressed.
  assert.deepEqual(s.sent.map(body => [body.job, body.what, body.notes]).sort(), [['app-1', 'dismiss', undefined], ['app-2', 'interview_held', 'Met the team'], ['app-3', 'details_skipped', undefined],
    ['app-4', 'feedback_request', undefined], ['app-5', 'feedback_skip', undefined], ['app-6', 'withdraw', undefined]]);
});
test('live: "Cancelled" after "No" can be undone as a Dismiss can: the row is back and nothing was sent', async () => {
  const item = {kind: 'happened', app: 'app-2', title: 'Interview with Quarry', company: 'Quarry', line: '', due: '', tone: 'warn', button: '', link: '', job: '', applied: true};
  const s = livePhone({...ONLINE, '/api/store/focus': {status: 200, ok: true, rev: 'f1', items: [item]}, act: {status: 200, ok: true, rev: 'r2'}});
  await s.phone.load(); await s.look();
  s.sent.length = 0;
  await s.phone.press('interview_cancelled', 'app-2'); await settle();
  assert.deepEqual([s.phone.view().lists.suggestions.length, s.phone.view().undoing, s.sent.length], [0, 'interview_cancelled', 0], 'gone from the screen, not yet sent');
  await s.phone.undo(); await settle();
  assert.deepEqual([s.phone.view().lists.suggestions.map(one => one.title), s.sent.length], [['Interview with Quarry'], 0]);
});
test('Done is nothing without the live database or a step that names its application', async () => {
  const s = livePhone({...ONLINE, act: {status: 200, ok: true, rev: 'r2'}});
  await s.phone.load(); await s.look(); s.sent.length = 0;
  await s.phone.press('replied', 'nobody'); await settle();
  assert.deepEqual(s.sent, []);
});
test('live: a press our site calls malformed does not hold back the ones after it', async () => {
  const step = app => ({kind: 'reply', app, title: `reply ${app}`, company: 'Quarry', line: '', due: '', tone: 'bad', button: '', link: '', job: ''});
  const s = livePhone({...ONLINE, '/api/store/focus': {status: 200, ok: true, rev: 'f1', items: [step('app-1'), step('app-2')]}, act: {status: 0}});
  await s.phone.load(); await s.look();
  await s.phone.press('replied', 'app-1'); await s.phone.press('replied', 'app-2'); s.phone.left(); await settle();
  s.answers = {...s.answers, act: body => (body.job === 'app-1' ? {status: 400, ok: false, error: 'bad body'} : {status: 200, ok: true, rev: 'r2'})};
  s.sent.length = 0;
  await s.look();
  assert.deepEqual(s.sent.map(body => body.job), ['app-1', 'app-2']);
});
test('live: a 404 keeps a moved account\'s lists, dated, and does not send it back to the copy', async () => {
  const s = livePhone({...ONLINE});
  await s.phone.load(); await s.look();
  const before = s.phone.view().lists, kept = s.file.text;
  s.answers = {...ONLINE, store: {status: 404}}; s.now += 61_000; await s.look();
  assert.deepEqual(s.phone.view().lists, before);
  assert.match(s.phone.view().asOf, /^As of /);
  assert.equal(s.file.text, kept);
});
test('live: a sent Done stays off its step until Focus answers', async () => {
  const step = app => ({kind: 'reply', app, title: `reply ${app}`, company: 'Quarry', line: '', due: '', tone: 'bad', button: '', link: '', job: ''});
  const focus = {status: 200, ok: true, rev: 'f1', items: [step('app-1')]};
  const s = livePhone({...ONLINE, '/api/store/focus': focus, act: {status: 200, ok: true, rev: 'r2'}});
  await s.phone.load(); await s.look();
  await s.phone.press('replied', 'app-1'); s.phone.left(); await settle();
  s.answers = {...s.answers, '/api/store/focus': {status: 500}}; s.now += 61_000; await s.look();
  assert.deepEqual(s.phone.view().lists.next, []);
});

test('a Done stays off the board after a later press on the same job', () => {
  const lists = {applying: [], jobs: [], focus: [], board: {yourMove: {total: 1, items: [{id: 'a', app: 'app-1', title: 'Reply to Quarry', kind: 'reply'}]}, waiting: {items: []}, suggestions: {items: []}}};
  assert.deepEqual(drawn(lists, [{id: '1', what: 'replied', job: 'app-1', at: 1, sent: true}, {id: '2', what: 'interview_cancelled', job: 'app-1', at: 2}], 3).board.yourMove.items, []);
});

// The site's own example of its answer (jobadabra-web test/fixtures/phone-focus-answer.json): made-up jobs.
const BOARD = {status: 200, ok: true, rev: 'f2', ...JSON.parse(readFileSync(new URL('./fixtures/focus-answer.json', import.meta.url), 'utf8'))};
test('live: the board comes with Focus, its rows keep the presses of the same step, and a pressed one leaves', async () => {
  const s = livePhone({...ONLINE, '/api/store/focus': BOARD});
  await s.phone.load(); await s.look();
  const {board} = s.phone.view().lists;
  assert.deepEqual([board.yourMove.total, board.waiting.total, board.suggestions.total], [2, 1, 3]);
  assert.deepEqual(board.yourMove.items.map(item => [item.title, item.done, item.buttons.map(button => button.text)]),
    [['Reply to Quarry Labs', 'replied', ['Open email']], ['Follow up with Alpine Data', 'followed_up', ['Open email']]]);
  // Beside an e-mail button the job is in ⋯ (as #60 has it); a row with nothing but the job keeps its button.
  assert.deepEqual(board.yourMove.items.map(item => item.posting), ['https://jobs.example/a', 'https://jobs.example/b']);
  assert.deepEqual(board.waiting.items[0].buttons.map(button => button.text), ['Open job']);
  // A conversation row the site says nothing about has no press; "Still interested?" has the Mac's Done and Dismiss (2 January 2027).
  assert.deepEqual([board.waiting.items[0], board.suggestions.items[0]].map(item => [item.done, item.ways, item.acts, item.posting]),
    [[undefined, undefined, undefined, undefined], ['replied', [{press: 'withdraw', label: 'Dismiss'}], undefined, 'https://jobs.example/d']]);
  await s.phone.press('replied', 'a'); await s.look();
  const after = s.phone.view().lists.board;
  assert.deepEqual(after.yourMove.items.map(item => item.app), ['b']);
});
test('live: a site that sends no board keeps the view of before, also after it sent one', async () => {
  const s = livePhone({...ONLINE, '/api/store/focus': BOARD});
  await s.phone.load(); await s.look();
  s.answers['/api/store/focus'] = FOCUS;
  s.now += 20_000; await s.look();
  const lists = s.phone.view().lists;
  assert.deepEqual([lists.board, lists.next.map(step => step.title)], [undefined, ['Reply to Quarry']]);
});

test('a moved account has no copy to fill from: the posting\'s facts our server sends are drawn', () => {
  const sent = [{list: 'jobs', id: 'a', order: 0, role: 'Role', salary: '100k', contract: 'Permanent', workload: '100%', seniority: 'Senior', languages: 'English', technologies: 'Go', remote: 'EU', visa: 'No', onCall: 'None', deadline: '2027-02-01', does: ['Run things', 7]}];
  const [job] = drawn(pickOf(null, {made: '', got: '2027-01-02T10:00:00Z', focus: [], applying: [], jobs: listOf(sent, 'jobs')}).shown, []).jobs;
  assert.deepEqual(job.facts.map(([label]) => label), ['Salary', 'Contract', 'Workload', 'Seniority', 'Languages', 'Technologies', 'Remote scope', 'Visa', 'On call', 'Deadline']);
  assert.deepEqual([job.facts[0][1], job.does], ['100k', ['Run things']]);
  assert.equal(job.facts.at(-1)[1], '1 Feb');   // a date as the app writes every date
});

test('a job whose posting says none of it has no facts rows at all', () => {
  const sent = [{list: 'jobs', id: 'a', order: 0, role: 'Role', salary: '', languages: '', deadline: '', does: []}];
  const [job] = drawn(pickOf(null, {made: '', got: '2027-01-02T10:00:00Z', focus: [], applying: [], jobs: listOf(sent, 'jobs')}).shown, []).jobs;
  assert.deepEqual([job.facts, job.does], [[], []]);
});

test('one application\'s page is asked for by its id; anything but a readable job is none', async () => {
  const s = server({status: 200, ok: true, job: {id: 'a 1', role: 'Role', company: 'Quarry', stage: 'Interviewing', link: 'https://jobs.example/1', about: 'Words.', saved: false}}, {status: 404, error: 'gone'}, {status: 0}, {status: 200, ok: true, job: {id: 'x'}});
  const job = await s.store.job('t', 'a 1');
  assert.deepEqual([job.role, job.company, job.stage, job.about], ['Role', 'Quarry', 'Interviewing', 'Words.']);
  assert.deepEqual([await s.store.job('t', 'gone'), await s.store.job('t', 'offline'), await s.store.job('t', 'odd')], [null, null, null]);
  assert.equal(s.asked[0], '/api/store/job?app=a%201');
});

test('an application\'s own page knows whether it was applied to', async () => {
  const {pageOf} = await import('../lib/copy.mjs');
  assert.deepEqual(['', 'Saved', 'Kit ready', 'Recruiter lead', 'Applying', 'Dismissed', 'Closed', 'Applied', 'Interviewing', 'Rejected'].map(stage => pageOf({id: 'a', role: 'Role', stage}).state),
    ['', '', '', '', 'underway', 'underway', 'underway', 'applied', 'applied', 'applied']);
});

// Why (2 January 2027): Withdraw and Dismiss end an application. Each is held like the Jobs screen's Dismiss, so its Undo leaves the stage exactly as it was: nothing was sent.
test('live: Withdraw, Dismiss and Done on a board row can be taken back before anything leaves the phone', async () => {
  const row = (app, kind, applied) => ({id: `${kind}:${app}`, app, kind, applied, title: kind, company: 'Example Robotics', buttons: []});
  const board = {yourMove: {total: 1, items: [row('a', 'their_turn', true)]}, waiting: {total: 1, items: [row('b', 'waiting', false)]}, suggestions: {total: 1, items: [row('c', 'still', false)]}};
  const sent = [];
  const call = async (method, path, {body} = {}) => {
    if (path === 'act') { sent.push(body); return {status: 200, ok: true, rev: 'x'}; }
    if (path.startsWith('store')) return full([], {moved: true, rev: 'r'});
    if (path.startsWith('/api/store/focus')) return {status: 200, ok: true, rev: 'f', items: [], board};
    return {status: 404};
  };
  let file = JSON.stringify({now: {id: 'i', token: 't', name: 'n', hello: 'h', key: 'k', n: 1, moved: true}, next: null, leaving: []}), n = 0;
  const keys = {load: async () => file, save: async text => { file = text; }, kept: async () => null, keep: async () => {}, forget: async () => {}, random: size => new Uint8Array(size).fill(++n), hmac: () => new Uint8Array(32), sha256: () => new Uint8Array(32)};
  const phone = createConnection({keys, call, now: () => NOW, undoMs: 40});
  await phone.load(); await phone.tick(); await settle();
  const shown = () => ['yourMove', 'waiting', 'suggestions'].flatMap(name => phone.view().lists.board[name].items.map(one => one.app));
  assert.deepEqual(shown(), ['a', 'b', 'c']);
  for (const [what, app] of [['withdraw', 'a'], ['dismiss', 'b'], ['withdraw', 'c'], ['replied', 'c']]) {
    await phone.press(what, app); await settle();
    assert.ok(!shown().includes(app) && phone.view().undo, `${what} offers Undo`);
    await phone.undo(); await settle();
    assert.deepEqual([shown(), sent.length], [['a', 'b', 'c'], 0], `${what} taken back`);
  }
  await phone.press('withdraw', 'a'); await new Promise(resolve => setTimeout(resolve, 80));
  assert.deepEqual(sent.map(body => [body.what, body.job]), [['withdraw', 'a']]);
});

// The contract of 2 January 2027 (PHONE-APPLY-PLAN.md): the phone asks only when our site says a computer can take it, and says what the account says became of it.
test('live: Apply is asked of the computer only where our site says one can take it, and the account says what became of it', async () => {
  const live = (canAsk, asks = []) => server(full([job('a', 0), ...asks.map(([id, ask], n) => job(id, n + 1, {ask}))], {moved: true, ...(canAsk && {canAsk: 1})}), {status: 200, ok: true, rev: 'f', items: []});
  const jobs = async s => { await s.store.see('t'); return drawn(pickOf(null, s.store.lists()).shown, []).jobs; };
  assert.equal((await jobs(live(false)))[0].canApply, false, 'no computer said so');
  assert.equal((await jobs(live(true)))[0].canApply, true);
  const asked = await jobs(live(true, [['w', {state: 'waiting'}], ['t', {state: 'taken'}], ['o', {state: 'no', why: 'old'}], ['s', {state: 'no', why: 'sent'}], ['x', {state: 'odd'}], ['e', {state: 'no', why: 'eligible'}]]));
  assert.deepEqual(asked.slice(1).map(one => [one.id, one.waiting, one.canApply, one.refused]), [['w', true, false, ''], ['t', true, false, ''],
    ['o', false, true, 'Your computer didn’t start this in 3 days. Press Apply again.'], ['s', false, false, 'You already applied to this job.'], ['x', false, true, ''], ['e', false, false, 'You may not be eligible for this job. To apply anyway, open it on your computer.']]);
  const own = drawn(pickOf(null, {made: '', got: MADE, focus: [], applying: [], canAsk: 1, jobs: listOf([job('a', 0)], 'jobs')}).shown, [{id: 'p1', what: 'apply', job: 'a', at: Date.parse(MADE)}], Date.parse(MADE));
  assert.deepEqual([own.jobs[0].waiting, own.jobs[0].unsent, own.jobs[0].canApply, own.steps.filling[0].rows[0].job], [true, true, false, 'a'], 'this phone\'s own press, before our site has it');
});

test('live: a job with an Applying row offers no Apply, and "canAsk" is heard also when nothing else changed', async () => {
  const s = server(full([job('a', 0)], {moved: true}), {status: 200, ok: true, rev: 'f', items: []}, {...same, moved: true, canAsk: 1}, {status: 200, ok: true, rev: 'f', items: []});
  await s.store.see('t');
  assert.equal(await s.store.see('t'), 'changed');
  assert.equal(s.store.lists().canAsk, 1);
  const under = drawn({...s.store.lists(), applying: listOf([{list: 'applying', id: 'r', order: 0, role: s.store.lists().jobs[0].role, company: s.store.lists().jobs[0].company, step: 'needs'}], 'applying')}, []);
  assert.equal(under.jobs[0].canApply, false);
});

test('a Cancel keeps a Save on the same job that has not left yet', async () => {
  const {pressed} = await import('../lib/copy.mjs');
  assert.deepEqual(pressed([{id: '1', what: 'save', job: 'a'}], {id: '2', what: 'apply_undo', job: 'a'}).map(one => one.what), ['save', 'apply_undo']);
});

// Why (2 January 2027): the press starts work on another computer later, so a person who changes their mind must be able to stop it from the phone.
test('live: a waiting Apply is taken back: before our site had it, while it waits, and just after a computer took it', async () => {
  const sent = [], one = ask => full([job('a', 0, ask ? {ask} : {})], {moved: true, canAsk: 1, rev: `r-${sent.length}-${ask?.state || 'none'}`});
  const w = {ask: undefined, down: false, undo: {status: 200, ok: true, rev: 'x'}};
  const call = async (method, path, {body} = {}) => {
    if (path === 'act') { if (w.down) return {status: 0}; sent.push(body); if (body.what === 'apply') { w.ask = {state: 'waiting'}; return {status: 200, ok: true, rev: 'x'}; } if (w.undo.status === 200) w.ask = undefined; else w.ask = {state: 'taken'}; return w.undo; }
    if (path.startsWith('store')) return one(w.ask);
    if (path.startsWith('/api/store/focus')) return {status: 200, ok: true, rev: 'f', items: []};
    return {status: 404};
  };
  let file = JSON.stringify({now: {id: 'i', token: 't', name: 'n', hello: 'h', key: 'k', n: 1, moved: true}, next: null, leaving: []}), n = 0;
  const keys = {load: async () => file, save: async text => { file = text; }, kept: async () => null, keep: async () => {}, forget: async () => {}, random: size => new Uint8Array(size).fill(++n), hmac: () => new Uint8Array(32), sha256: () => new Uint8Array(32)};
  let clock = NOW;
  const phone = createConnection({keys, call, now: () => clock});
  const look = async () => { clock += 60_000; await phone.tick(); await settle(); return phone.view().lists.jobs[0]; };
  await phone.load(); await look();

  w.down = true;
  await phone.press('apply', 'a'); await settle();
  assert.deepEqual([phone.view().lists.jobs[0].waiting, phone.view().lists.jobs[0].cancel], [true, true]);
  await phone.cancelApply('a'); await settle();
  assert.equal(phone.view().lists.jobs[0].waiting, false);
  w.down = false; await look();
  assert.deepEqual(sent.map(body => body.what), ['apply_undo'], 'the Apply that never got an answer is not sent');

  await phone.press('apply', 'a'); await settle(); await look();
  const asked = sent.at(-1);
  assert.equal((await look()).cancel, true, 'still offered once our site has it');
  await phone.cancelApply('a'); await settle();
  assert.deepEqual([sent.at(-1).what, sent.at(-1).of], ['apply_undo', asked.opId]);
  assert.deepEqual([(await look()).waiting, (await look()).canApply], [false, true]);

  await phone.press('apply', 'a'); await settle(); await look();
  w.undo = {status: 409, ok: false, error: 'sent'};
  await phone.cancelApply('a'); await settle();
  const after = await look();
  assert.deepEqual([after.waiting, after.cancel, after.canApply, after.refused], [true, false, false, ''], 'taken: shown as it is, with no new words');
});
