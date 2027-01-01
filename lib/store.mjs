// Focus, Jobs and Applying from our server's store of the person's account (jobadabra-web docs/superpowers/specs/2026-12-30-server-store-design.md, "The phone's read path"): read only, so they stay current with the computer off.
// The server builds Jobs and Applying itself; Focus is what the computer last pushed, and `made` is when it did.
// Invariants: held in memory only, never written to the phone (after a start the computer's locked copy shows until this answers). The one thing written is a mark that a job was shown (lib/connection.mjs). Where our site does not offer it, nothing here shows;
//   "no consent" and "not allowed" drop what was read; only the caller ends a connection, and only on our site's own "disconnected"; nothing here is logged.
const LISTS = {focus: 20, jobs: 100, applying: 100};   // the locked copy's limits (jobadabra desktop/lib/phone-lists.js)
const OFF_MS = 10 * 60_000, LATER_MS = 60_000;
// Not given to this phone (yet): the person may be about to press Allow on the computer, so it asks again soon, then ever more rarely. Our site answers "not asked yet" and "Not now" alike, so it must settle.
const SOON_MS = [15_000, 30_000, 60_000, 120_000, 300_000];

const word = value => (typeof value === 'string' ? value : '');
const words = value => (Array.isArray(value) ? value.filter(one => typeof one === 'string') : []);
const fitOf = value => (Number.isFinite(value) ? value : null);
const text = (item, names) => Object.fromEntries(names.map(name => [name, word(item[name])]));
const SHAPES = {
  focus: item => word(item.title) && text(item, ['kind', 'title', 'company', 'line', 'due', 'tone', 'button', 'link', 'job']),
  jobs: item => word(item.role) && {...text(item, ['role', 'company', 'place', 'mode', 'reason', 'found', 'posted', 'link', 'about']), fit: fitOf(item.fit), fits: words(item.fits), check: words(item.check), saved: item.saved === true},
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
  let held = null, rev = '', got = 0, offered = false, again = -Infinity, looking = false, age = 0, refusals = 0;
  const forget = () => { held = null; rev = ''; offered = false; };
  const wait = ms => { again = clock() + ms; };
  /** Not offered any more -> was something on the screen? */
  const hide = () => { const had = offered; offered = false; wait(OFF_MS); return had ? 'changed' : undefined; };

  async function see(token) {
    if (looking || clock() < again) return undefined;
    looking = true;
    const mine = age;
    try {
      const reply = await call('GET', rev ? `store?after=${encodeURIComponent(rev)}` : 'store', {token});
      if (mine !== age || reply.status === 0) return undefined;   // the connection ended, or no network: the next look asks again
      if (reply.status === 410 && reply.error === 'disconnected') return 'disconnected';
      if (reply.status === 403) { const said = hide(); forget(); wait(SOON_MS[refusals++] ?? OFF_MS); return said; }
      if (reply.status === 429 || reply.status >= 500) return wait(LATER_MS);   // our server's trouble, not "no": what is shown stays
      if (reply.status !== 200 || !isAnswer(reply) || (!reply.full && !held)) return hide();   // switched off, or an answer this app does not know: kept, not shown
      const changed = !offered || reply.full;
      if (reply.full) held = {made: word(reply.made), ...Object.fromEntries(Object.keys(LISTS).map(name => [name, listOf(reply.items, name)]))};
      rev = reply.rev; got = clock(); offered = true; refusals = 0;
      return changed ? 'changed' : undefined;
    } finally { looking = false; }
  }

  return {
    see,
    /** Ask at the next look, however long it was told to wait: the person may have just pressed Allow on the computer. */
    retry() { again = -Infinity; refusals = 0; },
    lists: () => (offered && (held.made || Object.keys(LISTS).some(name => held[name].length)) ? {version: 1, got: new Date(got).toISOString(), ...held} : null),
    /** The connection ended or another began: nothing read for the old one stays, also not one still on its way. */
    clear() { age++; forget(); again = -Infinity; refusals = 0; },
  };
}
