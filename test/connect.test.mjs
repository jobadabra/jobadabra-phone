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
    forget: async name => { for (const kind of ['agree', 'sign', 'copy']) held.delete(`${kind}.${name}`); },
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
    assert.equal(q.view().screen, 'connected', String(reply.status)); assert.equal(q.view().offline, reply.status === 0);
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
