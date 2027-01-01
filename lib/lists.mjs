// What the three screens show, worked out from the lists they are given. Pure.

/** Newest and strongest first: the day a job was found counts in the order the list has; dismissed ones are gone. `only`: the saved ones, else the ones not decided on yet (the computer's New matches). */
export const shown = (jobs, {saved, dismissed, only}) => jobs.filter(job => !dismissed.includes(job.id) && saved.includes(job.id) === !!only);
/** The strong matches Focus names: the first three that are neither saved nor dismissed. The desktop calls 70 and more a strong fit. */
export const strong = (jobs, {saved, dismissed}) => jobs.filter(job => job.fit >= 70 && !dismissed.includes(job.id) && !saved.includes(job.id)).slice(0, 3);
const FEW = 3;   // of each on Focus; the whole list is on Applying
/**
 * The applications Focus names: those that need the person, and the filled ones, each the first few with the whole count. One that Up next already has (same title and company:
 * a reply or an interview, so it was sent) is left to Up next. `taken`: the jobs of all of them, so none is offered again as a strong match.
 */
export function focusOf(steps, next) {
  const has = row => !!row.title && next.some(step => step.role === row.title && step.company === row.company);
  const section = groups => {
    let left = FEW;
    const mine = groups.map(group => { const rows = group.rows.filter(row => !has(row)), shown = rows.slice(0, left); left -= shown.length; return {...group, rows: shown, total: rows.length}; });
    return {groups: mine.filter(group => group.rows.length), total: mine.reduce((sum, group) => sum + group.total, 0)};
  };
  return {needs: section(steps.needs), ready: section(steps.ready), taken: new Set([...steps.needs, ...steps.ready].flatMap(group => group.rows.map(row => row.job).filter(Boolean)))};
}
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

// Why (owner, 1 January 2027, a picture of a card): "Remote (Austria, Croatia, ... Switzerland)" took five lines. A job's places come as one string; a comma parts two places and also a city from its country,
// so the countries are listed here: a country (or a two or three letter code) closes the city before it, and a string of countries alone is that many places.
const COUNTRIES = new Set(('afghanistan,albania,algeria,andorra,angola,argentina,armenia,australia,austria,azerbaijan,bahrain,bangladesh,belarus,belgium,belize,benin,bolivia,bosnia and herzegovina,botswana,brazil,bulgaria,cambodia,cameroon,canada,chile,china,colombia,costa rica,croatia,cuba,cyprus,czechia,czech republic,denmark,dominican republic,ecuador,egypt,el salvador,estonia,ethiopia,finland,france,georgia,germany,ghana,greece,guatemala,honduras,hong kong,hungary,iceland,india,indonesia,iran,iraq,ireland,israel,italy,jamaica,japan,jordan,kazakhstan,kenya,kosovo,kuwait,kyrgyzstan,latvia,lebanon,liechtenstein,lithuania,luxembourg,madagascar,malaysia,malta,mauritius,mexico,moldova,monaco,mongolia,montenegro,morocco,mozambique,namibia,nepal,netherlands,new zealand,nicaragua,nigeria,north macedonia,norway,oman,pakistan,panama,paraguay,peru,philippines,poland,portugal,puerto rico,qatar,romania,russia,rwanda,san marino,saudi arabia,senegal,serbia,singapore,slovakia,slovenia,south africa,south korea,spain,sri lanka,sweden,switzerland,taiwan,tanzania,thailand,tunisia,turkey,türkiye,uganda,ukraine,united arab emirates,united kingdom,united states,uruguay,uzbekistan,venezuela,vietnam,zambia,zimbabwe,'
  + 'europe,european union,emea,apac,latam,north america,south america,asia,africa,oceania,middle east,americas,worldwide,anywhere').split(','));
const LONG = 24;   // a single place longer than this is said by its first part
const closes = part => /^[A-Z]{2,3}$/.test(part) || COUNTRIES.has(part.toLowerCase());
function placesIn(text) {
  const parts = text.split(',').map(one => one.trim()).filter(Boolean);
  if (parts.every(part => COUNTRIES.has(part.toLowerCase()))) return parts;
  const places = [];
  let city = [];
  for (const part of parts) {
    if (closes(part)) { places.push([...city, part].join(', ')); city = []; } else city.push(part);
  }
  return [...places, ...(city.length >= 3 ? city : city.length ? [city.join(', ')] : [])];   // three or more with no country are a list of cities
}
/** A place as a row says it, always short: 'Remote · Austria +15', 'London +2', 'Basel, Switzerland'. The whole of it is on the opened job. */
export function placeLine(place) {
  const groups = String(place || '').split(';').map(one => one.trim()).filter(Boolean);
  const inside = group => /^remote\b\s*(?:\((.*)\))?$/i.exec(group), remote = groups.length > 0 && groups.every(inside);   // "remote there; or on site here" is not remote
  // Where every place is remote, a bare "Remote" names none; beside an on-site one it stays a place of its own.
  const all = groups.flatMap(group => (remote ? placesIn(inside(group)[1] || '') : placesIn(inside(group)?.[1] ?? group)));
  if (!all.length) return remote ? 'Remote' : String(place || '').trim();
  const first = all.length > 1 || all[0].length > LONG ? all[0].split(',')[0].trim() : all[0];
  return `${remote ? 'Remote · ' : ''}${first}${all.length > 1 ? ` +${all.length - 1}` : ''}`;
}
/** Does the short place already say the work mode? "Remote Valley" does not. */
export const modeSaid = (short, mode) => [mode, `${mode} · `].some((start, n) => (n ? short.toLowerCase().startsWith(start.toLowerCase()) : short.toLowerCase() === start.toLowerCase()));
