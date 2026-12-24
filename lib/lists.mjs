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
