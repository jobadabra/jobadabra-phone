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
