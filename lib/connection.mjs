// The phone's connection to its computer: asking, the number, being allowed, the lists and the presses, ending it. One owner of what is known (`known`, kept in the Keychain); the screens only show `view`.
// Invariants: one computer at a time, and the old connection ends only when the new one is allowed; the keys and the lists here go at once when it ends, and our site is told again and again until it answers;
//   only our site's own word "disconnected" ends a connection, never a lost network or an odd answer; nothing here is logged;
//   a copy counts only after it opened and was kept, and one with a lower number than the last is never taken; what is kept on the phone is the locked copy, never the open lists;
//   what Always on found (`live`) and what our server's store holds (lib/store.mjs) are held in memory only, never written to the phone, and go with the connection —
//   all but a mark that this phone has shown a job (`now.seen`): 8 bytes of HMAC of its link (its id where it has none) under a random key made on this phone (`now.salt`). The mark alone does not tell
//   which job; whoever also has the key can only test a link they already know. At most 500, and they go with the connection;
//   which of the computer's copy and the store is shown: lib/copy.mjs pickOf.
import {DONE, ENDS, FOCUS, PRESSES, aboutCopy, aboutPress, answered, atMove, awayOf, drawn, isLive, liveOf, listsOf, madeLine, notHeld, pageOf, pickOf, pressed, recorded, tooLate} from './copy.mjs';
import {noted} from './lists.mjs';
import {codeOf, fromText, isKey, join, keysOf, lockFor, numberOf, pledgeOf, toText} from './pair.mjs';
import {SITE} from './site.mjs';
import {createStore} from './store.mjs';

/** -> {status, ...reply}; status 0 = no answer. */
export async function callSite(method, path, {token, body} = {}, fetchIt = fetch) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 15_000);
  try {
    const reply = await fetchIt(`${SITE}${path.startsWith('/') ? path : `/api/phone/${path}`}`, {method, signal: stop.signal, credentials: 'omit', headers: {'Content-Type': 'application/json', ...(token ? {Authorization: `Bearer ${token}`} : {})}, ...(body ? {body: JSON.stringify(body)} : {})});
    return {...(await reply.json().catch(() => ({}))), status: reply.status};
  } catch { return {status: 0}; } finally { clearTimeout(timer); }
}
// One live database (owner, 1 Jan 2027): for an account that has moved (our site says so, lib/store.mjs `moved`, kept as `known.now.moved`) the phone reads and writes only our server:
// no locked copy and nothing for the computer to collect. The last answer is kept in the protected file, for no internet.
const KEEP_MS = 60_000;   // an unchanged answer is written again at most this often, so its "As of" stays near the truth
const UNDO_MS = 5000, READER_UNDO_MS = 15_000;   // how long a Dismiss can be taken back before it leaves the phone; longer with a screen reader, which first has to say it and find the button
const LIVE_EVERY_MS = 60_000;   // what Always on found is asked less often than the copy
const AWAY_MS = 60_000, HOLD_MS = 1500, FLUSH_MS = 3000;   // back after this long, or at a start: the kept lists wait this long at most for our site's answer
const ended = reply => reply.status === 410 && reply.error === 'disconnected';

