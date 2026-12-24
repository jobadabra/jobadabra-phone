// Which of the two is in front: the form (FormFlow.js) or the three screens (screens/Home.js). The form stays mounted behind the screens, so a link is always heard.
const OPENS = new Set(['ready', 'form', 'no-data', 'no-relay', 'ended']);

/** Pure: is the form in front, once it shows `screen`? It comes forward by itself for a link or a kept form, and goes back when it is closed; a start that finds nothing never covers the screens. */
export const formInFront = (front, screen) => (OPENS.has(screen) ? true : screen === 'home' ? false : front);

/** Pure: may the person go back to the three screens from this one? Not from the form itself (its Close ends the connection first) and not while something is under way. */
export const canLeave = screen => screen !== 'form' && screen !== 'wait';

/** Pure: what follows our site's answer about the form kept for this phone. Behind the screens a kept form only waits: opening it starts lending the phone's mobile data, and that never happens unseen. */
export function afterAsking({status, form}, behind) {
  if (status === 200 && form?.held) return behind ? 'waits' : 'open';
  if (status === 0) return 'offline';
  return status >= 500 ? 'refused' : 'home';
}

/**
 * The app's start: a link it was opened with, else the question whether a form is kept for this phone. Never rejects; the first screen is on the phone already and waits for none of this.
 * first() -> the link or null; take(url) -> was it a form's link?; resume(): asks our site; failed(): the start page.
 */
export async function begin({first, take, resume, failed}) {
  const url = await Promise.resolve().then(first).catch(() => null);   // no link to be had is no link
  try { if (!take(url)) await resume(); } catch { failed(); }
}

const PAUSES = [5000, 15_000, 30_000, 60_000];   // the last one stays: a phone with a bad network goes on asking once a minute while the app is open
/**
 * Asks our site behind the start page, again and again until it answers, and says what follows: 'open' (the very first answer came: a kept form opens), 'waits' (a later one: the page only offers it, the screen never jumps away) or 'home'.
 * Null once `old()`: a link or a press took over. Why (24 Dec 2026): the owner's iPhone got its answers after 16 s, or not at all.
 */
export async function askBehind({ask, old, covered, wait = ms => new Promise(done => { setTimeout(done, ms); }), log = () => {}}) {
  for (let tries = 0; ; tries++) {
    const reply = await ask();
    if (old()) return null;
    log(`answer ${reply.status || 'none'}`);
    const next = afterAsking(reply, covered() || tries > 0);
    if (next !== 'offline' && next !== 'refused') return next;
    await wait(PAUSES[Math.min(tries, PAUSES.length - 1)]);
    if (old()) return null;
  }
}
