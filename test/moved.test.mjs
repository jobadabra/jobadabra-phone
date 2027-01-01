// An account whose data has moved to our database: which source each list is drawn from, and what becomes of a press while it moves and after it moves back.
// Guard: data — without it old lists pass for today's, or a press made on the iPhone is sent twice or lost without a word.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createConnection} from '../lib/connection.mjs';
import {answered, atMove, drawn} from '../lib/copy.mjs';

const NOW = Date.parse('2027-01-05T12:00:00Z'), settle = () => new Promise(resolve => setTimeout(resolve, 5));
const job = (id, role) => ({list: 'jobs', id, order: 0, role, company: 'Quarry', place: 'Bern', mode: '', fit: 80, reason: '', fits: [], check: [], found: '', posted: '', link: '', about: '', saved: false});
const store = (items, more = {}) => ({status: 200, ok: true, rev: 'r1', full: true, made: '2027-01-05T08:00:00Z', language: 'en', items, moved: true, ...more});
const step = (app, title) => ({kind: 'reply', app, title, company: 'Quarry', line: '', due: '', tone: 'bad', button: '', link: '', job: ''});
const ONLINE = {lists: {status: 200, ok: true, n: 0}, store: store([job('a', 'From the database')]), '/api/store/focus': {status: 200, ok: true, rev: 'f1', items: [step('app-1', 'Reply to Quarry')]}, act: {status: 200, ok: true, rev: 'r2'}};
const DOWN = {lists: {status: 0}, store: {status: 0}, '/api/store/focus': {status: 0}, act: {status: 0}};

/** A connected phone between `answers` (first path that starts so) and a protected file that outlives it. */
function phone(answers, disk = {known: JSON.stringify({now: {id: 'p', name: 'n', token: 't', key: 'k'}, next: null, leaving: []}), kept: ''}) {
  const s = {disk, answers, sent: [], asked: [], now: NOW, count: 0};
  const keys = {load: async () => disk.known, save: async text => { disk.known = text; }, kept: async () => disk.kept || null, keep: async (_, text) => { disk.kept = text; },
    forget: async () => { disk.kept = ''; }, random: n => new Uint8Array(n).fill(++s.count), hmac: () => new Uint8Array(32), sha256: () => new Uint8Array(32),
    lockPress: async (_, text) => new TextEncoder().encode(text), openCopy: async () => { throw new Error('no copy is opened for a moved account'); }};
  s.call = async (method, path, {body} = {}) => {
    s.asked.push(path);
    if (method === 'POST') s.sent.push({path, ...body});
    const key = Object.keys(s.answers).find(each => path.startsWith(each));
    return s.answers[key] || {status: 0};
  };
  s.keys = keys;
  s.phone = createConnection({keys, call: s.call, now: () => s.now});
  s.look = async (later = 61_000) => { s.now += later; await s.phone.tick(); await settle(); };
  s.start = async () => { await s.phone.load(); await s.look(0); };
  s.waiting = () => JSON.parse(disk.known).now.presses || [];
  s.seen = () => { const v = s.phone.view(); return {jobs: v.lists?.jobs.map(one => one.title), saved: v.lists?.saved, next: v.lists?.next.map(one => one.title), asOf: v.asOf}; };
  return s;
}
/** What a phone that ran against the database yesterday has on its disk. */
async function yesterday() {
  const s = phone(ONLINE);
  await s.start(); await s.look();
  return s.disk;
}
const FRESH = {jobs: ['From the database'], saved: [], next: ['Reply to Quarry'], asOf: ''};

test('with the computer off every list is the database\'s answer, and no copy is asked for or opened', async () => {
  const s = phone(ONLINE);
  await s.start(); await s.look();
  s.asked.length = 0; await s.look(); await s.look();
  assert.deepEqual(s.seen(), FRESH);
  assert.ok(!s.asked.some(path => path.startsWith('lists')), 'the computer\'s copy is never asked for once the account is known to have moved');
});

test('what was kept from yesterday is never drawn as if it were live', async () => {
  for (const [name, answers] of [['no internet', DOWN], ['a server error', {...DOWN, store: {status: 500}}], ['too many requests', {...DOWN, store: {status: 429}}],
    ['the account is moving', {...DOWN, store: {status: 503, error: 'moving'}}], ['Focus alone fails', {...ONLINE, '/api/store/focus': {status: 500}}]]) {
    const s = phone(answers, await yesterday());
    await s.start(); await s.look();
    assert.deepEqual([s.seen().jobs, /^As of /.test(s.seen().asOf)], [['From the database'], true], name);
    s.answers = ONLINE; await s.look(11 * 60_000);
    assert.equal(s.seen().asOf, '', `${name}: gone with the next answer`);
  }
});

