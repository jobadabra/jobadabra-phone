// Guard: privacy, safety — without it the phone could follow a computer its person never chose, lose its connection to a bad network, or keep keys and stay connected on our server after Disconnect.
// The computer and our site here are stand-ins (the real site: jobadabra-web api/phone-copy.js); its keys and jobs are made up.
import assert from 'node:assert/strict';
import {createCipheriv, createDecipheriv, createECDH, createHash, createHmac, hkdfSync, randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createConnection} from '../lib/connection.mjs';
import {codeOf, fromText, join, keysOf, lockFor, numberOf, pledgeOf, toText} from '../lib/pair.mjs';

const sha256 = data => new Uint8Array(createHash('sha256').update(data).digest()), hmac = (key, data) => new Uint8Array(createHmac('sha256', key).update(data).digest());
const secret = () => randomBytes(32).toString('base64url');
const lockKey = (shared, about, code) => Buffer.from(hkdfSync('sha256', shared, code, about, 32));

/** modules/phone-keys with Node's own crypto: the same calls, the same bytes. */
function phoneKeys() {
  const held = new Map();
  return {
    held, model: 'iPhone17,3', sha256, hmac, random: count => new Uint8Array(randomBytes(count)),
    load: async () => held.get('known') ?? null, save: async text => { held.set('known', text); },
    make: async name => { const pair = createECDH('prime256v1'); held.set(`agree.${name}`, pair); held.set(`sign.${name}`, true); return new Uint8Array(Buffer.concat([pair.generateKeys(), createECDH('prime256v1').generateKeys()])); },
    takeLock: async (name, hello, lock, about, code) => {
      const open = createDecipheriv('aes-256-gcm', lockKey(held.get(`agree.${name}`).computeSecret(hello), about, code), lock.subarray(0, 12)).setAAD(Buffer.from(about)).setAuthTag(lock.subarray(-16));
      held.set(`copy.${name}`, Buffer.concat([open.update(lock.subarray(12, -16)), open.final()]));
    },
    openCopy: async (name, copy, about) => { const all = Buffer.from(copy, 'base64'), open = createDecipheriv('aes-256-gcm', held.get(`copy.${name}`), all.subarray(0, 12)).setAAD(Buffer.from(about)).setAuthTag(all.subarray(-16)); return Buffer.concat([open.update(all.subarray(12, -16)), open.final()]).toString(); },
    lockPress: async (name, text, about) => { const iv = randomBytes(12), shut = createCipheriv('aes-256-gcm', held.get(`copy.${name}`), iv).setAAD(Buffer.from(about)), sealed = Buffer.concat([iv, shut.update(text), shut.final(), shut.getAuthTag()]); return new Uint8Array(Buffer.concat([sealed, Buffer.alloc(64, 9)])); },   // the signature itself: test/sealing
    keep: async (name, text) => { held.set(`file.${name}`, text); }, kept: async name => held.get(`file.${name}`) ?? null,
    forget: async name => { for (const kind of ['agree', 'sign', 'copy', 'file']) held.delete(`${kind}.${name}`); },
  };
}
/** A computer and our site between the two. `swap`: the site puts its own key in the computer's place. */
function world() {
  const w = {phones: new Map(), codes: new Map(), down: false, calls: []};
  w.computer = () => { const link = secret(), qr = secret(); w.codes.set(link, {qr}); return `jobadabra-form://connect#${link}.${qr}`; };
  w.call = async (method, path, {token, body} = {}) => {
    w.calls.push(`${method} ${path}`);
    await w.hook?.(method, path);
    if (w.down) return {status: 0};
    if (path === 'ask') { const code = w.codes.get(body.link); if (!code) return {status: 410, error: 'link'}; w.codes.delete(body.link); const id = randomBytes(16).toString('base64url'), phone = `JPH1.${id}.${secret()}`; w.last = {id, qr: code.qr, pledge: body.pledge, state: 'asked'}; w.phones.set(phone, w.last); return {status: 200, id, phone}; }
    const one = w.phones.get(token);
    if (!one) return {status: 410, error: 'disconnected'};
    if (method === 'DELETE') { w.phones.delete(token); return {status: 200}; }
    if (path.startsWith('lists')) return one.copy ? Number(path.split('=')[1]) === one.copy.n ? {status: 200, n: one.copy.n, same: true} : {status: 200, ...one.copy} : {status: 200, ok: true, n: 0};
    if (path === 'live') return w.live ? {status: 200, ...w.live} : {status: 404};
    if (path === 'press') { (one.presses ||= new Map()).set(body.id, body.body); return {status: 200}; }
    if (path === 'keys') { one.keys = body.keys; one.state = 'shown'; return w.lost ? {status: 0} : {status: 200}; }
    return {status: 200, state: one.state, hello: one.hello, lock: one.lock, key: one.key};
  };
  w.hello = (one = w.last) => { one.pair = createECDH('prime256v1'); one.pair.generateKeys(); one.hello = toText(one.pair.getPublicKey()); one.state = 'answered'; };
  /** The computer's own look at the keys it got: the pledge and the proof hold. */
  w.checks = (one = w.last) => { const all = fromText(one.keys), shown = all.slice(0, 162); return pledgeOf({sha256}, shown) === one.pledge && keysOf({hmac}, {shown, hello: one.pair.getPublicKey(), qr: one.qr}) === one.keys; };
  w.number = (one = w.last) => numberOf({sha256}, {shown: fromText(one.keys).slice(0, 162), hello: one.pair.getPublicKey()});
  w.allow = (one = w.last, key = 'key-0001', code = one.qr) => {
    const about = lockFor(one.id, key), iv = randomBytes(12), close = createCipheriv('aes-256-gcm', lockKey(one.pair.computeSecret(fromText(one.keys).slice(0, 65)), about, Buffer.from(code, 'base64url')), iv).setAAD(Buffer.from(about));
    Object.assign(one, {state: 'allowed', key, lock: toText(Buffer.concat([iv, close.update(Buffer.alloc(32, 7)), close.final(), close.getAuthTag()]))});
  };
  /** The computer's copy: `lists` locked with a key it gave this phone. `rename`: a new key, as after another phone left. */
  w.copy = (lists, n, {one = w.last, key = one.key, bytes = Buffer.alloc(32, 7), rename} = {}) => {
    const about = `jobadabra copy 1 ${key} ${n}`, iv = randomBytes(12), shut = createCipheriv('aes-256-gcm', bytes, iv).setAAD(Buffer.from(about));
    let lock = null;
    if (rename) { const told = lockFor(one.id, key), iv2 = randomBytes(12), close = createCipheriv('aes-256-gcm', lockKey(one.pair.computeSecret(fromText(one.keys).slice(0, 65)), told, Buffer.alloc(0)), iv2).setAAD(Buffer.from(told)); lock = toText(Buffer.concat([iv2, close.update(bytes), close.final(), close.getAuthTag()])); }
    one.copy = {n, key, at: new Date().toISOString(), lock, copy: toText(Buffer.concat([iv, shut.update(JSON.stringify(lists).padEnd(4096)), shut.final(), shut.getAuthTag()]))};
  };
  return w;
}
const settle = () => new Promise(resolve => setTimeout(resolve, 5));
async function phone(w, keys = phoneKeys()) { const c = createConnection({keys, call: w.call}); await c.load(); return Object.assign(c, {keys}); }
async function connected(w, p) { p.take(w.computer()); await settle(); if (p.view().screen === 'replace') await p.ask(); w.hello(); await p.tick(); w.allow(); await p.tick(); assert.equal(p.view().screen, 'connected'); return w.last; }

