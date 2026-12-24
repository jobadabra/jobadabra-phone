// Keeps this phone's mobile data connected to the one form it opened, for as long as the form is on the screen, and connects again after a drop.
// Invariant: once stopped it opens nothing more, and a replaced connection can never speak for the new one.
import {phoneEnd} from './phone-end.mjs';

const BEAT_MS = 15_000, WAITS = [500, 1000, 2000, 4000, 8000], FIRST_MS = 12_000, ASK_AFTER = 2;
export const LIMIT = 200e6;   // bytes for one opening of the form, over all its connections

/**
 * onChange({state: 'connecting' | 'on' | 'lost' | 'limit' | 'ended', bytes}). -> {ready: Promise<boolean>, wake(), stop()}; `ready` is false when the first connection did not come.
 * hasEnded() -> true once the form is no longer open: asked when connecting again keeps failing, so the phone does not knock for ever on a form that was sent or closed.
 */
export function startRelay({connect, openSocket, onChange, hasEnded = async () => false, limitBytes = LIMIT, wait = setTimeout, stopWait = clearTimeout}) {
  let socket = null, phone = null, beat = null, retry = null, tries = 0, stopped = false, carried = 0, now = 0, state = 'connecting', settle;
  const ready = new Promise(resolve => { settle = resolve; }), first = wait(() => settle(false), FIRST_MS);
  const tell = next => { state = next === 'on' && carried + now >= limitBytes ? 'limit' : next; if (!stopped) onChange({state, bytes: carried + now}); };
  const drop = () => { clearInterval(beat); phone?.closeAll(); carried += now; now = 0; phone = null; socket = null; };

  function open() {
    stopWait(retry); retry = null;
    if (stopped || socket) return;
    const mine = socket = connect();
    mine.binaryType = 'arraybuffer';
    mine.onopen = () => {
      if (mine !== socket) return;
      tries = 0;
      phone = phoneEnd({openSocket, limitBytes: limitBytes - carried, send: bytes => { if (mine.readyState === 1) mine.send(bytes); }, onChange: stats => { if (mine === socket) { now = stats.bytes; tell(state); } }});
      beat = setInterval(() => { if (mine.readyState === 1) mine.send('ping'); }, BEAT_MS);
      stopWait(first); settle(true); tell('on');
    };
    mine.onmessage = ({data}) => { if (mine === socket && typeof data !== 'string') phone?.receive(data); };
    mine.onerror = () => {};   // a close always follows
    mine.onclose = () => {
      if (mine !== socket) return;
      drop();
      if (stopped) return;
      tell(state === 'connecting' ? 'connecting' : 'lost');
      retry = wait(open, WAITS[Math.min(tries++, WAITS.length - 1)]);
      if (tries > ASK_AFTER && state === 'lost') hasEnded().then(ended => { if (ended && !stopped && !phone) { tell('ended'); stop(); } }, () => {});
    };
  }
  function stop() { stopped = true; stopWait(retry); stopWait(first); settle(false); const was = socket; drop(); was?.close(); }
  open();
  return {
    ready,
    wake() { if (!socket) open(); },   // back on the screen: iOS closed the connection while the app was away
    stop,
  };
}