test('a server error while the app is open dates the lists it leaves up', async () => {
  const s = phone(ONLINE);
  await s.start(); await s.look();
  s.answers = {...ONLINE, store: {status: 500}}; await s.look();
  assert.deepEqual([s.seen().jobs, /^As of /.test(s.seen().asOf)], [['From the database'], true]);
});

test('a press while the account moves: shown at once, kept, sent again with the same id until it is taken, and then never again', async () => {
  const s = phone(ONLINE);
  await s.start(); await s.look();
  const moving = {status: 503, error: 'moving'};
  s.answers = {...ONLINE, store: moving, act: moving};
  await s.phone.press('save', 'a'); await s.look(); await s.look();
  assert.deepEqual([s.seen().saved, /^As of /.test(s.seen().asOf), s.waiting().length], [['a'], true, 1]);
  const again = phone(s.answers, s.disk); await again.start();   // the app was closed meanwhile
  assert.deepEqual([again.seen().saved, again.waiting().length], [['a'], 1]);
  again.answers = {...ONLINE, store: store([{...job('a', 'From the database'), saved: true}], {rev: 'r2'})};
  await again.look();
  const tries = again.sent.length;
  await again.look(); await again.look();
  assert.deepEqual([...new Set([...s.sent, ...again.sent].map(one => one.opId))].length, 1);
  assert.deepEqual([again.sent.length - tries, again.waiting(), again.seen().saved], [0, [], ['a']], 'taken once, then never sent again');
});

test('the answer to a written press is lost: it goes again under the same id, which the database writes once', async () => {
  const s = phone(ONLINE);
  await s.start(); await s.look();
  s.answers = {...ONLINE, act: {status: 0}};
  await s.phone.press('save', 'a'); await s.look();
  s.answers = ONLINE; await s.look(); await s.look();
  assert.equal(new Set(s.sent.map(one => one.opId)).size, 1);
  assert.deepEqual(s.waiting(), []);
});

test('moved back before a press was taken: 409 keeps it, and it then goes to the computer once, under the same id', async () => {
  const s = phone(ONLINE);
  await s.start(); await s.look();
  s.answers = {...ONLINE, act: {status: 409, error: 'not here'}, store: {status: 503, error: 'moving'}};
  await s.phone.press('save', 'a'); await s.look();
  assert.deepEqual([s.seen().saved, s.waiting().length], [['a'], 1]);
  s.answers = {...ONLINE, act: {status: 409, error: 'not here'}, store: store([job('a', 'From the database')], {moved: false, rev: 'r9'}), press: {status: 200}, lists: {status: 200, n: 0}};
  await s.look(); await s.look(); await s.look();
  const acted = s.sent.filter(one => one.path === 'act'), handed = s.sent.filter(one => one.path === 'press');
  assert.deepEqual([handed.length, handed[0]?.id], [1, acted[0].opId]);
  assert.deepEqual(s.waiting().map(one => one.sent), [true], 'kept until the computer says it took it');
});

// Presses made before or around a move.
const onDisk = presses => ({known: JSON.stringify({now: {id: 'p', name: 'n', token: 't', key: 'k', moved: false, presses}, next: null, leaving: []}), kept: ''});
const NONE = {status: 200, ok: true, n: 0};

test('the database says the job is under way (409 "sent"): the press goes and the job shows as it is', async () => {
  const s = phone(ONLINE);
  await s.start(); await s.look();
  s.answers = {...ONLINE, act: {status: 409, error: 'sent'}};
  await s.phone.press('save', 'a'); await s.look(); await s.look();
  assert.deepEqual([s.sent.length, s.waiting(), s.seen().saved, s.phone.view().kept], [1, [], [], {}]);
});

