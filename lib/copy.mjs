// The computer's lists as the three screens draw them, and the presses that wait for the computer. Pure. The computer's side: jobadabra desktop/lib/phone-lists.js (the fields) and desktop/lib/phone-presses.js.
// Invariants: nothing here is invented: a field that is empty is not drawn; a button opens a web page only; a press changes what is SHOWN at once, and the computer's next copy decides.
import {placeLine} from './lists.mjs';
import {boardOf, rowKey} from './board.mjs';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], DAY = 86400_000;
// ENDS: the presses that take a row away and can still be undone. FOCUS: every press that is only ever about a Focus row, by its application's id (a row's Dismiss is a `dismiss` with `row: true`).
export const DONE = ['replied', 'followed_up'], ENDS = ['interview_cancelled', 'withdraw', 'details_skipped', 'feedback_skip', 'not_now', 'not_true'], FOCUS = [...DONE, ...ENDS, 'interview_held', 'feedback_request'];
/** What the Mac lists under Suggestions, not Up next. A kind this app does not know stays under Up next, drawn plainly. */
const SUGGESTIONS = ['happened', 'details', 'feedback', 'feedback_wait'];
// The rows each press answers; withdraw and a row's Dismiss end the application, so every row of it.
const CARD_KINDS = ['insight', 'week', 'rejection', 'analyze', 'tune', 'places', 'ideas', 'coverage', 'filters', 'visits', 'pay'];
const ANSWERS = {replied: ['reply', 'book', 'offer', 'follow_up', 'still'], followed_up: ['follow_up'], interview_cancelled: ['prepare', 'happened'], interview_held: ['happened'], details_skipped: ['details'],
  feedback_skip: ['feedback', 'feedback_wait'], feedback_request: ['feedback'], not_now: CARD_KINDS, not_true: CARD_KINDS};
export const VERSION = 1, PRESSES = ['save', 'unsave', 'dismiss', 'apply', ...FOCUS], MAX_PRESSES = 200;   // the whole list: nothing here sends an application; `apply` asks the computer to fill the form
const KEEP_MS = 14 * DAY;   // our site keeps a press for 14 days, and the computer takes none that is older
export const aboutCopy = (key, n) => `jobadabra copy 1 ${key} ${n}`;
/** Which phone, which press and which key: the same press cannot be handed in again under another name. */
export const aboutPress = (phone, id, key) => `jobadabra press 1 ${phone} ${id} ${key}`;

/** The opened copy -> its lists, or null for one this app does not know how to read. */
export function listsOf(text) {
  try { const all = JSON.parse(text); return all?.version === VERSION && ['focus', 'jobs', 'applying'].every(name => Array.isArray(all[name])) ? all : null; } catch { return null; }
}

const midnight = date => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
const two = n => String(n).padStart(2, '0');
/** '2026-12-24' -> '24 Dec' */
export const dayOf = text => { const found = /^\d{4}-(\d\d)-(\d\d)/.exec(text || ''); return found && MONTHS[found[1] - 1] ? `${Number(found[2])} ${MONTHS[found[1] - 1]}` : ''; };
/** A day of the last week, as Sent says it: Today, Yesterday, Tue; an older one by its date. */
export function recentDay(text, now = Date.now()) {
  const found = /^(\d{4})-(\d\d)-(\d\d)/.exec(text || '');
  if (!found) return '';
  const that = new Date(+found[1], found[2] - 1, +found[3]), ago = Math.round((midnight(new Date(now)) - that.getTime()) / DAY);
  return ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : ago > 1 && ago < 7 ? DAYS[that.getDay()] : dayOf(text);
}
/** How old a moment is, as the lists' line says it: minutes within the hour, then the day and the time. */
export function freshLine(made, now = Date.now()) {
  const at = Date.parse(made), date = new Date(at), clock = `${two(date.getHours())}:${two(date.getMinutes())}`;
  if (!Number.isFinite(at)) return '';
  if (now - at < 2 * 60_000) return 'Updated just now';
  if (now - at < 60 * 60_000) return `Updated ${Math.floor((now - at) / 60_000)} min ago`;
  const ago = Math.round((midnight(new Date(now)) - midnight(date)) / DAY);
  return `Updated ${ago <= 0 ? 'today' : ago === 1 ? 'yesterday' : `${date.getDate()} ${MONTHS[date.getMonth()]}`} ${clock}`;
}

