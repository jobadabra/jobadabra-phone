// Focus, Jobs and Applying from our server's store of the person's account (jobadabra-web docs/superpowers/specs/2026-12-30-server-store-design.md, "The phone's read path"): read only, so they stay current with the computer off.
// The server builds Jobs and Applying itself; Focus is what the computer last pushed, and `made` is when it did.
// Invariants: held in memory only here; with the locked copy in use, never written to the phone (after a start the copy shows until this answers). For an account moved to the one live database (the answer says `moved`) Focus is the site's own
//   (/api/store/focus) and lib/connection.mjs keeps the last answer in the protected file, for no internet. Otherwise Where our site does not offer it, nothing here shows;
//   "no consent" and "not allowed" drop what was read; only the caller ends a connection, and only on our site's own "disconnected"; nothing here is logged.
const LISTS = {focus: 20, jobs: 130, applying: 100};   // jobs: up to 100 saved and at least 30 not yet decided on; the rest are the locked copy's limits (jobadabra desktop/lib/phone-lists.js)
const OFF_MS = 10 * 60_000, LATER_MS = 60_000;
// Not given to this phone (yet): the person may be about to press Allow on the computer, so it asks again soon, then ever more rarely. Our site answers "not asked yet" and "Not now" alike, so it must settle.
const SOON_MS = [15_000, 30_000, 60_000, 120_000, 300_000];

const word = value => (typeof value === 'string' ? value : '');
const words = value => (Array.isArray(value) ? value.filter(one => typeof one === 'string') : []);
const fitOf = value => (Number.isFinite(value) ? value : null);
const text = (item, names) => Object.fromEntries(names.map(name => [name, word(item[name])]));
// An Apply asked of the computer, as the account has it (jobadabra-web `settings/phone_apply`): waiting for a computer, taken by one, or not started and why.
const askOf = ask => (['waiting', 'taken', 'no'].includes(ask?.state) ? {ask: {state: ask.state, why: word(ask.why), at: word(ask.at)}} : {});
const SHAPES = {
  focus: item => word(item.title) && {...text(item, ['kind', 'title', 'company', 'line', 'due', 'tone', 'button', 'link', 'job', 'app']), ...(typeof item.applied === 'boolean' ? {applied: item.applied} : {})},
  jobs: item => word(item.role) && {...text(item, ['role', 'company', 'place', 'mode', 'reason', 'found', 'posted', 'link', 'about']), fit: fitOf(item.fit), fits: words(item.fits), check: words(item.check), saved: item.saved === true,
    // Why (2 Jan 2027): a moved account has no copy from the computer to take the posting's facts from (lib/copy.mjs detailed), so dropped here they were nowhere.
    ...text(item, ['salary', 'contract', 'workload', 'seniority', 'languages', 'technologies', 'remote', 'visa', 'onCall', 'deadline']), does: words(item.does), ...askOf(item.ask)},
  applying: item => word(item.role) && {...text(item, ['role', 'company', 'place', 'mode', 'step', 'section', 'mark', 'sent', 'form']), fit: fitOf(item.fit)},
};
/** Is this an answer of the store, fit to be read? */
export const isAnswer = reply => reply.ok === true && typeof reply.rev === 'string' && typeof reply.full === 'boolean' && Array.isArray(reply.items);
/** A list's items as the screens' code takes them, in the server's order. One this app cannot draw is left out. */
export function listOf(items, name) {
  return items.filter(item => item && item.list === name && word(item.id) && SHAPES[name](item))
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)).slice(0, LISTS[name]).map(item => ({id: item.id, ...SHAPES[name](item)}));
}

/**
 * `call`: lib/connection.mjs callSite. `see(token)` -> 'changed', 'disconnected' or undefined. `lists()` -> the three lists in the locked copy's own form, with `got`: when our server was last heard; null while there is none to show.
 * Where our site does not offer the store (404), it is asked again after 10 minutes, not at every look; where it does not give it to this phone (403), after SOON_MS first, then every 10 minutes.
 */
