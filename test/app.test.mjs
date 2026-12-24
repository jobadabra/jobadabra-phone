// Guard: safety, privacy — without it the iPhone app could open addresses inside a home or carrier network for our server's browser, go on carrying data after its form was closed, or take a link that is not ours.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {isPublicAddress, refusal} from '../lib/allowed.mjs';
import {CLOSE, FAIL, OPEN, OPENED, frame, parse, text, untext} from '../lib/frames.mjs';
import {phoneEnd} from '../lib/phone-end.mjs';
import {startRelay} from '../lib/relay.mjs';
import {ask, secretOf} from '../lib/site.mjs';
import {askBehind, begin} from '../lib/front.mjs';

const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const asks = (id, host, port = 443) => frame(OPEN, id, text(JSON.stringify({host, port})));
/** A phone's socket that answers once and stays open. */
const socketAt = (remoteAddress, closed = []) => async host => { let told = false; return {remoteAddress, read: async () => (told ? new Promise(() => {}) : (told = true, text('hello'))), write: async () => {}, finish() {}, close: () => closed.push(host)}; };

test('only public web addresses, by name, by number and by where the name really led', async () => {
  for (const ip of ['127.0.0.1', '10.0.0.4', '192.168.1.1', '172.20.0.1', '169.254.169.254', '100.64.0.1', '::1', 'fe80::1%en0', 'fd00::1', '::ffff:10.0.0.1', '64:ff9b::10.0.0.1', '64:ff9b::a00:1', '64:ff9b::1', '', undefined]) assert.equal(isPublicAddress(ip), false, String(ip));
  for (const ip of ['1.1.1.1', '172.32.0.1', '2606:4700::1111', '64:ff9b::1.1.1.1', '64:ff9b::101:101']) assert.equal(isPublicAddress(ip), true, ip);
  for (const [host, port] of [['jobs.example.com', 22], ['localhost', 80], ['printer.local', 80], ['192.168.1.1', 80], ['router', 443], ['[::1]', 443]]) assert.notEqual(refusal(host, port), '', host);
  const sent = [], closed = [], phone = phoneEnd({send: bytes => sent.push(parse(bytes)), openSocket: socketAt('192.168.1.1', closed)});
  phone.receive(asks(1, 'inside.example.com')); await settle();
  assert.deepEqual([sent.map(each => each.type), untext(sent[0].payload), closed], [[FAIL], 'private address', ['inside.example.com']]);
});

test('past its data limit the phone carries and opens nothing more', async () => {
  const sent = [], closed = [], phone = phoneEnd({limitBytes: 5, send: bytes => sent.push(parse(bytes)), openSocket: socketAt('1.1.1.1', closed)});
  phone.receive(asks(1, 'a.example.com')); await settle();
  assert.deepEqual([sent.map(each => each.type), closed], [[OPENED, CLOSE], ['a.example.com']]);
  phone.receive(asks(2, 'b.example.com'));
  assert.equal(untext(sent.at(-1).payload), 'data limit reached');
});

/** The relay with made-up connections and timers. */
function relay(more = {}) {
  const made = [], told = [], timers = [], closed = [];
  const run = startRelay({...more, openSocket: socketAt('1.1.1.1', closed), onChange: each => told.push(each), wait: (act, ms) => { const timer = {act, ms}; timers.push(timer); return timer; }, stopWait: timer => { if (timer) timer.act = () => {}; },
    connect: () => { const ws = {readyState: 0, sent: [], send: data => ws.sent.push(data), close: () => { ws.readyState = 3; ws.onclose?.(); }, up: () => { ws.readyState = 1; ws.onopen(); }}; made.push(ws); return ws; }});
  return {run, made, told, timers, closed};
}
test('a dropped connection is made again and the data already carried stays counted; one that never came says so', async () => {
  const {run, made, told, timers} = relay();
  made[0].up();
  assert.equal(await run.ready, true);
  made[0].onmessage({data: asks(1, 'a.example.com')}); await settle();
  assert.deepEqual([told.at(-1).state, told.at(-1).bytes], ['on', 5]);
  made[0].close();
  assert.deepEqual([told.at(-1), made.length], [{state: 'lost', bytes: 5}, 1]);
  timers.at(-1).act();
  made[1].up();
  assert.deepEqual([told.at(-1), made.length], [{state: 'on', bytes: 5}, 2]);
  run.stop();
  const never = relay();
  never.timers[0].act();
  assert.equal(await never.run.ready, false);
  never.run.stop();
});

test('a form that was sent or closed ends the phone\'s part; a server that only stumbles does not', async () => {
  for (const [ended, states, connections] of [[true, ['lost', 'lost', 'ended'], 3], [false, ['lost', 'lost', 'lost'], 4]]) {
    const {run, made, told, timers} = relay({hasEnded: async () => ended});
    made[0].up(); await settle(); told.length = 0;
    for (let i = 0; i < 3; i++) { made.at(-1).close(); if (i < 2) timers.at(-1).act(); }
    await settle(); timers.at(-1).act();
    assert.deepEqual([told.map(each => each.state).filter((state, i) => i < 2 || i === told.length - 1), made.length], [states, connections]);
    run.stop();
  }
});

