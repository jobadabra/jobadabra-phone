// The phone's connection to its computer: asking, the number, being allowed, ending it. One owner of what is known (`known`, kept in the Keychain); the screens only show `view`.
// Invariants: one computer at a time, and the old connection ends only when the new one is allowed; the keys and the lists here go at once when it ends, and our site is told again and again until it answers;
//   only our site's own word "disconnected" ends a connection, never a lost network or an odd answer; nothing here is logged.
import {codeOf, fromText, isKey, join, keysOf, lockFor, numberOf, pledgeOf, toText} from './pair.mjs';
import {SITE} from './site.mjs';

/** -> {status, ...reply}; status 0 = no answer. */
export async function callSite(method, path, {token, body} = {}, fetchIt = fetch) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 15_000);
  try {
    const reply = await fetchIt(`${SITE}/api/phone/${path}`, {method, signal: stop.signal, credentials: 'omit', headers: {'Content-Type': 'application/json', ...(token ? {Authorization: `Bearer ${token}`} : {})}, ...(body ? {body: JSON.stringify(body)} : {})});
    return {...(await reply.json().catch(() => ({}))), status: reply.status};
  } catch { return {status: 0}; } finally { clearTimeout(timer); }
}
const ended = reply => reply.status === 410 && reply.error === 'disconnected';

/** `view`: {screen, number, offline, telling}. screen: loading, locked, start, asking, number, replace, no-code, no-net, refused, ended, failed, connected, stopped. `telling`: a disconnect our site has not heard of yet. */
export function createConnection({keys, call = callSite, onChange = () => {}}) {
  let known = {now: null, next: null, leaving: []}, screen = 'loading', offline = false, code = null, turn = 0, ticking = false, saving = Promise.resolve();
  const view = () => ({screen, offline, telling: known.leaving.length > 0, number: screen === 'number' ? numberOf(keys, {shown: fromText(known.next.shown), hello: fromText(known.next.hello)}) : ''});
  const go = name => { if (name) screen = name; onChange(view()); };
  const save = () => { const text = JSON.stringify(known); return (saving = saving.catch(() => {}).then(() => keys.save(text))); };
  const rest = () => (known.now ? 'connected' : 'start');
  const drop = name => keys.forget(name).catch(() => {});

  /** Ends the request that is under way, here first. */
  async function end(name) {
    const gone = known.next;
    turn++;
    if (gone) { known = {...known, next: null, leaving: [...known.leaving, gone.token]}; drop(gone.name); }
    go(name);
    if (gone) await save();
  }

  async function ask() {
    const {link, qr} = code;
    await end('asking');
    const mine = turn, name = Array.from(keys.random(8), byte => byte.toString(16).padStart(2, '0')).join('');
    const shown = join(await keys.make(name), keys.random(32));
    const reply = await call('POST', 'ask', {body: {link, pledge: pledgeOf(keys, shown), model: keys.model}});
    if (mine !== turn) { if (reply.status === 200) { known = {...known, leaving: [...known.leaving, reply.phone]}; await save(); } return drop(name); }
    if (reply.status !== 200) { drop(name); return go({0: 'no-net', 410: 'no-code'}[reply.status] || 'refused'); }
    code = null;
    known = {...known, next: {link, qr, name, shown: toText(shown), id: reply.id, token: reply.phone, hello: ''}};
    await save();
    return undefined;
  }

  /** One look at the request: each step only from the one before. The computer's key is taken once; another one later means somebody stands between the two. */
  async function step() {
    const mine = turn, {token, id, name, shown, qr} = known.next, reply = await call('GET', 'me', {token});
    if (mine !== turn) return undefined;
    offline = reply.status === 0;
    if (ended(reply)) { known = {...known, next: null}; turn++; drop(name); go('ended'); return save(); }
    if (reply.status !== 200 || reply.state === 'asked') return go();
    if ((known.next.hello && known.next.hello !== reply.hello) || (reply.state !== 'answered' && !known.next.hello)) return end('failed');
    if (reply.state === 'answered') {
      let hello;
      try { hello = fromText(reply.hello); } catch { hello = []; }
      if (!isKey(hello)) return end('failed');
      known = {...known, next: {...known.next, hello: reply.hello}};
      await save();
      if (mine !== turn) return undefined;
      const sent = await call('POST', 'keys', {token, body: {keys: keysOf(keys, {shown: fromText(shown), hello, qr})}});
      return mine === turn && sent.status === 200 ? go('number') : undefined;   // no answer: the next look says how far it came
    }
    if (reply.state === 'shown') return go('number');
    try { await keys.takeLock(name, fromText(known.next.hello), fromText(reply.lock), lockFor(id, reply.key), fromText(qr)); } catch (error) { return error?.code === 'ERR_KEYCHAIN_TROUBLE' ? undefined : mine === turn ? end('failed') : undefined; }
    if (mine !== turn) return drop(name);
    const old = known.now;
    known = {now: {id, token, name, hello: known.next.hello, key: reply.key}, next: null, leaving: old ? [...known.leaving, old.token] : known.leaving};
    turn++;
    if (old) drop(old.name);
    go('connected');
    return save();
  }

  async function check() {
    const mine = turn, now = known.now, reply = await call('GET', 'me', {token: now.token});
    if (mine !== turn || known.now !== now) return undefined;
    offline = reply.status === 0;
    if (!ended(reply)) return go();
    known = {...known, now: null};
    code = null;
    drop(now.name);
    go('stopped');
    return save();
  }

  /** Tells our site of what ended here. Kept until it has answered. */
  async function tell() {
    for (const token of known.leaving) {
      const reply = await call('DELETE', 'me', {token});
      if (reply.status !== 200 && !ended(reply)) continue;
      known = {...known, leaving: known.leaving.filter(one => one !== token)};
      go();
      await save();
    }
  }

  return {
    view,
    /** Reads what is known. A locked phone or a Keychain that does not answer is not "nothing": it is asked again. */
    async load() {
      let text;
      try { text = await keys.load(); } catch { return go('locked'); }
      try { const was = JSON.parse(text || 'null'); if (Array.isArray(was?.leaving)) known = {now: was.now || null, next: was.next || null, leaving: was.leaving}; } catch { /* not readable any more: as if nothing was known, and the person connects again */ }
      if (screen === 'loading' || screen === 'locked') go(known.next ? 'asking' : rest());
      return undefined;
    },
    /** A link the phone was opened with -> was it the computer's code? With a computer connected already, the person is asked first: a code from anywhere must not end that connection by itself. */
    take(url) {
      const found = codeOf(url);
      if (!found) return false;
      if (found.link === known.next?.link || found.link === code?.link) return true;
      code = found;
      if (known.now) end('replace').catch(() => {}); else ask().catch(() => go('refused'));
      return true;
    },
    ask: () => ask().catch(() => go('refused')),
    /** Cancel, Close, or "keep the one I have": the code is let go too, so it can be scanned again. */
    async cancel() { code = null; await end(rest()); },
    async disconnect() {
      const gone = known.now;
      if (!gone) return go('start');
      turn++;
      known = {...known, now: null, leaving: [...known.leaving, gone.token]};
      drop(gone.name);
      go('start');
      return save();
    },
    /** One look; the screen calls it while it is in front. -> how long until the next, in ms. */
    async tick() {
      if (ticking || screen === 'loading' || screen === 'locked') return 2000;
      ticking = true;
      try { if (known.next) await step(); else if (known.now) await check(); await tell(); } catch { /* the Keychain did not answer: the next look tries again */ } finally { ticking = false; }
      return known.next || screen === 'asking' ? 2000 : 20_000;
    },
  };
}