export function createStore({call, now: clock = Date.now}) {
  let moved;   // the site's last word on whether this account has moved; undefined until it answered
  let restored = false, current = false, silent = false, focusRev = '', answers = 0;   // current: what is held is our server's last answer, whole. answers: how many reads it has answered
  let held = null, rev = '', got = 0, offered = false, again = -Infinity, looking = false, age = 0, refusals = 0;
  const forget = () => { restored = false; current = false; held = null; rev = ''; focusRev = ''; offered = false; };
  const refused = () => { const said = hide(); forget(); moved = false; return said; };   // no yes, or no right to read: nothing read stays
  const wait = ms => { again = clock() + ms; };
  /** Not offered any more -> was something on the screen? */
  const hide = () => { const had = offered; offered = false; wait(OFF_MS); return had ? 'changed' : undefined; };

  async function see(token) {
    if (looking || clock() < again) return undefined;
    looking = true;
    const mine = age;
    try {
      const reply = await call('GET', rev ? `store?after=${encodeURIComponent(rev)}` : 'store', {token});
      silent = reply.status === 0;
      if (mine !== age || reply.status === 0) return undefined;   // the connection ended, or no network: the next look asks again
      if (reply.status === 410 && reply.error === 'disconnected') return 'disconnected';
      if (reply.status === 401 || reply.status === 403) { const said = refused(); wait(SOON_MS[refusals++] ?? OFF_MS); return said; }
      // The account is being moved, a moved account's store is switched off (it has no other copy to fall back to), or our server's trouble: none of them is "no", so what is shown stays, said with its time.
      const moving = reply.status === 503 && reply.error === 'moving';
      if (moving || (reply.status === 404 && moved) || reply.status === 429 || reply.status >= 500) {
        current = false;
        wait(reply.status === 404 ? OFF_MS : LATER_MS);
        return moving || reply.status === 404 ? 'changed' : undefined;
      }
      if (reply.status !== 200 || !isAnswer(reply) || (!reply.full && !held)) { if (reply.status === 404) moved = false; return hide(); }   // switched off, or an answer this app does not know: kept, not shown
      const live = reply.moved === true;
      if (moved !== undefined && moved !== live) focusRev = '';
      moved = live;
      let changed = !offered || reply.full;
      if (reply.full) held = {...Object.fromEntries(Object.keys(LISTS).map(name => [name, listOf(reply.items, name)])), ...(live ? {focus: held?.focus || [], ...(held?.boardLive && {board: held.board, boardLive: true})} : {}), made: word(reply.made)};
      // `canAsk`: a computer of a moved account said it can take an Apply. It stands beside the items, so it is taken from every answer.
      const canAsk = live && reply.canAsk === 1 ? 1 : 0, asks = live && held.canAsk !== canAsk;
      if (live) held = {...held, canAsk};
      changed ||= asks;
      rev = reply.rev; got = clock(); offered = true; refusals = 0;
      const focus = live ? await seeFocus(token, mine) : false;
      if (mine !== age) return undefined;
      current = focus !== null;
      if (focus !== null) answers++;   // a Done is confirmed only by Focus: without its answer the press stays laid over the old step
      if (focus) changed = true;
      return changed ? 'changed' : undefined;
    } finally { looking = false; }
  }

  /** Focus as the site works it out from the rows -> did it change; null for no answer or an odd one, which leaves what was there. */
  async function seeFocus(token, mine) {
    const reply = await call('GET', `/api/store/focus?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')}`, {token});
    if (mine !== age || reply.status !== 200 || reply.ok !== true || !Array.isArray(reply.items)) return null;
    if (focusRev && reply.rev === focusRev) return false;
    focusRev = word(reply.rev);
    // Why (2 Jan 2027): a moved account's phone has no copy from the computer, so the board (Waiting on them, Suggestions) comes with this answer; a site that sends none keeps the view of before.
    const {board: _, boardLive: __, ...was} = held || {};
    held = {...was, ...(reply.board && typeof reply.board === 'object' && {board: reply.board, boardLive: true}), focus: reply.items.filter(item => item && SHAPES.focus(item)).slice(0, LISTS.focus).map(item => SHAPES.focus(item))};
    return true;
  }

  return {
    see,
    /** One application's page, for a Focus row's "Open job" -> the job, or null when it cannot be had (no network, a site without this read, an odd answer): the caller opens the address instead. */
    async job(token, app) {
      const reply = await call('GET', `/api/store/job?app=${encodeURIComponent(app)}`, {token});
      const item = reply.status === 200 && reply.ok === true ? reply.job : null;
      return item && word(item.id) && SHAPES.jobs(item) ? {id: item.id, ...SHAPES.jobs(item), stage: word(item.stage)} : null;
    },
    /** Did the last ask get no answer at all? */
    silent: () => silent,
    moved: () => moved,
    /** Is what is held our server's last answer? Not while it is only what was kept, or the server could not give a newer one. */
    current: () => current,
    answers: () => answers,
    /** What was read, to keep on the phone, and the same put back at a start: shown until the server answers, marked with its own time. */
    kept: () => (offered ? {got, ...held} : null),
    restore({got: when, ...was}) { if (held || !Number.isFinite(when)) return; held = was; got = when; offered = true; restored = true; },
    /** Ask at the next look, however long it was told to wait: the person may have just pressed Allow on the computer. */
    retry() { again = -Infinity; refusals = 0; },
    lists: () => (offered && (moved || restored || held.made || Object.keys(LISTS).some(name => held[name].length)) ? {version: 1, got: new Date(got).toISOString(), ...held} : null),
    /** The connection ended or another began: nothing read for the old one stays, also not one still on its way. */
    clear() { age++; forget(); moved = undefined; again = -Infinity; refusals = 0; },
  };
}