/**
 * The line over all three tabs, from the connection's view: how old the computer's last send is, whichever source is shown. Our server answering is not the lists being new: with the computer off they age.
 * The server may add to them meanwhile (Always on's finds, sends from our server), so this can only say older than they are, never newer. `got` speaks only while the computer has sent nothing to the store.
 */
// With one live database there is no send of the computer's: `asOf` is what is said (nothing online; the last answer's time with no internet).
export const ageLine = ({made, got, stored, asOf}, now = Date.now()) => asOf ?? (freshLine(made, now) || (stored ? freshLine(got, now) : ''));

const SKEW_MS = 5 * 60_000;   // the computer's clock may be a little ahead of the phone's; a time further ahead than this is not believed
/**
 * Which lists to show, of the computer's copy and our server's store (lib/store.mjs) -> {shown, stored}; `shown` is null with neither.
 * Lists are never replaced by older ones (1 January 2027): the store when it is as new as the copy or newer. Else, and where the computer never pushed there (`made` empty), the copy, with what the server knows by itself laid over it: the applications it has as sent.
 * A job of the store with no reason, posting or facts has the copy's (detailed below).
 */
export function pickOf(copy, held, now = Date.now()) {
  if (!copy || !held) return {shown: held || copy, stored: !!held};
  const made = Date.parse(copy.made);
  if (held.made && (!Number.isFinite(made) || made > now + SKEW_MS || made <= Date.parse(held.made))) {
    // The store has no board before an account moves: the copy's is laid over it, unless it is from an earlier send.
    // One from an earlier send stays, with its time; one whose date cannot be believed does not.
    const board = held.board || (Number.isFinite(made) && made <= now + SKEW_MS ? copy.board : undefined);
    const boardMade = !held.board && board && Date.parse(held.made) - made > SAME_PUSH_MS ? copy.made : '';
    return {shown: {...detailed(held, copy), ...(board && {board}), ...(boardMade && {boardMade})}, stored: true};
  }
  const sent = held.applying.filter(row => row.step === 'sent'), ids = new Set(sent.map(row => row.id));
  return {shown: sent.length ? {...copy, applying: [...copy.applying.filter(row => !ids.has(row.id)), ...sent]} : copy, stored: false};
}

// What the posting says. Before an account moves, the computer never sends these to its store, only into the locked copy (a real iPhone, 1 January 2027: opened jobs were empty).
const DETAILS = ['reason', 'fits', 'check', 'about', 'salary', 'contract', 'workload', 'seniority', 'languages', 'technologies', 'does', 'remote', 'visa', 'onCall', 'deadline'];
const blank = value => !value || (Array.isArray(value) && !value.length);
/** The store's jobs, each empty detail filled from the copy's job of the same id. Only details: status and fit are the store's. Worked out for the screen only, never written. */
function detailed(held, copy) {
  const copied = new Map(copy.jobs.map(job => [job.id, job]));
  return {...held, jobs: held.jobs.map(job => {
    const was = copied.get(job.id);
    return was ? {...job, ...Object.fromEntries(DETAILS.filter(name => blank(job[name]) && !blank(was[name])).map(name => [name, was[name]]))} : job;
  })};
}