test('both screens show the same number, the computer can check the phone, and Allow gives it the key', async () => {
  const w = world(), p = await phone(w);
  assert.equal(p.view().screen, 'start');
  assert.equal(p.take(w.computer()), true); await settle();
  await p.tick(); assert.deepEqual([p.view().screen, p.view().number], ['asking', '']);
  w.hello(); await p.tick();
  assert.equal(p.view().screen, 'number'); assert.match(p.view().number, /^\d{3} \d{3}$/);
  assert.equal(p.view().number, w.number()); assert.ok(w.checks());
  w.allow(); await p.tick();
  assert.equal(p.view().screen, 'connected');
  const known = JSON.parse(p.keys.held.get('known'));
  assert.deepEqual([...p.keys.held.get(`copy.${known.now.name}`)], Array(32).fill(7));
  assert.ok(!('qr' in known.now) && !('shown' in known.now) && !known.next, 'what was only for connecting is gone');
});
test('a key put in the computer\'s place gives another number and a proof the computer refuses', async () => {
  const w = world(), p = await phone(w);
  p.take(w.computer()); await settle(); w.hello();
  const real = w.last.pair, other = createECDH('prime256v1'); other.generateKeys();
  w.last.hello = toText(other.getPublicKey()); await p.tick();
  assert.equal(w.last.pair, real); assert.notEqual(p.view().number, w.number()); assert.equal(w.checks(), false);
});
test('the computer\'s key is taken once: another one later, or Allow without the steps, ends the request', async () => {
  for (const [name, change] of [['another key', w => w.hello()], ['Allow too early', w => Object.assign(w.last, {state: 'allowed', lock: 'eA==', key: 'key-0001'})]]) {
    const w = world(), p = await phone(w);
    p.take(w.computer()); await settle();
    if (name === 'another key') { w.hello(); await p.tick(); }
    change(w); await p.tick();
    assert.equal(p.view().screen, 'failed', name);
    assert.deepEqual([...p.keys.held.keys()], ['known']);
  }
});
test('a lock made for another phone or with another key opens nothing', async () => {
  const w = world(), p = await phone(w);
  p.take(w.computer()); await settle(); w.hello(); await p.tick(); w.allow(); w.last.key = 'key-0002'; await p.tick();
  assert.equal(p.view().screen, 'failed');
});
test('Allow counts only from the computer that showed the code: one without its secret opens nothing', async () => {
  const w = world(), p = await phone(w);
  p.take(w.computer()); await settle(); w.hello(); await p.tick(); w.allow(w.last, 'key-0001', secret()); await p.tick();
  assert.equal(p.view().screen, 'failed'); assert.deepEqual([...p.keys.held.keys()], ['known']);
});
test('a third code while a second one waits asks again, and the question stays', async () => {
  const w = world(), p = await phone(w); await connected(w, p);
  p.take(w.computer()); await p.ask(); w.hello(); await p.tick(); assert.equal(p.view().screen, 'number');
  p.take(w.computer()); await settle(); await p.tick();
  assert.equal(p.view().screen, 'replace');
});
test('what is known cannot be read any more: the person can connect again', async () => {
  for (const text of ['{"now":', 'null', '"text"', '{}', '[]', '{"now":null,"leaving":3}']) {
    const w = world(), keys = phoneKeys(); keys.held.set('known', text);
    const p = await phone(w, keys); assert.equal(p.view().screen, 'start', text); await p.tick(); await connected(w, p);
  }
});
test('a new code never ends the connection there is: the person is asked, and it ends only when the new computer allows', async () => {
  const w = world(), p = await phone(w), first = await connected(w, p), has = one => [...w.phones.values()].includes(one);
  p.take(w.computer()); await settle();
  assert.equal(p.view().screen, 'replace'); assert.equal(w.calls.filter(call => call === 'POST ask').length, 1);
  await p.cancel(); assert.equal(p.view().screen, 'connected');
  p.take(w.computer()); await p.ask(); w.hello(); await p.tick(); assert.ok(has(first), 'still there while the new one waits');
  w.allow(); await p.tick();
  assert.equal(p.view().screen, 'connected'); assert.ok(!has(first)); assert.equal(w.phones.size, 1);
  assert.equal([...p.keys.held.keys()].filter(name => name.startsWith('copy.')).length, 1);
});
test('Disconnect without a network: the keys go at once, the screen says our server does not know yet, and it is told later, also after a restart', async () => {
  const w = world(), p = await phone(w);
  await connected(w, p); w.down = true;
  await p.disconnect(); await p.tick();
  assert.deepEqual([p.view().screen, p.view().telling, [...p.keys.held.keys()]], ['start', true, ['known']]);
  const again = await phone(w, p.keys);
  assert.deepEqual([again.view().screen, again.view().telling], ['start', true]);
  w.down = false; await again.tick();
  assert.deepEqual([again.view().telling, w.phones.size], [false, 0]);
});
test('only our site\'s own word ends a connection: no network, an error or another page\'s 410 does not', async () => {
  const w = world(), p = await phone(w);
  await connected(w, p); const real = w.call;
  for (const reply of [{status: 0}, {status: 500}, {status: 404, error: 'not found'}, {status: 410}]) {
    const q = createConnection({keys: p.keys, call: async () => reply}); await q.load(); await q.tick();
    assert.equal(q.view().screen, 'connected', String(reply.status)); assert.equal(q.view().offline, false, 'one miss is not said yet');
    await q.tick(); assert.equal(q.view().offline, reply.status === 0);
  }
  w.phones.clear(); const q = createConnection({keys: p.keys, call: real}); await q.load(); await q.tick();
  assert.equal(q.view().screen, 'stopped'); assert.deepEqual([...p.keys.held.keys()], ['known']);
});
test('a Keychain that does not answer is not "not connected"', async () => {
  const w = world(), p = await phone(w);
  await connected(w, p);
  const load = p.keys.load; p.keys.load = async () => { throw new Error('locked'); };
  const q = createConnection({keys: p.keys, call: w.call}); await q.load();
  assert.equal(q.view().screen, 'locked'); await q.tick(); assert.equal(w.phones.size, 1);
  p.keys.load = load; await q.load(); assert.equal(q.view().screen, 'connected');
});
test('Cancel while the site is still answering leaves nothing here or there', async () => {
  const w = world(), p = await phone(w); let cancelled;
  w.hook = async (method, path) => { if (path === 'ask') { w.hook = null; cancelled = p.cancel(); await cancelled; } };
  p.take(w.computer()); await settle(); await p.tick();
  assert.deepEqual([p.view().screen, p.view().telling, w.phones.size, [...p.keys.held.keys()]], ['start', false, 0, ['known']]);
});
test('lost answers: a used code says so, no network lets the same code be tried again, sent keys are not sent twice', async () => {
  const w = world(), p = await phone(w), code = w.computer();
  w.down = true; p.take(code); await settle(); assert.equal(p.view().screen, 'no-net');
  await p.cancel(); assert.equal(p.view().screen, 'start');
  w.down = false; p.take(code); await settle(); assert.equal(p.view().screen, 'asking', 'after Close the same code can be scanned again');
  w.hello(); w.lost = true; await p.tick(); assert.equal(p.view().screen, 'asking');
  await p.tick(); assert.deepEqual([p.view().screen, p.view().number], ['number', w.number()]);
  assert.equal(w.calls.filter(call => call === 'POST keys').length, 1);
  w.phones.clear(); await p.tick(); assert.equal(p.view().screen, 'ended');
  p.take(code); await settle(); assert.equal(p.view().screen, 'no-code');
});
test('only the computer\'s own code is one', () => {
  const [a, b] = [secret(), secret()];
  assert.deepEqual(codeOf(`jobadabra-form://connect#${a}.${b}`), {link: a, qr: b});
  for (const url of [`jobadabra-form://open#${a}`, `https://www.jobadabra.top/connect#${a}.${b}`, `jobadabra-form://connect#${a}`, '', null]) assert.equal(codeOf(url), null);
});
// The computer's side (jobadabra desktop/test/unit/main/phone-pair.test.js) makes exactly these from the same made-up bytes: change both or neither.
test('the made-up pair both apps are checked with', () => {
  const shown = Uint8Array.from({length: 162}, (_, at) => (at === 0 || at === 65 ? 4 : at)), hello = Uint8Array.from({length: 65}, (_, at) => (at ? 200 - at : 4)), qr = Buffer.alloc(32, 9).toString('base64url');
  assert.deepEqual([pledgeOf({sha256}, shown), numberOf({sha256}, {shown, hello}), Buffer.from(sha256(fromText(keysOf({hmac}, {shown, hello, qr})))).toString('hex').slice(0, 16)], ['KDfoNln9btM9lDYPWBUNxawi8uXou5EW3tC2DTYbqCA=', '545 297', '127c63ffcca43f11']);
  assert.deepEqual([...join(shown, hello)].length, 227);
});
test('the camera tells the app only Jobadabra\'s own code, runs only on the screen, and keeps no picture', () => {
  const swift = readFileSync(new URL('../modules/code-scanner/ios/CodeScannerModule.swift', import.meta.url), 'utf8');
  assert.equal(swift.split('onCode(').length, 2); assert.match(swift, /hasPrefix\("jobadabra-form:\/\/connect"\)[^\n]*else \{ return \}/);
  assert.match(swift, /window != nil/); assert.ok(!/PhotoOutput|MovieFileOutput|VideoDataOutput|print\(|NSLog/.test(swift));
});
test('the keys stay on this iPhone, only while it is unlocked, and nothing about the connection is logged', () => {
  const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  assert.match(read('modules/phone-keys/ios/KeyStore.swift'), /kSecAttrAccessibleWhenUnlockedThisDeviceOnly/);
  for (const file of ['lib/connection.mjs', 'lib/pair.mjs', 'screens/Connect.js', 'modules/phone-keys/ios/PhoneKeysModule.swift']) assert.ok(!/console\.|print\(|NSLog|os_log|Logger/.test(read(file)), file);
});

const JOB = {id: 'a', role: 'Office Assistant', company: 'Practice Co', place: 'Bern', mode: 'Hybrid', fit: 80, reason: '', fits: [], check: [], found: '2026-12-20', posted: '2026-12-19', link: 'https://jobs.example/a', about: '', saved: false};
const made = (more = {}) => ({version: 1, made: '2026-12-24T10:00:00Z', language: 'en', focus: [], jobs: [JOB, {...JOB, id: 'b'}], applying: [], ...more});
const idsOf = p => p.view().lists.jobs.map(job => job.id);

test('the lists come locked, open here, and are there at the next start without internet', async () => {
  const w = world(), p = await phone(w); await connected(w, p);
  await p.tick(); assert.equal(p.view().lists, null, 'no copy yet is not an empty list');
  w.copy(made(), 5); await p.tick();
  assert.deepEqual([idsOf(p), p.view().made], [['a', 'b'], '2026-12-24T10:00:00Z']);
  const file = [...p.keys.held].find(([name]) => name.startsWith('file.'))[1];
  assert.ok(!file.includes('Practice') && !p.keys.held.get('known').includes('Practice'), 'only the locked copy is kept');
  w.down = true;
  const again = await phone(w, p.keys); assert.deepEqual(idsOf(again), ['a', 'b']);
  assert.equal(await again.tick(), 1500, 'after one miss it looks again at once'); assert.equal(again.view().offline, false);
  await again.tick(); assert.deepEqual([again.view().offline, idsOf(again)], [true, ['a', 'b']]);
});
test('an older copy, one locked for another number, or one with a strange key never replaces the lists', async () => {
  const w = world(), p = await phone(w); await connected(w, p); w.copy(made(), 5); await p.tick();
  w.copy(made({jobs: []}), 4); await p.tick(); assert.deepEqual(idsOf(p), ['a', 'b'], 'older');
  w.copy(made({jobs: []}), 6); w.last.copy.n = 7; await p.tick(); assert.deepEqual(idsOf(p), ['a', 'b'], 'given out under another number');
  w.copy(made({jobs: []}), 8, {bytes: Buffer.alloc(32, 1)}); await p.tick(); assert.deepEqual(idsOf(p), ['a', 'b'], 'another key');
  w.copy(made({version: 2, jobs: []}), 9); await p.tick(); assert.deepEqual(idsOf(p), ['a', 'b'], 'a form this app does not know');
  w.copy(made({jobs: [JOB]}), 10); await p.tick(); assert.deepEqual(idsOf(p), ['a'], 'and the next good one does');
});
test('a new key, as after another phone left, is taken with its copy; the one before is not needed any more', async () => {
  const w = world(), p = await phone(w); await connected(w, p); w.copy(made(), 5); await p.tick();
  w.copy(made({jobs: [JOB]}), 6, {key: 'key-0002', bytes: Buffer.alloc(32, 3)}); await p.tick(); assert.deepEqual(idsOf(p), ['a', 'b'], 'no lock for us: nothing changes');
  w.copy(made({jobs: [JOB]}), 6, {key: 'key-0002', bytes: Buffer.alloc(32, 3), rename: true}); await p.tick(); assert.deepEqual(idsOf(p), ['a']);
  const again = await phone(w, p.keys); assert.deepEqual(idsOf(again), ['a']);
});
test('a new code scanned while a copy arrives leaves the keys of the connection that still stands; a Disconnect in that moment deletes them', async () => {
  for (const [what, stays] of [['scan', true], ['disconnect', false]]) for (const at of ['takeLock', 'keep']) {
    const w = world(), keys = phoneKeys(), p = await phone(w, keys); await connected(w, p); w.copy(made(), 5); await p.tick();
    const real = keys[at], name = JSON.parse(keys.held.get('known')).now.name;
    keys[at] = async (...all) => { keys[at] = real; await real(...all); if (what === 'scan') p.take(w.computer()); else await p.disconnect(); };
    w.copy(made({jobs: [JOB]}), 6, {key: 'key-0002', bytes: Buffer.alloc(32, 3), rename: true}); await p.tick(); await settle();
    assert.equal(['agree', 'sign', 'copy', 'file'].every(kind => keys.held.has(`${kind}.${name}`)), stays, `${what} during ${at}`);
    if (stays) { await p.cancel(); assert.deepEqual(idsOf(p), ['a']); } else assert.ok(![...keys.held.keys()].some(one => one.endsWith(`.${name}`)));
  }
});
test('Disconnect, and a disconnect from the computer, take the lists and their file at once', async () => {
  for (const how of ['here', 'there']) {
    const w = world(), p = await phone(w); await connected(w, p); w.copy(made(), 5); await p.tick();
    if (how === 'here') await p.disconnect(); else { w.phones.clear(); await p.tick(); }
    assert.equal(p.view().lists, null); assert.ok(![...p.keys.held.keys()].some(name => /^(file|copy|agree|sign)\./.test(name)), how);
  }
});
test('Save and Dismiss show at once, wait without internet, go out locked and once, and the computer has the last word', async () => {
  const w = world(), p = await phone(w); await connected(w, p); w.copy(made(), 5); await p.tick();
  w.down = true;
  await p.press('save', 'a'); await p.press('dismiss', 'b'); await p.press('apply', 'a'); await p.press('save', 'nobody');
  assert.deepEqual([p.view().lists.saved, p.view().lists.dismissed], [['a'], ['b']]);
  await p.tick();
  w.down = false;
  const again = await phone(w, p.keys); await again.tick(); await again.tick();
  const sent = [...w.last.presses]; assert.equal(sent.length, 2);
  assert.deepEqual(await Promise.all(sent.map(async ([id, body]) => { const {at, ...rest} = JSON.parse(await p.keys.openCopy(JSON.parse(p.keys.held.get('known')).now.name, Buffer.from(body, 'base64').subarray(0, -64).toString('base64'), `jobadabra press 1 ${w.last.id} ${id} key-0001`)); assert.ok(at > 0); return rest; })), [{do: 'save', job: 'a'}, {do: 'dismiss', job: 'b'}]);
  assert.ok(!sent.some(([, body]) => Buffer.from(body, 'base64').toString('latin1').includes('save')));
  w.copy(made({jobs: [{...JOB, saved: true}], took: sent.map(([id]) => id)}), 6); await again.tick();
  assert.deepEqual([again.view().lists.saved, again.view().lists.dismissed, JSON.parse(p.keys.held.get('known')).now.presses], [['a'], [], []]);
  await again.press('unsave', 'a'); assert.deepEqual(again.view().lists.saved, []);
  await again.tick(); const undo = [...w.last.presses.keys()].at(-1);
  w.copy(made({jobs: [{...JOB, saved: true}], took: [undo]}), 7); await again.tick();
  assert.deepEqual([again.view().lists.saved, again.view().kept], [['a'], {a: 'unsave'}], 'the computer kept it: saved again, and the screen can say so');
});
test('a site that has connecting switched off is not called a failure', async () => {
  const p = createConnection({keys: phoneKeys(), call: async () => ({status: 404})}); await p.load(); p.take(world().computer()); await settle();
  assert.equal(p.view().screen, 'not-yet');
});

const found = (title, link) => ({on: true, at: new Date().toISOString(), paused: false, mail: null, jobs: [{id: '7', title, company: 'Northwind', place: '', mode: '', fit: 80, link}]});
const listsWith = jobs => ({version: 1, made: new Date().toISOString(), focus: [], applying: [], jobs});
/** A connected phone with its first copy, and a clock the test moves. */
async function watching(w) {
  const clock = {at: Date.now()}, keys = phoneKeys(), p = createConnection({keys, call: w.call, now: () => clock.at});
  await p.load(); Object.assign(p, {keys});
  const one = await connected(w, p);
  w.copy(listsWith([]), 1, {one});
  const look = async (minutes = 0) => { clock.at += minutes * 60_000; await p.tick(); await settle(); };
  return {p, one, clock, look};
}
const asks = w => w.calls.filter(call => call === 'GET live').length;

test('what Always on found is shown beside the lists, never written to the phone, asked once a minute whatever it answered, and goes with the connection', async () => {
  const w = world(), {p, look} = await watching(w);
  await look(); await look();
  assert.equal(asks(w), 1, 'a failed answer counts as asked');
  w.live = found('Role of live', 'https://example.com/7'); await look(1);
  assert.deepEqual(p.view().live.jobs.map(job => job.title), ['Role of live']);
  assert.ok(![...p.keys.held.values()].some(value => String(value).includes('Role of live')));
  for (const odd of [{}, {on: true, jobs: {}, mail: null}, {on: true, jobs: [null], mail: null}, null]) { w.live = odd; await look(1); assert.equal(p.view().live.jobs.length, 1); }
  w.live = {on: false}; await look(1);
  assert.equal(p.view().live, null);
  w.live = found('Again', 'https://example.com/8'); await look(1);
  await p.disconnect();
  assert.equal(p.view().live, null);
});
test('a job a copy has held stays the computer\'s, also once dismissed there', async () => {
  const w = world(), {p, one, look} = await watching(w);
  w.live = found('Role of live', 'https://example.com/7'); await look();
  w.live = null;
  w.copy(listsWith([{id: 'a', link: 'https://example.com/7'}]), 2, {one}); await look();
  w.copy(listsWith([]), 3, {one}); await look();
  assert.equal(p.view().live, null);
});
test('a slow answer holds up no press, and "disconnected" from this call ends the connection too', async () => {
  const w = world(), {p, one, look} = await watching(w);
  await look(); 
  w.copy(listsWith([{id: 'a', link: 'https://example.com/1'}]), 2, {one}); await look();
  let release;
  w.hook = (method, path) => (path === 'live' ? new Promise(resolve => { release = resolve; }) : undefined);
  await p.press('save', 'a'); await look(1);
  assert.equal(one.presses.size, 1, 'the press left while the answer was still on its way');
  w.phones.clear(); release(); await settle();
  assert.equal(p.view().screen, 'stopped');
  assert.deepEqual([...p.keys.held.keys()], ['known']);
});

const LISTS = {version: 1, made: '2026-12-31T08:00:00.000Z', focus: [], jobs: [], applying: []};
test('at the start and after a while away, the kept lists wait for our site\'s answer, so a disconnected phone does not flash them', async () => {
  const w = world(), first = await phone(w);
  await connected(w, first); w.copy(LISTS, 1); await first.tick();
  let now = 0;
  const again = createConnection({keys: first.keys, call: w.call, now: () => now, holdMs: 10_000});
  await again.load();
  assert.deepEqual([again.view().screen, again.view().checking], ['connected', true]);
  await again.tick();
  assert.equal(again.view().checking, false);
  again.left(); now += 30_000; again.returned();
  assert.equal(again.view().checking, false, 'a short look away covers nothing');
  again.left(); now += 60_000; again.returned();
  assert.equal(again.view().checking, true);
  w.phones.clear(); await again.tick();
  assert.deepEqual([again.view().screen, again.view().checking, again.view().lists], ['stopped', false, null]);
});
test('no answer does not keep the lists covered', async () => {
  const w = world(), first = await phone(w);
  await connected(w, first); w.copy(LISTS, 1); await first.tick();
  w.down = true;
  const offline = createConnection({keys: first.keys, call: w.call, holdMs: 10_000});
  await offline.load(); await offline.tick();
  assert.deepEqual([offline.view().checking, !!offline.view().lists], [false, true]);
  const slow = createConnection({keys: first.keys, call: () => new Promise(() => {}), holdMs: 1});
  await slow.load(); slow.tick(); await settle();
  assert.deepEqual([slow.view().checking, !!slow.view().lists], [false, true]);
});
test('our site says it holds no copy: the locked copy leaves the phone, the connection stays; no network and odd answers remove nothing', async () => {
  const w = world(), p = await phone(w);
  await connected(w, p); w.copy(LISTS, 5); await p.tick();
  const file = () => [...p.keys.held].find(([name]) => name.startsWith('file.'))?.[1];
  assert.ok(file());
  const real = w.call;
  for (const reply of [{status: 0}, {status: 503}, {status: 404, ok: false}, {status: 200}, {status: 200, n: 0}]) {
    w.call = async () => reply;
    const other = createConnection({keys: p.keys, call: w.call});
    await other.load(); await other.tick();
    assert.ok(file() && other.view().lists, JSON.stringify(reply));
  }
  w.call = real; w.last.copy = undefined;
  await p.tick();
  assert.deepEqual([file(), p.view().lists, p.view().screen], ['', null, 'connected']);
  w.copy(LISTS, 6); await p.tick();
  assert.ok(file() && p.view().lists, 'a new copy is taken as usual');
});
// The two fixes of one day together: a server error hides no list, and a disconnected phone shows none.
test('back in front while the store has a server error: it is asked again and the lists stay; after a disconnect nothing comes back', async () => {
  const w = world(), first = await phone(w);
  await connected(w, first); w.copy(LISTS, 1); await first.tick();
  let now = 0, store = {status: 200, ok: true, rev: 'r1', full: true, made: '2026-12-31T08:00:00.000Z', language: 'en', items: [{list: 'jobs', id: 's', order: 0, role: 'Role s'}]};
  const asked = [], call = (method, path, more) => (path.startsWith('store') ? (asked.push(path), Promise.resolve(store)) : w.call(method, path, more));
  const p = createConnection({keys: first.keys, call, now: () => now, holdMs: 10_000});
  const shown = () => p.view().lists?.jobs.map(job => job.id);
  await p.load(); await p.tick(); await settle();
  assert.deepEqual(shown(), ['s']);
  store = {status: 500};
  p.left(); now += 60_000; p.returned(); await p.tick(); await settle();
  assert.deepEqual([p.view().checking, shown()], [false, ['s']]);
  p.left(); now += 1000; p.returned(); await p.tick(); await settle();
  assert.equal(asked.length, 3, 'back in front: asked at once, not after the minute');
  w.phones.clear();
  p.left(); now += 60_000; p.returned();
  assert.equal(p.view().checking, true);
  await p.tick(); await settle();
  assert.deepEqual([p.view().screen, p.view().lists], ['stopped', null]);
});
test('a miss counted on one connection is gone with it', async () => {
  const w = world(), p = await phone(w);
  await connected(w, p); w.down = true;
  assert.equal(await p.tick(), 1500);
  await p.disconnect();
  assert.equal(await p.tick(), 20_000);
});
test('Apply goes to the computer once, and only to one that takes it', async () => {
  const w = world(), p = await phone(w); await connected(w, p);
  const presses = () => JSON.parse(p.keys.held.get('known')).now.presses || [];
  w.copy(made(), 5); await p.tick(); await p.press('apply', 'a');
  assert.equal(presses().length, 0);
  w.copy(made({apply: 1}), 6); await p.tick(); await p.press('apply', 'a'); await p.press('apply', 'a');
  assert.deepEqual(presses().map(one => [one.what, one.job]), [['apply', 'a']]);
  assert.equal(p.view().lists.jobs.find(job => job.id === 'a').waiting, true);
});
test('a press leaves at once, without waiting for the next look, and says so until our site has it', async () => {
  const w = world(), p = await phone(w), one = await connected(w, p);
  w.copy(made({apply: 1}), 5); await p.tick();
  const unsent = () => p.view().lists.jobs.find(job => job.id === 'a').unsent, posts = () => w.calls.filter(call => call === 'POST press').length;
  w.down = true;
  await p.press('apply', 'a'); await settle();
  assert.deepEqual([posts(), unsent()], [1, true], 'tried at once; no connection');
  w.down = false;
  await p.tick(); await settle();
  assert.deepEqual([posts(), unsent(), one.presses.size], [2, false, 1], 'the usual look takes it');
  await p.press('save', 'a'); await settle();
  assert.deepEqual([posts(), one.presses.size], [3, 2], 'no look in between');
});
test('one press is never on its way twice, and one made meanwhile goes right after it', async () => {
  const w = world(), p = await phone(w), one = await connected(w, p);
  w.copy(made({apply: 1}), 5); await p.tick();
  let release; const posts = () => w.calls.filter(call => call === 'POST press').length;
  w.hook = (method, path) => (path === 'press' && !release ? new Promise(resolve => { release = resolve; }) : undefined);
  await p.press('apply', 'a'); await settle();
  await p.press('save', 'a'); const look = p.tick(); await settle();
  assert.equal(posts(), 1, 'neither the second press nor the look sends beside it');
  release(); await look; await settle();
  assert.deepEqual([posts(), one.presses.size], [2, 2]);
});
test('a press made while a look is under way is not left for the next one', async () => {
  const w = world(), p = await phone(w), one = await connected(w, p);
  w.copy(made(), 5); await p.tick();
  for (let n = 0; n < 60; n++) {   // pressed at every step of a look that has nothing to send
    const look = p.tick();
    for (let turn = 0; turn < n; turn++) await null;
    await p.press(n % 2 ? 'unsave' : 'save', 'a'); await look; await settle();
    assert.equal(one.presses.size, n + 1, `pressed ${n} steps into a look`);
  }
});
const posted = w => w.calls.filter(call => call === 'POST press').length;
test('at every look the waiting presses go first, also when the lists cannot be had', async () => {
  const w = world(), keys = phoneKeys(); let failing = false;
  const c = createConnection({keys, call: (method, path, options) => (failing && path.startsWith('lists') ? Promise.resolve({status: 500}) : w.call(method, path, options))});
  await c.load(); const p = Object.assign(c, {keys}), one = await connected(w, p);
  w.copy(made({apply: 1}), 5); await p.tick();
  w.down = true; await p.press('apply', 'a'); await settle(); w.down = false;
  w.calls.length = 0; await p.tick();
  assert.deepEqual(w.calls.filter(call => /press|lists/.test(call)).map(call => call.split('?')[0]), ['POST press', 'GET lists'], 'the press before the lists');
  w.down = true; await p.press('save', 'a'); await settle(); w.down = false; failing = true;
  await p.tick();
  assert.equal(one.presses.size, 2, 'a failed list does not hold the press back');
});
test('an Apply made without a connection still goes when the next copy no longer holds its job', async () => {
  const w = world(), p = await phone(w), one = await connected(w, p);
  w.copy(made({apply: 1}), 5); await p.tick();
  w.down = true; await p.press('apply', 'a'); await settle(); w.down = false;
  w.copy(made({apply: 1, jobs: [{...JOB, id: 'b'}]}), 6); await p.tick();
  assert.equal(one.presses.size, 1);
});
test('no press is locked while the computer\'s new key is being taken', async () => {
  const w = world(), p = await phone(w), one = await connected(w, p);
  w.copy(made(), 5); await p.tick();
  const take = p.keys.takeLock; let release;
  p.keys.takeLock = async (...args) => { await take(...args); await new Promise(resolve => { release = resolve; }); };
  w.copy(made(), 6, {key: 'key-0002', rename: true}); const look = p.tick(); await settle();
  await p.press('save', 'a'); await settle();
  assert.equal(posted(w), 0, 'it waits for the key');
  release(); await look; await settle();
  assert.equal(one.presses.size, 1);
});
test('Disconnect sends what still waits first, and does not wait for ever', async () => {
  const w = world(), keys = phoneKeys(), c = createConnection({keys, call: w.call, flushMs: 30});
  await c.load(); const p = Object.assign(c, {keys}), one = await connected(w, p);
  w.copy(made(), 5); await p.tick();
  w.down = true; await p.press('save', 'a'); await settle(); w.down = false;
  await p.disconnect();
  assert.deepEqual([one.presses.size, p.view().screen], [1, 'start']);
  await connected(w, p); w.copy(made(), 5); await p.tick();
  w.hook = (method, path) => (path === 'press' ? new Promise(() => {}) : undefined);
  await p.press('save', 'a'); await p.disconnect();
  assert.equal(p.view().screen, 'start', 'gone after the short wait, with or without the press');
});
test('connecting anew sends what still waits to the computer it was pressed for', async () => {
  const w = world(), p = await phone(w), first = await connected(w, p);
  w.copy(made(), 5); await p.tick();
  w.down = true; await p.press('save', 'a'); await settle(); w.down = false;
  await connected(w, p);
  assert.equal(first.presses?.size, 1);
});
test('a press our site rejects as malformed does not hold back the later ones', async () => {
  const w = world(), keys = phoneKeys(); let reject = 1;
  const c = createConnection({keys, call: (method, path, options) => (path === 'press' && reject-- > 0 ? Promise.resolve({status: 400}) : w.call(method, path, options))});
  await c.load(); const p = Object.assign(c, {keys}), one = await connected(w, p);
  w.copy(made({apply: 1}), 5); await p.tick();
  reject = 0; w.down = true; await p.press('save', 'a'); await settle(); await p.press('save', 'b'); await settle(); w.down = false;
  reject = 1; await p.tick();
  assert.equal(one.presses.size, 1, 'the second went although the first was rejected');
  await p.tick();
  assert.equal(one.presses.size, 2, 'the rejected one is still there and is tried again at the next look');
});
test('an Apply does not go where the Dismiss that takes it back was rejected', async () => {
  const w = world(), keys = phoneKeys(); let reject = 0;
  const c = createConnection({keys, call: (method, path, options) => (path === 'press' && reject-- > 0 ? Promise.resolve({status: 400}) : w.call(method, path, options))});
  await c.load(); const p = Object.assign(c, {keys}), one = await connected(w, p);
  w.copy(made({apply: 1}), 5); await p.tick();
  w.down = true; await p.press('apply', 'a'); await settle(); await p.press('dismiss', 'a'); await settle(); w.down = false;
  reject = 1; await p.tick();
  assert.equal(one.presses?.size || 0, 0);
});
/** A connected phone whose next press to our site hangs until `release()`. */
const hanging = async flushMs => {
  const w = world(), keys = phoneKeys(), c = createConnection({keys, call: w.call, flushMs});
  await c.load(); const p = Object.assign(c, {keys}), one = await connected(w, p);
  w.copy(made(), 5); await p.tick();
  let release; const stuck = new Promise(resolve => { release = resolve; });
  let first = true; w.hook = (method, path) => { if (path !== 'press' || !first) return undefined; first = false; return stuck; };
  await p.press('save', 'a'); await settle();
  return {w, p, one, release};
};
test('a send left hanging on the old connection does not hold back a press on the new one', async () => {
  const {w, p, release} = await hanging(10);
  await p.disconnect();
  const two = await connected(w, p); w.copy(made(), 5); await p.tick();
  await p.press('save', 'b'); await settle();
  release(); await settle(); await settle();
  assert.equal(two.presses?.size, 1, 'sent as soon as the old one let go, not at the next look');
});
test('Disconnect does not remove a connection that replaced the one it was pressed for', async () => {
  const {w, p, release} = await hanging(40);
  p.take(w.computer()); await settle(); if (p.view().screen === 'replace') await p.ask(); w.hello(); await p.tick(); w.allow();
  const replacing = p.tick(); await settle();   // the new one is being taken on, waiting for the old press
  await Promise.all([replacing, p.disconnect()]);
  assert.equal(p.view().screen, 'connected');
  release(); await settle();
});

const dismissing = async (more = {}) => {
  const w = world(), keys = phoneKeys(), c = createConnection({keys, call: w.call, undoMs: 40, ...more});
  await c.load(); const p = Object.assign(c, {keys}), one = await connected(w, p);
  w.copy(made({apply: 1}), 5); await p.tick();
  const dismissed = () => p.view().lists.dismissed, posts = () => w.calls.filter(call => call === 'POST press').length, stored = () => (JSON.parse(keys.held.get('known')).now.presses || []).map(press => `${press.what} ${press.job}`);
  return {w, p, one, dismissed, posts, stored};
};
const later = () => new Promise(resolve => setTimeout(resolve, 80));
test('a Dismiss is kept on the phone at once and leaves only when the time to undo it is over', async () => {
  const {p, dismissed, posts, stored} = await dismissing();
  await p.press('dismiss', 'a'); await p.tick(); await settle();
  assert.deepEqual([dismissed(), stored(), posts(), typeof p.view().undo], [['a'], ['dismiss a'], 0, 'string'], 'written down at once, not sent');
  await later();
  assert.deepEqual([posts(), p.view().undo], [1, null]);
});
test('Undo takes the Dismiss back before it leaves, and what it had replaced goes after all', async () => {
  const {w, p, dismissed, posts, stored} = await dismissing();
  w.down = true; await p.press('save', 'a'); await settle(); w.down = false;
  await p.press('dismiss', 'a'); assert.deepEqual(stored(), ['dismiss a']);
  await p.undo(); await settle();
  assert.deepEqual([dismissed(), stored(), p.view().lists.saved, p.view().undo], [[], ['save a'], ['a'], null]);
  await later();
  assert.equal(posts(), 2, 'the try without a connection, then the Save: never the Dismiss');
});
test('a second Dismiss confirms the first, and leaving the app confirms the last one', async () => {
  const {p, one, dismissed} = await dismissing({undoMs: 60_000});
  await p.press('dismiss', 'a'); await p.press('dismiss', 'b'); await settle();
  assert.deepEqual([dismissed(), one.presses.size], [['a', 'b'], 1], 'the first left, the second can still be undone');
  p.left(); await settle();
  assert.deepEqual([one.presses.size, p.view().undo], [2, null]);
});
test('an app closed inside the time still sends the Dismiss at its next start', async () => {
  const {w, p, one} = await dismissing({undoMs: 60_000});
  await p.press('dismiss', 'a'); await settle();
  const again = await phone(w, p.keys); await again.tick(); await settle();
  assert.equal(one.presses.size, 1);
  p.left(); await settle();   // lets the first app's clock go
});
test('while a Dismiss can still be undone, the Apply it takes back does not leave alone', async () => {
  const {w, p, posts} = await dismissing({undoMs: 60_000});
  w.down = true; await p.press('apply', 'a'); await settle(); w.down = false;
  await p.press('dismiss', 'a'); await p.tick(); await settle();
  assert.equal(posts(), 1, 'only the try without a connection');
  p.left(); await settle();
  assert.equal(posts(), 3, 'the Dismiss first, then the Apply');
});
test('Disconnect counts a Dismiss that could still be undone, and sends it first', async () => {
  const {p, one} = await dismissing({undoMs: 60_000});
  await p.press('dismiss', 'a'); await p.disconnect();
  assert.equal(one.presses?.size, 1);
});
test('with a screen reader on, there is longer to undo a Dismiss', async () => {
  const {p, posts} = await dismissing({undoMs: 20, readerMs: 60_000});
  p.reader(true);
  await p.press('dismiss', 'a'); await later();
  assert.deepEqual([posts(), typeof p.view().undo], [0, 'string'], 'still there to undo');
  await p.undo(); p.reader(false);
  await p.press('dismiss', 'a'); await later();
  assert.equal(posts(), 1, 'without one it is the short time again');
});
test('a Save on the job of a waiting Dismiss settles it: no Undo is left that would bring back what the Save replaced', async () => {
  const {p, stored} = await dismissing({undoMs: 60_000});
  await p.press('dismiss', 'a'); await p.press('save', 'a'); await settle();
  assert.equal(p.view().undo, null);
  await p.undo(); await settle();
  assert.equal(stored().at(-1), 'save a');
});
test('a press made while a send fails gets one more try, not a run of them', async () => {
  const {w, p, posts} = await dismissing({undoMs: 60_000});
  w.down = true;
  const first = p.press('save', 'a'), second = p.press('save', 'b');
  await first; await second; await later();
  assert.ok(posts() <= 2, `posted ${posts()} times`);
});

const newOf = p => p.view().unseen;
const jobsOf = ids => made({jobs: ids.map(id => ({...JOB, id, link: `https://example.com/job/${id}`}))});
test('a job is new when this phone has not shown it: none on the first look, marked for that visit, gone at the next', async () => {
  let at = Date.now();
  const w = world(), keys = phoneKeys(), c = createConnection({keys, call: w.call, now: () => at}); await c.load();
  const p = Object.assign(c, {keys}); await connected(w, p);
  w.copy(jobsOf([]), 4); await p.tick(); await p.looked();
  w.copy(jobsOf(['a', 'b']), 5); await p.tick(); await p.looked();
  assert.deepEqual(newOf(p), [], 'the very first jobs are not new');
  w.copy(jobsOf(['a', 'b', 'c']), 6); await p.tick(); await p.looked(); await p.looked();
  assert.deepEqual(newOf(p), ['c'], 'and stays marked while the visit lasts');
  p.left(); at += 5_000; p.returned();
  assert.deepEqual(newOf(p), ['c'], 'a glance elsewhere is the same visit');
  p.left(); at += 61_000; p.returned();
  assert.deepEqual(newOf(p), [], 'gone at the next visit');
  w.copy(jobsOf(['a']), 7); await p.tick(); await p.looked();
  w.copy(jobsOf(['a', 'c']), 8); await p.tick(); await p.looked();
  assert.deepEqual(newOf(p), [], 'one that left and came back was already shown');
});
test('what was shown is kept after a restart, stays small, and goes at disconnect', async () => {
  const w = world(), keys = phoneKeys(), p = await phone(w, keys); await connected(w, p);
  w.copy(jobsOf(['a']), 5); await p.tick(); await p.looked();
  const again = await phone(w, keys); w.copy(jobsOf(['a', 'b']), 6); await again.tick(); await again.looked();
  assert.deepEqual(newOf(again), ['b']);
  const many = Array.from({length: 700}, (_, n) => `j${n}`);
  w.copy(jobsOf(many.slice(0, 400)), 7); await again.tick(); await again.looked();
  w.copy(jobsOf(many.slice(400)), 8); await again.tick(); await again.looked();
  assert.equal(JSON.parse(keys.held.get('known')).now.seen.length, 500);
  await again.disconnect();
  assert.ok(!keys.held.get('known').includes('seen'));
});
test('what Always on found is marked too, and only an unreadable mark of it is kept', async () => {
  const w = world(), {p, one, look} = await watching(w);
  w.copy(listsWith([JOB]), 2, {one}); await look(); await p.looked();
  w.live = found('Role of live', 'https://example.com/7'); await look(1); await p.looked();
  assert.deepEqual(newOf(p), [], 'the first answer of Always on is not new either, though the computer\'s jobs were looked at before it came');
  w.live = {...w.live, jobs: [...w.live.jobs, {...w.live.jobs[0], id: '9', title: 'Second live', link: 'https://example.com/9'}]}; await look(1); await p.looked();
  assert.deepEqual(newOf(p), ['live 9']);
  const kept = [...p.keys.held.values()].map(String).join('\n');
  for (const text of ['example.com', 'Second live', 'Role of live', 'live 9']) assert.ok(!kept.includes(text), text);
  const {seen, salt} = JSON.parse(p.keys.held.get('known')).now;
  assert.equal(fromText(salt).length, 32);
  assert.ok(seen.every(mark => fromText(mark).length === 8));
});
test('a job that goes from Always on to the computer is the same job: it is not new a second time', async () => {
  const w = world(), {p, one, look} = await watching(w);
  w.copy(listsWith([JOB]), 2, {one}); w.live = found('Role of live', 'https://example.com/7'); await look(); await look(1); await p.looked();
  p.left(); p.returned();
  w.copy(made({jobs: [JOB, {...JOB, id: 'moved', link: 'https://example.com/7'}]}), 3, {one}); await look(1); await p.looked();
  assert.equal(p.view().lists.jobs.length, 2);
  assert.deepEqual(newOf(p), []);
});
