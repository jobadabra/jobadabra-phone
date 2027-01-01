// What the three screens show, worked out from the lists they are given. Pure.

/** Newest and strongest first: the day a job was found counts in the order the list has; dismissed ones are gone; `only` keeps the saved ones. */
export const shown = (jobs, {saved, dismissed, only}) => jobs.filter(job => !dismissed.includes(job.id) && (!only || saved.includes(job.id)));
/** The strong matches Focus names: the first three that are neither saved nor dismissed. The desktop calls 70 and more a strong fit. */
export const strong = (jobs, {saved, dismissed}) => jobs.filter(job => job.fit >= 70 && !dismissed.includes(job.id) && !saved.includes(job.id)).slice(0, 3);
export const countOf = groups => groups.reduce((sum, group) => sum + group.rows.length, 0);
export const toggled = (list, id) => (list.includes(id) ? list.filter(each => each !== id) : [...list, id]);

const HUES = [14, 200, 262, 152, 330, 38, 180, 4, 222, 96];
/** A company's two letters and its colour, the same as on the desktop (desktop/renderer/jobs-view.js). */
export function logoOf(name) {
  const words = name.split(/\s+/);
  let hash = 0;
  for (const letter of name) hash = (hash * 31 + letter.codePointAt(0)) >>> 0;
  return {text: (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase(), hue: HUES[hash % HUES.length]};
}

// Capitals and accents are the same letter to somebody typing on a phone: 'zurich' finds Zürich.
const LETTERS = {ß: 'ss', ø: 'o', ł: 'l', æ: 'ae', œ: 'oe'};   // these do not split into a letter and an accent
const plain = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[ßøłæœ]/g, letter => LETTERS[letter]);
/** The jobs that hold every typed word in their title, company or place; all of them while nothing is typed. */
export function found(jobs, query) {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return words.length ? jobs.filter(job => { const all = plain([job.title, job.company, job.place].filter(Boolean).join(' ')); return words.every(word => all.includes(word)); }) : jobs;
}

const SEEN_MOST = 500;
/**
 * Which jobs this phone has not shown before. `was`: {seen: marks, met: the sources looked at so far}; `sources`: {name: the marks of its jobs, or null while it has not answered}.
 * A source's first look marks nothing new. -> {unseen, seen (the ones there now first), met}.
 */
export function noted({seen = [], met = []}, sources) {
  const was = new Set(seen), there = Object.entries(sources).filter(([, marks]) => marks), now = new Set(there.flatMap(([, marks]) => marks));
  return {unseen: there.filter(([name]) => met.includes(name)).flatMap(([, marks]) => marks.filter(mark => !was.has(mark))),
    seen: [...now, ...seen.filter(mark => !now.has(mark))].slice(0, SEEN_MOST), met: [...new Set([...met, ...there.map(([name]) => name)])]};
}