/** `view`: {screen, number, offline, telling}. screen: loading, locked, start, asking, number, replace, no-code, no-net, not-yet, refused, ended, failed, connected, stopped. `lists`: null until the first copy opened; `unseen`: ids of jobs first shown in this visit; `made`: when the computer made them; `kept`: jobs the computer left as they were, and what this phone had asked; `telling`: a disconnect our site has not heard of yet; `stored`: the lists shown are the store's, `got`: when our server was last heard about them; `live`, `away`: what Always on found beside the copy (lib/copy.mjs liveOf, awayOf). `checking`: keep the lists covered a moment, our site may say this phone was disconnected. */
export function createConnection({keys, call = callSite, onChange = () => {}, now: clock = Date.now, holdMs = HOLD_MS, undoMs = UNDO_MS, readerMs = READER_UNDO_MS, flushMs = FLUSH_MS}) {
  let known = {now: null, next: null, leaving: []}, screen = 'loading', offline = false, misses = 0, code = null, turn = 0, ticking = false, saving = Promise.resolve(), lists = null, kept = {}, live = null, asked = -Infinity, looking = false;
  // `waiting`: the Dismiss that can still be undone, {id, job, replaced, timer}. Held in memory only: the press itself is saved at once, so an app closed meanwhile sends it at its next start.
  let more = false, reading = false, waiting = null, keying = null, sending = null, checking = false, held = null, gone = null, emptied = '', unseen = new Set();   // gone: when the app left the front; emptied: whose kept copy was let go
  const store = createStore({call, now: clock});
  let written = 0;   // when the kept server answer was last written
  const unwait = () => { clearTimeout(waiting?.timer); waiting = null; };
  const clear = () => { unwait(); written = 0; lists = null; kept = {}; live = null; asked = -Infinity; misses = 0; offline = false; unseen = new Set(); marked.clear(); store.clear(); };
  const moved = () => !!known.now?.moved;
  const current = () => (moved() ? pickOf(null, store.lists()) : pickOf(lists, store.lists(), clock()));
  const marked = new Map();   // link or id -> its mark: view() runs often, the fingerprint once
  const markOf = (salt, job) => { const of = job.link || job.id; if (!marked.has(of)) marked.set(of, toText(keys.hmac(fromText(salt), new TextEncoder().encode(of)).subarray(0, 8))); return marked.get(of); };
  const view = () => {
    const {shown, stored} = current(), up = screen === 'connected' && !!shown;
    const found = up && live && stored ? {...live, jobs: []} : live;   // the server merges Always on's finds into the store's jobs itself
    const drawnLists = up ? drawn({...shown, apply: shown.apply ?? lists?.apply}, known.now?.presses || [], clock(), known.now?.asked) : null, beside = up ? liveOf(found, shown, clock()) : null;
    const fresh = unseen.size ? [...drawnLists?.jobs || [], ...beside?.jobs || []].filter(job => unseen.has(markOf(known.now.salt, job))).map(job => job.id) : [];
    // Why (2 Jan 2027): a moved account's Applying rows are still the computer's, so with it off they stood as if live ("Jobadabra is filling these by itself"). It refreshes `made` while it is on
    // (jobadabra desktop/lib/store-push.js META_MS). Only on our server's word of now: a kept answer does not show what the computer sent since.
    const away = up && (!moved() || (!offline && store.current())) ? awayOf(live, shown.made, clock(), stored) : null;
    return {screen, checking, offline, undo: waiting?.id || null, undoing: waiting?.what || null, telling: known.leaving.length > 0, made: moved() ? '' : shown?.made || '', stored, got: shown?.got || '', kept,
      ...(moved() ? {moved: true, asOf: (offline || !store.current()) && shown?.got ? `As of ${madeLine(shown.got)}` : ''} : {}), unseen: fresh,
      live: beside, away,
      lists: drawnLists, number: screen === 'number' ? numberOf(keys, {shown: fromText(known.next.shown), hello: fromText(known.next.hello)}) : ''};
  };
  const go = name => { if (name) screen = name; onChange(view()); };
  const save = () => { const text = JSON.stringify(known); return (saving = saving.catch(() => {}).then(() => keys.save(text))); };
  // One unanswered call is not yet "offline": right after the phone wakes, the first one often fails. The next look comes at once, and only a second miss is said.
  const heard = reply => { misses = reply.status === 0 ? misses + 1 : 0; offline = misses > 1; };
  const rest = () => (known.now ? 'connected' : 'start');
  const release = () => { clearTimeout(held); if (checking) { checking = false; go(); } };
  /** Covers the lists until our site has answered; never longer than a moment, so a slow network hides nothing. */
  const hold = () => { if (!known.now) return; checking = true; clearTimeout(held); held = setTimeout(release, holdMs); };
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
    if (reply.status !== 200) { drop(name); return go({0: 'no-net', 404: 'not-yet', 410: 'no-code'}[reply.status] || 'refused'); }   // 404: our site has this switched off
    code = null;
    known = {...known, next: {link, qr, name, shown: toText(shown), id: reply.id, token: reply.phone, hello: ''}};
    await save();
    return undefined;
  }

  /** One look at the request: each step only from the one before. The computer's key is taken once; another one later means somebody stands between the two. */
  async function step() {
    const mine = turn, {token, id, name, shown, qr} = known.next, reply = await call('GET', 'me', {token});
    if (mine !== turn) return undefined;
    heard(reply);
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
    if (known.now) await flush();
    if (mine !== turn) return drop(name);
    const old = known.now;
    known = {now: {id, token, name, hello: known.next.hello, key: reply.key}, next: null, leaving: old ? [...known.leaving, old.token] : known.leaving};
    turn++;
    clear();
    if (old) drop(old.name);
    go('connected');
    return save();
  }

  /** The kept copy, at a start: the lists are there before the network answers. One that does not open is asked for again. */
  async function openKept() {
    const now = known.now, mine = turn;
    if (now?.moved) {
      if (store.lists()) return;
      const was = JSON.parse(await keys.kept(now.name) || 'null');
      if (mine === turn && was?.live === 1) store.restore(was.lists);
      return;
    }
    if (!now?.n || lists) return;
    const was = JSON.parse(await keys.kept(now.name) || 'null'), found = was && listsOf(await keys.openCopy(now.name, was.copy, aboutCopy(was.key, was.n)).catch(() => ''));
    if (mine === turn && found) lists = found;
  }
  /** Has this connection ended? Another turn alone does not end it: a new code scanned meanwhile leaves it as it is until the new computer allows this phone. */
  const over = now => known.now?.name !== now.name;
  /** A new copy: its key first when the computer changed it, then opened, then kept, and only then counted. */
  async function takeCopy(reply, now) {
    if (!(reply.n >= (now.n || 0)) || !reply.copy) return;
    if (reply.key !== now.key) {
      if (!reply.lock) return;   // the computer has not locked this key for us yet
      keying = (async () => {
        await keys.takeLock(now.name, fromText(now.hello), fromText(reply.lock), lockFor(now.id, reply.key), new Uint8Array(0));
        if (!over(now)) known = {...known, now: {...known.now, key: reply.key}};
      })();
      try { await keying; } finally { keying = null; }
      if (over(now)) return drop(now.name);
      await save();
    }
    const found = listsOf(await keys.openCopy(now.name, reply.copy, aboutCopy(reply.key, reply.n)));
    if (!found || over(now)) return;
    await keys.keep(now.name, JSON.stringify({n: reply.n, key: reply.key, copy: reply.copy}));
    emptied = '';
    if (over(now)) return drop(now.name);   // ended meanwhile: what was just written goes too
    const told = answered(known.now.presses || [], found, clock());
    lists = found;
    if (live) live = {...live, jobs: notHeld(live.jobs, found)};   // what a copy has held is the computer's from then on, also after it is dismissed there
    kept = {...Object.fromEntries(Object.entries(kept).filter(([id, what]) => found.jobs.some(job => job.id === id && (what === 'dismiss' || job.saved)))), ...told.kept};
    known = {...known, now: {...known.now, n: reply.n, presses: told.presses}};
    go();
    await save();
  }
  /** Our site holds no copy any more: the one kept here goes too. Its number stays, so an older copy is still never taken. Only the site's own word does this. */
  async function letCopyGo(now) {
    if (!now.n || over(now) || emptied === now.name) return;
    await keys.keep(now.name, '');
    emptied = now.name;
    lists = null; kept = {};
    go();
  }
  /** The time to undo is over: the Dismiss counts and leaves. */
  function confirm() {
    if (!waiting) return;
    unwait();
    go();
    sendPresses().catch(() => {});
  }
  /** Before a connection is left: what still waits gets a short chance to go. What does not is gone with the connection, as the person asked. */
  async function flush() {
    confirm();   // a Dismiss that could still be undone counts now
    let timer;
    await Promise.race([sendPresses().catch(() => {}), new Promise(done => { timer = setTimeout(done, flushMs); })]);
    clearTimeout(timer);
  }
  /**
   * Presses on their way to the computer, each until our site has it. One run at a time, so a press is never on its way twice; one made meanwhile goes in the same run.
   * The same press may be posted again after a lost answer: its id makes it one.
   */
  function sendPresses() {
    more = true;
    const name = known.now?.name;
    // A run belongs to one connection: one left hanging on an old connection holds nothing back on the new one.
    if (!sending || sending.name !== name) {
      const mine = {name};
      // Asked for after the run's last look but before the run is over (a Dismiss, then at once a Disconnect): `more` starts another.
      mine.run = drain(name).finally(() => { if (sending === mine) sending = null; }).then(() => (more && known.now?.name === name ? sendPresses() : undefined));
      sending = mine;
    }
    return sending.run;
  }
  async function drain(name) {
    const rejected = [];   // malformed, our site says: left out of this run so that the later ones still go; it stays until its normal end
    const leftOut = one => rejected.some(no => no.id === one.id || (no.what === 'dismiss' && one.what === 'apply' && no.job === one.job));   // never the Apply without its Dismiss
    for (;;) {
      more = false;
      await keying?.catch(() => {});   // a new key is being taken: a press is locked only with the key its number names
      // Held back: the Dismiss that can still be undone, and an Apply of its job, which must not reach the computer without it.
      const held = one => !!waiting && (one.id === waiting.id || (one.what === 'apply' && one.job === waiting.job));
      const now = known.now;
      if (!now || now.name !== name) return;
      const press = (now.presses || []).find(one => !one.sent && !one.no && !held(one) && !leftOut(one) && !tooLate(one, clock()));
      if (!press) return;
      if (now.moved) {
        const said = await act(now, press);
        if (said === 'malformed') rejected.push(press);
        if (said) continue;
        return;
      }
      const body = toText(await keys.lockPress(now.name, JSON.stringify({do: press.what, job: press.job, at: press.at}), aboutPress(now.id, press.id, now.key)));
      const reply = await call('POST', 'press', {token: now.token, body: {id: press.id, body}});
      if (over(now)) return;
      if (reply.status === 400) { rejected.push(press); continue; }
      if (reply.status !== 200) return;   // full, or no answer: the next look tries again
      known = {...known, now: {...known.now, presses: known.now.presses.map(one => (one.id === press.id ? {...one, sent: true} : one))}};
      go();
      await save();
    }
  }

  /** One press written straight to the database -> go on with the next. The site's "gone" or "sent" ends it: there is nothing left to write. Anything else is tried again. */
  async function act(now, press) {
    const reply = await call('POST', 'act', {token: now.token, body: {opId: press.id, job: press.job, what: press.what, ...(press.notes ? {notes: press.notes} : {}), ...(press.of ? {of: press.of} : {})}});
    if (over(now)) return false;
    if (reply.status === 400) return 'malformed';   // left out of this run as on the copy's way, so that the later ones still go
    const done = (reply.status === 404 && reply.error === 'gone') || (reply.status === 409 && reply.error === 'sent');
    if (reply.status !== 200 && !done) return false;
    // Why (2 Jan 2027): a Dismiss the account refused (something is prepared or started for the job) was dropped like a written one, and the job came back with no word.
    if (reply.status === 409 && done && (press.what === 'dismiss' || press.what === 'unsave')) kept = {...kept, [press.job]: press.what};
    known = {...known, now: {...known.now, presses: known.now.presses.flatMap(one => (one.id !== press.id ? [one] : done ? [] : [{...one, sent: true, written: true}]))}};
    go();
    await save();
    return true;
  }

  /**
   * What Always on found, asked at most once a minute, whatever came of the last time. It runs beside the looks: a slow answer holds up no press and no list.
   * No answer, or one that is not the whole answer, leaves what was there with its own time on it. `got`: when this phone received it, by its own clock.
   */
  async function seeLive(now) {
    if (!current().shown || looking || clock() - asked < LIVE_EVERY_MS) return;
    looking = true; asked = clock();
    try {
      const reply = await call('GET', 'live', {token: now.token});
      if (over(now)) return;
      if (ended(reply)) await lost(now);
      else if (reply.status === 200 && (reply.on === false || isLive(reply))) { live = reply.on ? {...reply, got: clock()} : null; go(); }
    } finally { looking = false; }
  }

  /** What our server's store holds, beside the looks as Always on's results are. */
  async function seeStore(now) {
    // Presses our site had before this ask: one written into the database is in its answer; one our server only took (before the move) may not be there yet.
    const taken = moved() ? (known.now.presses || []).filter(one => one.sent && !one.no) : [], before = store.answers();
    const said = await store.see(now.token);
    if (over(now)) return;
    if (said === 'disconnected') { await lost(now); return; }
    const says = store.moved();
    if (says !== undefined && says !== moved()) await change(now, says);
    else if (says) await keepAnswer(now, said, taken, store.answers() !== before);
    if (said === 'changed') go();
  }
  /** The account moved to the live database, or back: what was kept for the other way goes, and the next look works the new way. */
  async function change(now, to) {
    await keys.keep(now.name, '');
    if (over(now)) return;
    written = 0; lists = null; kept = {}; live = null; asked = -Infinity; emptied = '';
    known = {...known, now: {...known.now, moved: to, ...(to && known.now.presses ? {presses: atMove(known.now.presses)} : {})}};
    await save();
    if (to) await keepAnswer(now, 'changed', [], false);
    go();
  }
  /** The last answer, in the protected file. Nothing to show any more (the yes taken back): what was kept goes too. */
  async function keepAnswer(now, said, taken, answered) {
    const answer = store.kept();
    if (!answer) { if (said === 'changed') await keys.keep(now.name, ''); return; }
    const done = answered ? taken.filter(one => one.written || recorded(one, answer, clock())).map(one => one.id) : [];
    if (done.length) { known = {...known, now: {...known.now, presses: known.now.presses.filter(one => !done.includes(one.id))}}; go(); await save(); }
    if (said !== 'changed' && clock() - written < KEEP_MS) return;
    written = clock();
    await keys.keep(now.name, JSON.stringify({live: 1, lists: answer}));
    if (over(now)) await drop(now.name);
  }

  /** Our site says this phone was disconnected. */
  function lost(now) {
    turn++;
    known = {...known, now: null};
    code = null;
    clear();
    drop(now.name);
    go('stopped');
    return save();
  }

  async function check() {
    const mine = turn, now = known.now;
    await openKept().catch(() => {});
    if (mine !== turn) return undefined;
    if (current().shown) go();
    await sendPresses().catch(() => {});   // first, and whatever becomes of the lists
    if (mine !== turn) return undefined;
    if (moved()) {
      await seeStore(now);
      if (mine !== turn) return undefined;
      seeLive(now).catch(() => {});   // what Always on read in new e-mails is in no record while the computer is off; its jobs already are
      heard({status: store.silent() ? 0 : 200});
      release();
      return go();
    }
    const reply = await call('GET', `lists?after=${lists ? now.n : 0}`, {token: now.token});
    if (mine !== turn) return undefined;
    heard(reply);
    clearTimeout(held); checking = false;
    if (!ended(reply)) {
      go();
      // The store is asked also when the copy is refused or gone: an account that moved has no copy any more, and this is how the phone learns it.
      if (reply.status !== 200) { if (reply.status !== 0) seeStore(now).catch(() => {}); return undefined; }
      if (reply.ok === true && reply.n === 0) await letCopyGo(now);
      else if (!reply.same) await takeCopy(reply, now);
      if (mine !== turn) return undefined;
      seeStore(now).catch(() => {});
      seeLive(now).catch(() => {});
      return undefined;
    }
    return lost(now);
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
      await openKept().catch(() => {});
      if (screen === 'loading' || screen === 'locked') { if (current().shown) hold(); }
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
    /** One application's page for a Focus row -> the job, or null. Only for a moved account, whose phone asks our server; nothing of it is kept. */
    async page(app) {
      const now = known.now;
      if (!now || !moved()) return null;
      const job = await store.job(now.token, app);
      return job && known.now?.token === now.token ? pageOf(job) : null;
    },
    /** The job list is on the screen. A visit lasts until the app was away a while; an empty copy is no first look. */
    async looked() {
      const {lists: own, live: beside, stored} = view();
      if (!known.now || !own) return undefined;
      const salt = known.now.salt || toText(keys.random(32)), marks = jobs => jobs.map(job => markOf(salt, job));
      const said = noted(known.now, {[stored ? 'store' : 'copy']: own.jobs.length ? marks(own.jobs) : null, live: live && !stored ? marks(beside?.jobs || []) : null});
      if (String(said.seen) === String(known.now.seen || []) && String(said.met) === String(known.now.met || [])) return undefined;
      unseen = new Set([...unseen, ...said.unseen]);
      known = {...known, now: {...known.now, salt, seen: said.seen, met: said.met}};
      go();
      return save();
    },
    /** Save, its undo, or Dismiss: shown at once, and sent when there is a connection. */
    async press(what, job, notes) {
      if (!known.now || !PRESSES.includes(what)) return undefined;
      // A press on a Focus row of the live database names its application, and only a row that offers it; everything else is of a listed job.
      const shownRows = view().lists, rows = moved() ? [...(shownRows?.next || []), ...(shownRows?.suggestions || []), ...['yourMove', 'waiting', 'suggestions'].flatMap(name => shownRows?.board?.[name]?.items || [])] : [];
      const row = rows.some(one => one.app === job && (DONE.includes(what) ? one.done === what : [...(one.ways || []), ...(one.acts || [])].some(way => way.press === what)));
      if (FOCUS.includes(what) ? !row : !(row && what === 'dismiss') && !current().shown?.jobs.some(one => one.id === job)) return undefined;
      const undoable = what === 'dismiss' || DONE.includes(what) || ENDS.includes(what);
      if (what === 'apply' && !view().lists?.jobs.some(one => one.id === job && one.canApply)) return undefined;   // once per job, and only for a computer that takes it
      const id = Array.from(keys.random(16), byte => byte.toString(16).padStart(2, '0')).join('');
      // One Undo at a time: the one before counts now. A Save on the waiting job replaces its Dismiss, so that Undo is over too; an Apply keeps waiting with it.
      if (undoable || (waiting?.job === job && what !== 'apply')) confirm();
      const before = known.now.presses || [], presses = pressed(before, {id, what, job, at: clock(), ...(row ? {row: true} : {}), ...(notes ? {notes} : {})});
      if (undoable) waiting = {id, job, what, replaced: before.filter(one => one.job === job && !presses.includes(one)), timer: setTimeout(confirm, reading ? readerMs : undoMs)};
      // The press's id is what takes it back (cancelApply), also after our server has it and this phone no longer holds the press.
      known = {...known, now: {...known.now, presses, ...(what === 'apply' && moved() ? {asked: {...known.now.asked, [job]: id}} : {})}};
      kept = Object.fromEntries(Object.entries(kept).filter(([one]) => one !== job));
      go();
      await save();
      sendPresses().catch(() => {});   // at once: the phone may be locked a moment later. A failed try is made again at the next look.
      return undefined;
    },
    /** Takes a waiting Apply back. One that never got our site's answer is dropped here; the taking back is sent all the same, as our site may have it. A computer that took it keeps it. */
    async cancelApply(job) {
      if (!known.now || !view().lists?.jobs.some(one => one.id === job && one.cancel)) return undefined;
      const before = known.now.presses || [], mine = before.filter(one => one.what === 'apply' && one.job === job).pop(), of = mine?.id || known.now.asked?.[job];
      const id = Array.from(keys.random(16), byte => byte.toString(16).padStart(2, '0')).join('');
      const presses = pressed(before.filter(one => !(one === mine && !one.sent)), {id, what: 'apply_undo', job, of, at: clock()});
      const {[job]: _taken, ...asked} = known.now.asked || {};   // a later Apply on this job from another phone is not this one's to cancel
      known = {...known, now: {...known.now, presses, asked}};
      go();
      await save();
      sendPresses().catch(() => {});
      return undefined;
    },
    /** Takes the last Dismiss back, while it has not left. What it had replaced is there again. */
    async undo() {
      if (!known.now || !waiting) return undefined;
      const {id, replaced} = waiting;
      unwait();
      known = {...known, now: {...known.now, presses: [...(known.now.presses || []).filter(one => one.id !== id), ...replaced]}};
      go();
      await save();
      sendPresses().catch(() => {});
      return undefined;
    },
    /** A screen reader is on, or not: it decides how long the next Dismiss can be undone. */
    reader(on) { reading = !!on; },
    async disconnect() {
      const pressed = known.now;
      if (!pressed) return go('start');
      await flush();
      const gone = known.now;
      if (!gone) return go('start');
      if (gone.name !== pressed.name) return undefined;   // another computer took its place meanwhile: that one was not what was pressed
      turn++;
      clear();
      known = {...known, now: null, leaving: [...known.leaving, gone.token]};
      drop(gone.name);
      go('start');
      return save();
    },
    /** The app is in front again: what our server said no to is asked anew. After a while away the kept lists also wait a moment, as this phone may have been disconnected meanwhile. */
    returned() {
      store.retry();
      if (gone !== null && clock() - gone >= AWAY_MS) { unseen = new Set(); if (current().shown) hold(); go(); }
      gone = null;
    },
    left() { gone = clock(); confirm(); },   // whoever leaves the app meant the Dismiss
    /** One look; the screen calls it while it is in front. -> how long until the next, in ms. */
    async tick() {
      if (ticking || screen === 'loading' || screen === 'locked') return 2000;
      ticking = true;
      try { if (known.next) await step(); else if (known.now) await check(); await tell(); } catch { /* the Keychain did not answer: the next look tries again */ } finally { ticking = false; }
      return misses === 1 ? 1500 : known.next || screen === 'asking' ? 2000 : 20_000;
    },
  };
}
