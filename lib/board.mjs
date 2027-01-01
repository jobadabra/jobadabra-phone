// Focus as the computer's own has it: Your move, Waiting on them and Suggestions, from the locked copy's `board`. Pure.
// Invariants: words are the computer's; only a button that does something here is drawn; anything unreadable is left out, and without a board Focus draws as before.
const LIMITS = {yourMove: 20, waiting: 20, suggestions: 30};
export const FIRST = 3;   // suggestions shown before "Show all"
const TONES = ['good', 'info', 'warn', 'bad'];
const word = value => (typeof value === 'string' ? value : '');
const list = value => (Array.isArray(value) ? value.filter(Boolean) : []);
const web = link => (/^https:\/\//.test(word(link)) ? link : '');

/** One item's buttons that work here, and whether another one works only on the computer. A Done goes only where the item names its application. */
function buttonsOf(item, doneOn) {
  const buttons = [];
  let onMac = false;
  for (const one of list(item.buttons)) {
    const text = word(one.text);
    if (one.does === 'link' && web(one.link) && text) buttons.push({does: 'link', text, link: web(one.link)});
    else if (one.does === 'job' && web(one.job) && text) buttons.push({does: 'job', text, link: web(one.job)});
    else if (one.does === 'done' && text && item.app && doneOn[item.kind]) buttons.push({does: 'done', text, what: doneOn[item.kind]});
    else if (one.does === 'mac' || one.does === 'done') onMac = true;
  }
  return {buttons, onMac};
}

/** -> {yourMove, waiting, suggestions: {total, items}} or null. `icons`, `doneOn`: by kind. `gone`: the applications this phone pressed Done on. */
export function boardOf(board, {icons = {}, doneOn = {}, gone = new Set()} = {}) {
  if (!board || typeof board !== 'object') return null;
  return Object.fromEntries(Object.entries(LIMITS).map(([name, most]) => {
    const all = list(board[name]?.items).filter(item => word(item.id) && word(item.title));
    const left = all.filter(item => !(item.app && gone.has(item.app)));
    const items = left.slice(0, most).map(item => ({
      id: item.id, app: word(item.app), icon: icons[item.kind] || 'pulse', tone: TONES.includes(item.tone) ? item.tone : 'neutral', title: item.title, pill: word(item.due),
      lines: [item.title.includes(word(item.company)) ? '' : word(item.company), ...list(item.lines).map(word).slice(0, 2)].filter(Boolean), ...buttonsOf(item, doneOn)}));
    const total = Number.isInteger(board[name]?.total) ? board[name].total : all.length;
    return [name, {items, total: Math.max(items.length, total - (all.length - left.length))}];
  }));
}
