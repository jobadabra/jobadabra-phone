// What the start screen says about the app itself: which version runs, and that a build of 7 days ends soon. Pure.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], WARN_MS = 2 * 86400_000;
const day = date => `${date.getDate()} ${MONTHS[date.getMonth()]}`, clock = date => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

/** `update`: expo-updates' {updateId, createdAt, isEmbeddedLaunch}. The id's first letters tell two updates of one day apart. */
export function versionLine(version, update = {}) {
  const from = update.createdAt instanceof Date && !update.isEmbeddedLaunch && update.updateId ? ` · update of ${day(update.createdAt)}, ${clock(update.createdAt)} (${update.updateId.slice(0, 4)})` : '';
  return `Version ${version}${from}`;
}
/** From two days before the build ends: the line that says so. '' before that, and for a build with no end. */
export function endLine(until, now = Date.now()) {
  if (!Number.isFinite(until) || until - now > WARN_MS) return '';
  const end = new Date(until);
  return `This app stops opening on ${day(end)} at ${clock(end)}. Install it again from your computer, with the cable.`;
}