test('the data limit counts over every connection of one opening, and says when it is reached', async () => {
  const {run, made, told, timers} = relay({limitBytes: 8});
  made[0].up(); made[0].onmessage({data: asks(1, 'a.example.com')}); await settle();
  assert.deepEqual(told.at(-1), {state: 'on', bytes: 5});
  made[0].close(); timers.at(-1).act(); made[1].up();
  made[1].onmessage({data: asks(1, 'a.example.com')}); await settle();
  assert.deepEqual(told.at(-1), {state: 'limit', bytes: 10});
  run.stop();
});

test('a connection that died without a close is found and made again; one that answers is kept', async () => {
  const {run, made, told, timers} = relay();
  made[0].up();
  run.wake();
  assert.equal(made[0].sent.at(-1), 'ping');
  made[0].onmessage({data: 'pong'}); timers.at(-1).act();
  assert.deepEqual([made.length, told.at(-1).state], [1, 'on'], 'it answered');
  made[0].close = () => {};   // iOS: no close event ever comes
  run.wake(); timers.at(-1).act();
  assert.equal(told.at(-1).state, 'lost');
  timers.at(-1).act();
  assert.equal(made.length, 2);
  run.stop();
});

test('once its form is closed the phone carries nothing and never connects again', async () => {
  const {run, made, told, timers, closed} = relay();
  made[0].up(); made[0].onmessage({data: asks(1, 'a.example.com')}); await settle();
  run.stop();
  const count = told.length, frames = made[0].sent.length;
  assert.deepEqual(closed, ['a.example.com']);
  made[0].onmessage({data: asks(2, 'b.example.com')}); run.wake(); for (const timer of timers) timer.act(); await settle();
  assert.deepEqual([made.length, told.length, made[0].sent.length], [1, count, frames]);
});

test('only our own links, and every call says it is our page', async () => {
  const key = 'k'.repeat(43);
  assert.equal(secretOf(`https://www.jobadabra.top/ready-form#${key}`), key);
  assert.equal(secretOf(` jobadabra-form://open#${key}\n`), key);
  for (const link of [`https://evil.example/ready-form#${key}`, `https://www.jobadabra.top.evil.example/ready-form#${key}`, 'https://www.jobadabra.top/ready-form', `jobadabra-form://open#${key}x`, '', null]) assert.equal(secretOf(link), '', String(link));
  const calls = [], reply = await ask('open', {link: key}, async (url, options) => { calls.push([url, options.headers.Origin, options.method]); return {status: 410, json: async () => ({ok: false})}; });
  assert.deepEqual([calls, reply], [[['https://www.jobadabra.top/api/ready/phone/open', 'https://www.jobadabra.top', 'POST']], {ok: false, status: 410}]);
  assert.deepEqual(await ask('form', undefined, async () => { throw new Error('offline'); }), {status: 0});
});

test('a site that never answers is "no answer" after the limit, and the request is given up', async () => {
  let given;
  const reply = await ask('form', undefined, (url, {signal}) => { given = signal; return new Promise(() => {}); }, 5);
  assert.deepEqual([reply, given.aborted], [{status: 0}, true]);
});

test('the start never waits and never breaks: no link, a link that cannot be read, a question that fails', async () => {
  const run = async over => { const did = []; await begin({first: async () => null, take: url => { did.push(url); return !!url; }, resume: async () => did.push('asks'), failed: () => did.push('start page'), ...over}); return did; };
  assert.deepEqual(await run({}), [null, 'asks']);
  assert.deepEqual(await run({first: async () => 'link'}), ['link']);
  for (const first of [() => { throw new Error('x'); }, async () => { throw new Error('x'); }]) assert.deepEqual(await run({first}), [null, 'asks']);
  assert.deepEqual(await run({resume: async () => { throw new Error('x'); }}), [null, 'start page']);
  assert.match(readFileSync(new URL('../FormFlow.js', import.meta.url), 'utf8'), /useState\('home'\)/, 'the first page is there before anything is asked');
});

test('behind the start page: asked again with pauses until it answers; only a first answer opens a kept form by itself', async () => {
  const kept = {status: 200, form: {held: true}}, run = async (replies, more = {}) => { const waits = []; const next = await askBehind({ask: async () => replies.shift(), old: () => false, covered: () => false, wait: async ms => { waits.push(ms); }, ...more}); return [next, waits]; };
  assert.deepEqual(await run([kept]), ['open', []]);
  assert.deepEqual(await run([{status: 0}, {status: 503}, kept]), ['waits', [5000, 15_000]]);
  assert.deepEqual(await run([{status: 410}]), ['home', []]);
  assert.deepEqual(await run([kept], {covered: () => true}), ['waits', []]);
  assert.deepEqual(await run([{status: 0}, {status: 0}, {status: 0}, {status: 0}, {status: 0}, {status: 410}]), ['home', [5000, 15_000, 30_000, 60_000, 60_000]]);
  assert.deepEqual(await run([kept], {old: () => true}), [null, []], 'a link or a press took over');
});
