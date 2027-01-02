// Focus as the computer's own has it: Your move, Waiting on them and Suggestions, from the locked copy's `board`. Pure.
// Invariants: words are the computer's; only a button that does something here is drawn; anything unreadable is left out, and without a board Focus draws as before.
const LIMITS = {yourMove: 20, waiting: 20, suggestions: 30};
export const FIRST = 3;   // suggestions shown before "Show all"
// The Mac's icon for each kind of suggestion (jobadabra desktop/renderer/suggestions.js LOOK); a conversation that waits on them is a speech bubble there.
const LOOK = {insight: 'bulb', funnel: 'chart', rejection: 'alert', week: 'chart', analyze: 'chart', tune: 'sliders', places: 'pin', ideas: 'briefcase', coverage: 'search', filters: 'sliders',
  visits: 'external', pay: 'coins', details: 'user', letter: 'file', skills: 'file', learned: 'bulb', notify: 'bell', gmail: 'mail'};
/** The icons an item may name itself, as the computer calls them. */
const NAMED = new Set([...Object.values(LOOK), 'chat', 'mic', 'clock', 'target', 'send', 'mail', 'bang-circle', 'check-circle', 'globe', 'paperclip', 'key', 'phone', 'pulse', 'bell']);
const iconOf = (item, list, icons) => (NAMED.has(item.icon) ? item.icon : list === 'waiting' ? 'chat' : LOOK[item.kind] || icons[item.kind] || (list === 'suggestions' ? 'bulb' : 'pulse'));
const TONES = ['good', 'info', 'warn', 'bad'];
const word = value => (typeof value === 'string' ? value : '');
const list = value => (Array.isArray(value) ? value.filter(Boolean) : []);
const web = link => (/^https:\/\//.test(word(link)) ? link : '');

/** Which Focus step a board item is: one application's one kind. */
export const rowKey = item => `${item.app} ${item.kind}`;
// What such a step can be pressed for on this phone (screens/RowPresses.js); the server's board names none of it for a moved account.
const own = row => (row ? Object.fromEntries(['done', 'ways', 'acts', 'posting', 'mail'].filter(name => row[name]).map(name => [name, row[name]])) : {});
/** Is there anything to draw? */
export const holds = board => !!board && Object.keys(LIMITS).some(name => board[name].items.length);

// Why (2 Jan 2027): two bold buttons wrapped onto two lines and neither looked the main one.
function tucked(item) {
  const job = item.buttons.find(button => button.does === 'job');
  if (!job || !item.buttons.some(button => button.does === 'link')) return item;
  return {...item, posting: item.posting || job.link, buttons: item.buttons.filter(button => button.does !== 'job')};
}

/** One item's buttons that work here, and whether another one works only on the computer. A Done goes only where the item names its application. */
function buttonsOf(item, doneOn) {
  const buttons = [];
  let onMac = false, macWord = '';
  for (const one of list(item.buttons)) {
    const text = word(one.text);
    if (one.does === 'link' && web(one.link) && text) buttons.push({does: 'link', text, link: web(one.link)});
    else if (one.does === 'job' && web(one.job) && text) buttons.push({does: 'job', text, link: web(one.job)});
    else if (one.does === 'done' && text && item.app && doneOn[item.kind]) buttons.push({does: 'done', text, what: doneOn[item.kind]});
    else if (one.does === 'mac' || one.does === 'done') { onMac = true; macWord ||= one.does === 'mac' ? text : ''; }
  }
  return {buttons, onMac, ...(macWord && {macWord})};
}

// Today's progress and the funnel line, only when every count is there.
const numbers = (held, names, as) => (names.every(name => Number.isInteger(held?.[name])) ? {[as]: Object.fromEntries(names.map(name => [name, held[name]]))} : {});

/** -> {yourMove, waiting, suggestions: {total, items}, today?, funnel?} or null. `icons`, `doneOn`: by kind. `gone`: the applications this phone pressed Done on; `cancelled`: those whose interview it dismissed, which takes only the item that prepares for it. */
export function boardOf(board, {icons = {}, doneOn = {}, gone = new Set(), cancelled = new Set(), rows = new Map(), pressed = new Set(), tuck = false} = {}) {
  if (!board || typeof board !== 'object') return null;
  const lists = Object.fromEntries(Object.entries(LIMITS).map(([name, most]) => {
    const all = list(board[name]?.items).filter(item => word(item.id) && word(item.title));
    const left = all.filter(item => !(item.app && (gone.has(item.app) || pressed.has(rowKey(item)) || (item.kind === 'prepare' && cancelled.has(item.app)))));
    const items = left.slice(0, most).map(item => ({
      ...(item.app && own(rows.get(rowKey(item)))), id: item.id, app: word(item.app), kind: word(item.kind), icon: iconOf(item, name, icons), tone: TONES.includes(item.tone) ? item.tone : 'neutral', title: item.title, pill: word(item.due),
      // `detail`: the Mac's own second line, from our server; a computer's copy has the lines of before.
      lines: word(item.detail) ? [word(item.detail)] : [item.title.includes(word(item.company)) ? '' : word(item.company), ...list(item.lines).map(word).slice(0, 2)].filter(Boolean), ...buttonsOf(item, doneOn)})).map(item => (tuck ? tucked(item) : item));
    const total = Number.isInteger(board[name]?.total) ? board[name].total : all.length;
    return [name, {items, total: Math.max(items.length, total - (all.length - left.length))}];
  }));
  return {...lists, ...numbers(board.today, ['applied', 'target'], 'today'), ...numbers(board.funnel, ['applied', 'replies'], 'funnel')};
}