for (const [name, press] of [['not sent yet', {}], ['taken by our server', {sent: true}], ['taken by the computer', {sent: true, taken: true}]]) {
  test(`an Apply ${name} when the account moves is dropped with "Finish this on your computer", and never sent by itself, also after the way back`, async () => {
    const s = phone(ONLINE, onDisk([{id: 'press-apply-1', what: 'apply', job: 'a', at: NOW, ...press}]));
    await s.start(); await s.look(); await s.look();
    const shown = () => s.phone.view().lists.jobs[0];
    assert.deepEqual([shown().waiting, shown().refused, shown().canApply, s.phone.view().lists.steps.filling], [false, 'Finish this on your computer', false, []]);
    s.sent.length = 0;
    await s.look(); await s.look();
    s.answers = {...ONLINE, lists: NONE, press: {status: 200}, store: store([job('a', 'From the database')], {moved: false, rev: 'r9'})};
    s.phone.left(); await s.look(); await s.look(); await s.look();
    assert.deepEqual(s.sent, []);
    const back = drawn({jobs: [job('a', 'From the database')], applying: [], focus: [], apply: 1}, atMove([{id: 'press-apply-1', what: 'apply', job: 'a', at: NOW, ...press}]), NOW).jobs[0];
    assert.equal(back.canApply, !press.sent, 'offered again only if it never left this phone');
  });
}

test('the screen is told when a list turns old and when it is current again', async () => {
  const s = phone(ONLINE), told = [];
  s.phone = createConnection({keys: s.keys, call: s.call, now: () => s.now, onChange: view => told.push(view.asOf)});
  await s.start(); await s.look();
  for (const [answers, old] of [[{...ONLINE, store: {status: 500}}, true], [ONLINE, false], [{...ONLINE, '/api/store/focus': {status: 500}}, true], [ONLINE, false]]) {
    s.answers = answers; told.length = 0;
    await s.look(11 * 60_000);
    assert.ok(told.length > 0, 'the screen was told');
    assert.equal(/^As of /.test(told.at(-1)), old);
  }
});

test('a press our server took before the move stays on screen until the account\'s record has it', async () => {
  const s = phone(ONLINE, onDisk([{id: 'press-save-1', what: 'save', job: 'a', at: NOW, sent: true}, {id: 'press-done-1', what: 'replied', job: 'app-1', at: NOW, sent: true}]));
  await s.start(); await s.look(); await s.look();
  assert.deepEqual([s.sent, s.seen().saved, s.seen().next, s.waiting().length], [[], ['a'], [], 2]);
  s.answers = {...ONLINE, store: store([{...job('a', 'From the database'), saved: true}], {rev: 'r2'}), '/api/store/focus': {status: 200, ok: true, rev: 'f2', items: []}};
  await s.look();
  assert.deepEqual([s.waiting(), s.seen().saved, s.seen().next], [[], ['a'], []]);
});

test('a press the record never takes is let go after 14 days', async () => {
  const s = phone(ONLINE, onDisk([{id: 'press-save-1', what: 'save', job: 'a', at: NOW, sent: true}]));
  await s.start(); await s.look();
  s.answers = {...ONLINE, store: store([job('a', 'From the database')], {rev: 'r2'})};
  await s.look(14 * 86_400_000);
  assert.deepEqual([s.waiting(), s.seen().saved], [[], []]);
});

test('a Done the computer does not take comes back as not done', () => {
  const lists = {jobs: [], applying: [], focus: [step('app-1', 'Reply to Quarry')]};
  const press = {id: 'press-done-1', what: 'replied', job: 'app-1', at: NOW, sent: true};
  assert.deepEqual(drawn(lists, [press], NOW).next, [], 'hidden while the computer has not answered');
  const after = answered([press], {...lists, took: ['press-done-1']}, NOW);   // it took the press and left the step as it was
  assert.deepEqual([after.presses, drawn(lists, after.presses, NOW).next.map(one => one.title)], [[], ['Reply to Quarry']]);
});

// Always on's e-mail results are in no record while the computer is off, so a moved account's phone asks for them as before the move.
const MAIL = {status: 200, ok: true, on: true, at: '2027-01-05T11:00:00Z', searched: null, paused: false, jobs: [{id: 'f', title: 'Found twice', company: 'Quarry', place: '', mode: '', fit: 90, link: 'https://example.com/f'}],
  mail: [{id: 'm', kind: 'Interview', company: 'Larkfield', role: 'Engineer', line: 'Monday at 10', interview: '', zone: ''}]};

test('with the computer off a moved account still shows what Always on read in new e-mails, and its jobs only once', async () => {
  const s = phone({...ONLINE, live: MAIL});
  await s.start(); await s.look(); await s.look();
  const live = s.phone.view().live;
  assert.deepEqual([live.mail.map(one => [one.title, one.who]), live.jobs], [[['Interview', 'Larkfield · Engineer']], []], 'the database\'s jobs already hold what Always on found');
  s.answers = {...ONLINE, live: {status: 200, ok: true, on: false}}; await s.look(); await s.look();
  assert.equal(s.phone.view().live, null, 'gone when our site has nothing');
});