const SAME_PUSH_MS = 30 * 60_000;   // the computer sends its copy and its store lists together
const web = link => (/^https:\/\//.test(link || '') ? link : '');
const KIND_ICON = {reply: 'chat', still: 'chat', feedback: 'chat', feedback_wait: 'chat', feedback_review: 'chat', which_job: 'chat', prepare: 'mic', review: 'mic', happened: 'mic', book: 'clock', offer: 'target', follow_up: 'send', nudge: 'send', details: 'bang-circle', apply: 'briefcase'};
const TONES = ['good', 'info', 'warn', 'bad'];
// The Mac's Done, on the steps it has it on: what the press says happened. Only a step that names its application (`app`, the live database) can take it.
const DONE_ON = {reply: 'replied', book: 'replied', offer: 'replied', follow_up: 'followed_up', still: 'replied'};
// Rows only the board carries (our server's, for a moved account): they take their way out from the board itself.
const BOARD_ONLY = ['still', 'nudge', 'waiting', 'their_turn', ...CARD_KINDS];
const CARDS = CARD_KINDS;   // advice: answered as on the Mac, "Not now" or "Not true"
const takes = (press, step) => step?.app === press.job && (press.what === 'withdraw' || (press.what === 'dismiss' && !!press.row) || !!ANSWERS[press.what]?.includes(step.kind));
/** The row's ⋯ entries, in the Mac's words; `ask`: asked first. Dismiss or Withdraw goes by whether the person applied, so a row that does not say (a server from before it did) has neither. */
function waysOf(step) {
  const {kind, applied} = step, known = typeof applied === 'boolean';
  if (CARDS.includes(kind)) return [{press: 'not_now', label: 'Not now'}, {press: 'not_true', label: 'Not true'}];
  if (kind === 'prepare') return [{press: 'interview_cancelled', label: 'Dismiss interview', ask: `Dismiss the interview with ${step.company || 'this company'}?\n\nIt leaves Up next and the calendar and is logged as cancelled. The job itself stays as it is.`}];
  if (kind === 'feedback' || kind === 'feedback_wait') return [{press: 'feedback_skip', label: 'Dismiss'}];
  if (kind === 'offer') return known ? [{press: 'withdraw', label: 'Dismiss'}] : [];
  if (kind === 'still') return [{press: 'withdraw', label: 'Dismiss'}];   // as on the Mac, applied or not
  if (!['reply', 'book', 'follow_up', 'details', 'happened', 'nudge', 'waiting', 'their_turn'].includes(kind) || !known) return [];
  return [applied ? {press: 'withdraw', label: 'I’m out: withdraw'} : {press: 'dismiss', label: 'Dismiss'}];
}
// The row's own buttons beside Done, as the Mac has them. `does`: what the screen asks before the press.
const ACTS = {happened: [{text: 'Yes, it happened', does: 'held', press: 'interview_held'}, {text: 'No', does: 'notheld', press: 'interview_cancelled'}], details: [{text: 'Skip', does: 'press', press: 'details_skipped'}],
  feedback: [{text: 'Ask for feedback', does: 'feedback', press: 'feedback_request'}]};
const OURS = [...new Set([...Object.keys(DONE_ON), 'prepare', ...SUGGESTIONS, ...BOARD_ONLY])];
function menuOf(step, job) {
  if (!step.app || !OURS.includes(step.kind)) return {};
  const ways = waysOf(step), acts = ACTS[step.kind] || [], posting = job && !/jobadabra|mail\.google/.test(job) ? job : '';
  return ways.length || acts.length || posting ? {app: step.app, ways, ...(acts.length ? {acts} : {}), ...(posting ? {posting} : {})} : {};
}

/** One Focus step. Its button is the step's own link, else the job's posting; with neither it has none. A suggestion's posting is in its ⋯, and a feedback row's mail opens from its Ask for feedback, as on the Mac. */
function nextOf(step, n) {
  const own = web(step.link), job = web(step.job), menu = menuOf(step, job), plain = !!menu.app && SUGGESTIONS.includes(step.kind), asks = plain && step.kind.startsWith('feedback'), link = asks ? '' : own;
  return {id: `${n} ${step.kind} ${step.title}`, kind: step.kind, icon: KIND_ICON[step.kind] || 'pulse', tone: TONES.includes(step.tone) ? step.tone : 'neutral', title: step.title, role: step.line, company: step.company,
    lines: [step.title.includes(step.company) ? '' : step.company, step.line].filter(Boolean), pill: step.due, button: link ? step.button || 'Open' : job && !plain ? 'Open job' : '', does: link || (plain ? '' : job),
    ...(asks && own ? {mail: own} : {}), ...(step.app && (step.kind === 'details' || step.kind === 'feedback_wait') ? {onMac: true} : {}),
    ...(step.app && DONE_ON[step.kind] ? {app: step.app, done: DONE_ON[step.kind]} : {}), ...menu};
}
// What the posting says, one line each; an empty one is not drawn. A computer from before it sends them gives none.
const FACTS = [['salary', 'Salary'], ['contract', 'Contract'], ['workload', 'Workload'], ['seniority', 'Seniority'], ['languages', 'Languages'], ['technologies', 'Technologies'], ['remote', 'Remote scope'], ['visa', 'Visa'], ['onCall', 'On call'], ['deadline', 'Deadline']];
const factsOf = job => ({facts: FACTS.map(([name, label]) => [label, name === 'deadline' ? dayOf(job[name]) : job[name]]).filter(([, value]) => typeof value === 'string' && value), does: Array.isArray(job.does) ? job.does.filter(one => typeof one === 'string') : []});
const jobOf = job => ({id: job.id, fit: job.fit, title: job.role, company: job.company, place: job.place, mode: job.mode, why: job.reason, posted: dayOf(job.posted), fits: job.fits || [], check: job.check || [], about: job.about, link: web(job.link), ...factsOf(job)});
/** An application's own page, which none of the lists need hold (lib/store.mjs job). */
export const pageOf = job => ({...jobOf(job), stage: job.stage, state: stateOf(job.stage)});
// `state`: 'applied', 'underway' (being filled, needs the person, closed: no Apply), or none for a job not applied to.
const NOT_APPLIED = ['', 'Saved', 'Kit ready', 'Recruiter lead'], NO_APPLY = ['Applying', 'Dismissed', 'Closed'];
const stateOf = stage => (NOT_APPLIED.includes(stage) ? '' : NO_APPLY.includes(stage) ? 'underway' : 'applied');

const HERE = 'Finish this on your computer';
export const WAITING = 'Waiting for your computer';
export const NOT_SENT = 'Not sent yet. Keep Jobadabra open.';   // until our site has the press
const GROUPS = [['one', rows => (rows.length === 1 ? '1 job needs just one step from you' : `${rows.length} jobs need just one step from you`), false], ['answer', () => 'Answer questions', true], ['restart', () => 'Check or restart', true], ['start', () => 'Not started yet', true], ['reopening', () => 'Opening again', true]];
// The copy names no job for an application. It is the one job with its title and company, or the one of several that also has its place. With none, or more than one,
// the row's own page is shown: another posting and its link would be worse than a short page.
function sameJob(jobs, row) {
  if (!row.role || !row.company) return undefined;
  const named = jobs.filter(job => job.role === row.role && job.company === row.company), near = named.length > 1 ? named.filter(job => job.place === row.place) : named;
  return near.length === 1 ? near[0].id : undefined;
}
// Why (the same screenshot): a bare "Answer" under "Finish this on your computer" looked like a button. The group's title says it; a line that says more than one word stays.
const bare = row => row.section === 'answer' && !/\s/.test(String(row.mark).trim());
// Why (a real iPhone, 1 January 2027): an opened "Needs you" job said nothing about what waits. The question itself is never in the copy, so the page says the row's own words or its group's.
const noteOf = row => (!bare(row) && row.mark) || GROUPS.find(([id]) => id === row.section && id !== 'one')?.[1]([row]) || 'Check or restart';
function rowOf(row, now, jobs) {
  const meta = row.step === 'sent' ? recentDay(row.sent, now) : [placeLine(row.place), row.fit == null ? '' : `${row.fit} match`].filter(Boolean).join(' · ');
  const mark = row.step === 'needs' && row.mark && !bare(row) ? [row.section === 'answer' ? 'chat' : 'bang-circle', row.mark, 'warn'] : row.step === 'filling' ? ['pulse', row.mark || 'Filling the form', 'info'] : null;
  return {id: row.id, title: row.role, company: row.company, place: row.place, fit: row.fit, job: sameJob(jobs, row), state: row.step === 'sent' ? 'applied' : 'underway', lines: [[row.company, meta].filter(Boolean).join(' · '), ...(['needs', 'ready'].includes(row.step) ? [HERE] : [])], ...(mark ? {mark} : {}), ...(row.step === 'needs' ? {note: [noteOf(row), HERE]} : {})};
}
const waitingRow = (job, unsent) => ({id: `waiting ${job.id}`, title: job.role, company: job.company, place: job.place, fit: job.fit, job: job.id, lines: [[job.company, placeLine(job.place)].filter(Boolean).join(' · ')], waiting: true, mark: ['clock', unsent ? NOT_SENT : WAITING, 'info']});
function stepsOf(rows, now, jobs) {
  const at = step => rows.filter(row => row.step === step), one = step => (at(step).length ? [{rows: at(step).map(row => rowOf(row, now, jobs))}] : []);
  const needs = at('needs'), known = GROUPS.map(([id]) => id);
  const groups = GROUPS.map(([id, title, count]) => ({id, title, count, rows: needs.filter(row => (known.includes(row.section) ? row.section : 'restart') === id)})).filter(group => group.rows.length);
  return {filling: one('filling'), needs: groups.map(({title, count, rows: mine}) => ({title: title(mine), count, rows: mine.map(row => rowOf(row, now, jobs))})), ready: one('ready'), sent: one('sent')};
}

const clockOf = at => { const date = new Date(at); return `${two(date.getHours())}:${two(date.getMinutes())}`; };
const LIVE_MS = 3 * 60_000;
const isFresh = (live, now) => now - live.got < LIVE_MS;   // both by this phone's clock
/** '2027-01-04T10:00:00' -> 'Mon 4 Jan, 10:00', the clock time as the e-mail wrote it. */
function whenOf(text) {
  const found = /^(\d{4})-(\d\d)-(\d\d)T(\d\d:\d\d)/.exec(text || '');
  return found ? `${DAYS[new Date(+found[1], found[2] - 1, +found[3]).getDay()]} ${dayOf(text)}, ${found[4]}` : '';
}
const rows = list => Array.isArray(list) && list.every(one => one && typeof one === 'object');
/** Is this the whole answer of our site about what Always on found, fit to be drawn? */
export const isLive = reply => reply.on === true && rows(reply.jobs) && (reply.mail === null || rows(reply.mail));
/** The found jobs the computer's copy does not hold, by their link. */
export function notHeld(jobs, lists) {
  const held = new Set(lists.jobs.map(job => job.link));
  return jobs.filter(job => !job.link || !held.has(job.link));
}
/**
 * What Always on found (our site's answer, lib/connection.mjs) as the screens draw it -> {pill, fresh, jobs, mail}, or null when there is nothing new. `fresh`: the pill may say "Live".
 * A job whose link the computer's copy holds is the computer's to show. A live job has no Save or Dismiss: the computer does not know it yet.
 */
export function liveOf(live, lists, now = Date.now()) {
  if (!live) return null;
  // Best first, and none under the person's own digest minimum (the computer's; 50 from one that does not say). One not scored yet stays.
  const atLeast = Number.isFinite(lists.atLeast) ? lists.atLeast : 50;
  const jobs = notHeld(live.jobs, lists).filter(job => job.fit == null || job.fit >= atLeast).sort((a, b) => (b.fit ?? -1) - (a.fit ?? -1)).map(job => ({id: `live ${job.id}`, fit: job.fit, title: job.title, company: job.company, place: job.place, mode: job.mode, link: web(job.link)}));
  const mail = (live.mail || []).map(one => ({id: `live ${one.id}`, title: one.kind, who: [one.company, one.role].filter(Boolean).join(' · '), line: [one.line, whenOf(one.interview)].filter(Boolean).join(' · '), tone: one.kind === 'Rejected' ? undefined : 'bad'}));
  if (!jobs.length && !mail.length) return null;
  const got = new Date(live.got), fresh = isFresh(live, now), today = midnight(got) === midnight(new Date(now));
  return {pill: fresh ? `Live, ${clockOf(got)}` : `${today ? '' : `${got.getDate()} ${MONTHS[got.getMonth()]}, `}${clockOf(got)}`, fresh, jobs, mail};
}
/** "24 Dec, 19:06": when the computer made its lists. */
export const madeLine = made => (Number.isFinite(Date.parse(made)) ? `${new Date(made).getDate()} ${MONTHS[new Date(made).getMonth()]}, ${clockOf(made)}` : '');
/** Said over Applying when what the computer sent is over a day old, and Always on is on or the lists are the store's (`stored`: the server keeps jobs and sent applications current itself) -> {title, text} or null. An old copy does not prove the computer was off, so it does not say so; what Always on does is said only while just heard. */
export function awayOf(live, made, now = Date.now(), stored = false) {
  if (!(live?.on || stored) || !(now - Date.parse(made) > DAY)) return null;
  if (stored) return {title: `Nothing from your computer since ${madeLine(made).split(',')[0]}`, text: 'Sent applications stay up to date. What still needs you may be out of date.'};
  return {title: `These lists are from ${madeLine(made).split(',')[0]}`, text: `Your computer has sent nothing newer.${isFresh(live, now) ? ` Always on ${live.paused ? 'has paused its search' : 'is still searching'}.` : ''}`};
}

const APPLY_MS = 3 * DAY;   // an asking counts for 3 days: after that the posting or the person may have moved on
// Why the computer did not start a filling (`lists.refused`: press id -> one of these), and `old`, which this phone knows by itself.
export const REFUSED = {sent: 'You already applied to this job.', closed: 'This job is no longer open.', dismissed: 'You dismissed this job on your computer.', setup: 'Finish your CV and Profile on your computer first.',
  cancelled: 'You cancelled this on your computer.', old: 'Your computer didn’t start this in 3 days. Press Apply again.', here: HERE, there: HERE, other: 'Your computer could not start this. Open Jobadabra there.',
  eligible: 'You may not be eligible for this job. To apply anyway, open it on your computer.'};
const AGAIN = new Set(['setup', 'cancelled', 'old', 'other', 'here']);   // what the person can put right: Apply is offered again
const named = (rows, job) => !!job.role && !!job.company && rows.some(row => row.role === job.role && row.company === job.company);
// Also a press the computer said it took: with no Applying row after 3 days it did not start (the computer starts nothing from a press that old).
const oldBy = (press, now) => now - press.at > APPLY_MS;
/** An Apply our site never had, by now too old to ask for: it is not sent any more, and nobody is blamed for it. */
export const tooLate = (press, now) => press.what === 'apply' && !press.sent && !press.no && oldBy(press, now);

/** The account moved to the database, which takes no Apply: one still waiting is dropped with a word about where it can be finished, and is never sent by itself. One that had left the phone
 *  (`there`) is never offered again, also after the way back: the computer may have started it, and a second filling would be worse than a missing button. */
export const atMove = presses => presses.map(press => (press.what === 'apply' && !press.no ? {...press, no: press.sent ? 'there' : 'here'} : press));
/** On a moved account, is a press our server took before the move in the account's record by now? Until then it stays laid over the lists. Let go after 14 days, as any press. */
export function recorded(press, lists, now = Date.now()) {
  if (now - press.at >= KEEP_MS) return true;
  const steps = [...lists.focus, ...['yourMove', 'waiting', 'suggestions'].flatMap(name => lists.board?.[name]?.items || [])];
  if (press.row || FOCUS.includes(press.what)) return !steps.some(step => takes(press, step));
  const job = lists.jobs.find(one => one.id === press.job);
  return !job || (press.what === 'save' ? !!job.saved : press.what === 'unsave' && !job.saved);
}

/** What the screens draw: the lists, with the presses the computer has not answered yet laid over them. */
export function drawn(lists, presses = [], now = Date.now(), asks = {}) {   // `asks`: this phone's own Applies, job -> press id
  const said = new Map(presses.filter(press => press.what !== 'apply' && press.what !== 'apply_undo').map(press => [press.job, press.what]));
  const steps = stepsOf(lists.applying, now, lists.jobs), under = new Set([...steps.filling, ...steps.needs, ...steps.ready, ...steps.sent].flatMap(group => group.rows.map(row => row.job)));
  // The last asking about a job, unless a later Dismiss took it back. It stays asked after the computer took it, until Applying shows the job or the computer says why not.
  const asked = new Map(presses.reduce((all, press) => (press.what === 'apply' ? [...all.filter(([job]) => job !== press.job), [press.job, press]] : press.what === 'dismiss' || press.what === 'apply_undo' ? all.filter(([job]) => job !== press.job) : all), []));
  const takenBack = new Set(presses.reduce((all, press) => (press.what === 'apply_undo' ? [...all, press.job] : press.what === 'apply' ? all.filter(job => job !== press.job) : all), []));
  // A moved account (`canAsk`, lib/store.mjs): our server says what became of an Apply (`job.ask`) and whether one can be asked. This phone's press speaks until the server has it.
  const live = lists.canAsk !== undefined;
  const jobs = lists.jobs.map(job => {
    const last = under.has(job.id) || said.get(job.id) === 'dismiss' ? undefined : asked.get(job.id), press = last && tooLate(last, now) ? undefined : last;
    const server = live && !press && !takenBack.has(job.id) && !under.has(job.id) && said.get(job.id) !== 'dismiss' ? job.ask : undefined;
    const no = press ? press.no || (oldBy(press, now) && !(press.taken && named(lists.applying, job)) ? 'old' : '') : server?.state === 'no' ? server.why || 'other' : '';
    const waiting = press ? !no && !(press.taken && named(lists.applying, job)) : !!server && server.state !== 'no' && !named(lists.applying, job);
    // Apply is not offered where an application has this title and company, even when it cannot be told which posting it is: a second filling would be worse than a missing button.
    const free = !under.has(job.id) && !named(lists.applying, job) && !waiting && (!no || AGAIN.has(no));
    const state = lists.applying.some(row => row.step === 'sent' && named([row], job)) || steps.sent.some(group => group.rows.some(row => row.job === job.id)) ? 'applied' : under.has(job.id) || named(lists.applying, job) ? 'underway' : '';
    // Only while no computer has it, and only for a press this phone can name.
    const cancel = live && waiting && job.ask?.state !== 'taken' && (!!press || !!asks[job.id]);
    return {...jobOf(job), state, cancel, waiting, unsent: waiting && !!press && !press.sent, refused: no ? REFUSED[no] || REFUSED.other : '', canApply: (live ? lists.canAsk === 1 : lists.apply === 1) && free};
  });
  const waiting = jobs.filter(job => job.waiting);
  if (waiting.length) steps.filling = [{rows: [...(steps.filling[0]?.rows || []), ...waiting.map(job => waitingRow(lists.jobs.find(one => one.id === job.id), job.unsent))]}];
  const left = lists.focus.filter(step => !presses.some(press => takes(press, step))).map(nextOf), suggested = item => !!item.app && SUGGESTIONS.includes(item.kind);
  // Our server's board for a moved account has no presses of its own: each row takes those of the same step in Focus, and goes once the person has pressed one.
  const beside = lists.boardLive ? ['yourMove', 'waiting', 'suggestions'].flatMap(name => lists.board?.[name]?.items || []).filter(step => step.app && BOARD_ONLY.includes(step.kind)) : [];
  const gone = step => presses.some(press => takes(press, step)), ways = step => ({...menuOf(step, ''), kind: step.kind, ...(DONE_ON[step.kind] && {done: DONE_ON[step.kind]})});
  const own = lists.boardLive ? [...left.filter(item => item.app), ...beside.map(ways)] : [], taken = lists.boardLive ? [...lists.focus.filter(step => step.app), ...beside].filter(gone) : [];
  const board = boardOf(lists.board, {tuck: !!lists.boardLive, rows: new Map(own.map(row => [rowKey(row), row])), pressed: new Set(taken.map(rowKey)), icons: KIND_ICON, doneOn: DONE_ON, gone: new Set(presses.filter(press => DONE.includes(press.what)).map(press => press.job)),
    cancelled: new Set(presses.filter(press => press.what === 'interview_cancelled').map(press => press.job))});
  return {...(board && {board}), ...(board && lists.boardMade && {boardMade: madeLine(lists.boardMade)}), next: left.filter(item => !suggested(item)), suggestions: left.filter(suggested), jobs, steps,
    saved: lists.jobs.filter(job => (said.has(job.id) ? said.get(job.id) === 'save' : job.saved)).map(job => job.id), dismissed: lists.jobs.filter(job => said.get(job.id) === 'dismiss').map(job => job.id)};
}

/**
 * One more press: the last word about a job counts, and one that has not left yet is replaced. Asking to apply is a word of its own and stays; a Dismiss leaves before an Apply that has not left,
 * so the computer never has the Apply without the Dismiss that takes it back (it goes by each press's time, not by the order they arrive).
 */
export function pressed(presses, press) {
  // Room is made first, so the oldest presses go and never a Dismiss just placed before its Apply.
  // A dismissed interview is a word of its own too: a Done on the same job's reply must not take it back before it has left.
  // So is every press on a Focus row but Done's: Skip on its details and Done on its reply are two things said.
  const alone = one => one.what === 'apply' || one.what === 'apply_undo' || !!one.row || (FOCUS.includes(one.what) && !DONE.includes(one.what));
  const left = presses.filter(one => one.job !== press.job || (alone(press) ? one.what !== press.what : alone(one) || one.sent)).slice(1 - MAX_PRESSES);
  const at = press.what === 'dismiss' ? left.findIndex(one => one.job === press.job && one.what === 'apply' && !one.sent) : -1;
  return at < 0 ? [...left, press] : [...left.slice(0, at), press, ...left.slice(at)];   // no toSpliced: the phone's engine may lack it
}
/**
 * A copy came: which presses are still laid over the lists, and which jobs the computer left as they were (`kept`: job -> what was asked): a save it did not take back, or a job it did not dismiss, because something is prepared or started there. The computer decides:
 * a press it has taken (`took`: the numbers this phone gave them) counts no more, whatever the copy shows. One older than 14 days is let go, sent or not.
 */
export function answered(presses, lists, now = Date.now()) {
  const took = new Set(Array.isArray(lists.took) ? lists.took : []), jobs = new Map(lists.jobs.map(job => [job.id, job])), stayed = ({what, job}) => (what === 'dismiss' ? jobs.has(job) : what === 'unsave' && !!jobs.get(job)?.saved);
  // A taken asking is held until Applying has the job, the job is gone, or the computer says why not; that reason stays with it.
  const held = press => { const job = jobs.get(press.job); return !!job && !(!press.no && named(lists.applying || [], job)); };
  // Before the computer has taken it, an Apply whose job this copy lacks is not over: only the computer's answer ends it.
  const open = press => !press.taken && !jobs.has(press.job);
  const left = presses.map(press => (press.what === 'apply' && took.has(press.id) ? {...press, sent: true, taken: true, no: lists.refused?.[press.id] || press.no || ''} : press));
  return {presses: left.filter(press => (press.what === 'apply' ? open(press) || held(press) : !took.has(press.id)) && now - press.at < KEEP_MS), kept: Object.fromEntries(presses.filter(press => took.has(press.id) && stayed(press)).map(press => [press.job, press.what]))};
}
