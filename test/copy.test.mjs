// Guard: honesty — without it the phone could draw a list wrongly: an old day as today, a button that opens something else than a web page, or a job under the wrong step (lib/copy.mjs). Every name is made up.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {MAX_PRESSES, REFUSED, answered, dayOf, drawn, awayOf, freshLine, listsOf, liveOf, isLive, pressed, recentDay} from '../lib/copy.mjs';

const NOW = new Date(2026, 11, 24, 15, 0).getTime(), at = (day, hour, minute) => new Date(2026, 11, day, hour, minute).toISOString();
const job = (id, more = {}) => ({id, role: 'Office Assistant', company: 'Practice Co', place: 'Bern', mode: '', fit: null, reason: '', fits: [], check: [], found: '', posted: '', link: '', about: '', saved: false, ...more});
const lists = (more = {}) => ({version: 1, made: '', language: 'en', focus: [], jobs: [], applying: [], ...more});
const step = (more = {}) => ({kind: 'reply', title: 'Reply to Practice Co', company: 'Practice Co', line: 'Office Assistant', due: 'Reply today', tone: 'bad', button: 'Open email', link: 'https://mail.example/1', job: 'https://jobs.example/a', ...more});
const app = (id, more = {}) => ({id, role: 'Office Assistant', company: 'Practice Co', place: 'Bern', fit: 80, step: 'needs', section: 'one', mark: 'Sign in', sent: '', form: '', ...more});

test('how old the lists are, and the days, in the phone\'s own time', () => {
  assert.deepEqual([at(24, 14, 59), at(24, 7, 40), at(23, 23, 5), at(20, 9, 0), 'x'].map(made => freshLine(made, NOW)), ['Updated just now', 'Updated today 07:40', 'Updated yesterday 23:05', 'Updated 20 Dec 09:00', '']);
  assert.deepEqual(['2026-12-24', '2026-12-23', '2026-12-21', '2026-12-10', ''].map(day => recentDay(day, NOW)), ['Today', 'Yesterday', 'Mon', '10 Dec', '']);
  assert.deepEqual([dayOf('2026-01-05'), dayOf('2026-13-05')], ['5 Jan', '']);
});
test('a Focus button opens a web page: its own, else the posting, else there is no button', () => {
  const next = drawn(lists({focus: [step(), step({link: ''}), step({link: 'javascript:alert(1)', job: 'tel:1'}), step({title: 'Prepare', tone: 'odd', kind: 'new kind'})]}), [], NOW).next;
  assert.deepEqual(next.map(one => [one.button, one.does]), [['Open email', 'https://mail.example/1'], ['Open job', 'https://jobs.example/a'], ['', ''], ['Open email', 'https://mail.example/1']]);
  assert.deepEqual([next[0].lines, next[3].lines, next[3].tone, next[3].icon], [['Office Assistant'], ['Practice Co', 'Office Assistant'], 'neutral', 'pulse']);
  assert.equal(new Set(next.map(one => one.id)).size, 4);
});
test('applications stand under the step and the section the computer gave them; one it does not know is something to check', () => {
  const {steps} = drawn(lists({applying: [app('1'), app('2', {section: 'answer', mark: 'Answer'}), app('3', {section: 'newer'}), app('4', {step: 'filling', mark: ''}), app('5', {step: 'ready', mark: ''}), app('6', {step: 'sent', sent: '2026-12-23'})]}), [], NOW);
  assert.deepEqual(steps.needs.map(group => [group.title, group.rows.map(row => row.id)]), [['1 job needs just one step from you', ['1']], ['Answer questions', ['2']], ['Check or restart', ['3']]]);
  assert.deepEqual([steps.needs[0].rows[0].lines, steps.ready[0].rows[0].lines, steps.sent[0].rows[0].lines], [['Practice Co · Bern · 80 match', 'Finish this on your computer'], ['Practice Co · Bern · 80 match', 'Finish this on your computer'], ['Practice Co · Yesterday']]);
  assert.deepEqual([steps.filling[0].rows[0].mark, steps.ready[0].rows[0].mark], [['pulse', 'Filling the form', 'info'], undefined]);
  assert.deepEqual(steps.needs[0].rows.map(row => [row.title, row.company, row.place, row.fit, !!row.held]), [['Office Assistant', 'Practice Co', 'Bern', 80, false]], 'what the row\'s own page shows');
});
test('the last press about a job counts; the computer\'s answer, or 14 days, ends it', () => {
  const one = (id, what, more = {}) => ({id, what, job: 'a', at: NOW, ...more}), all = lists({jobs: [job('a', {saved: true})]});
  assert.deepEqual(pressed([one('1', 'save')], one('2', 'unsave')).map(press => press.id), ['2'], 'one that has not left is replaced');
  assert.deepEqual(pressed([one('1', 'save', {sent: true})], one('2', 'unsave')).map(press => press.id), ['1', '2']);
  assert.deepEqual(drawn(all, [one('1', 'save', {sent: true}), one('2', 'unsave')], NOW).saved, []);
  assert.deepEqual(answered([one('1', 'unsave', {sent: true}), one('2', 'dismiss', {sent: true})], {...all, took: ['1']}, NOW), {presses: [one('2', 'dismiss', {sent: true})], kept: {a: 'unsave'}});
  assert.deepEqual(answered([one('2', 'dismiss', {sent: true})], {...all, took: ['2']}, NOW).kept, {a: 'dismiss'}, 'still in the list: it was not dismissed');
  assert.deepEqual(answered([one('2', 'dismiss', {sent: true})], {...lists(), took: ['2']}, NOW).kept, {});
  assert.deepEqual(answered([one('1', 'save')], all, NOW + 15 * 86400_000).presses, []);
});
test('a copy this app cannot read is no copy, not an empty one', () => {
  for (const text of ['', 'x', 'null', JSON.stringify({version: 2, focus: [], jobs: [], applying: []}), JSON.stringify({version: 1, jobs: []})]) assert.equal(listsOf(text), null);
  assert.ok(listsOf(`${JSON.stringify(lists())}   `));
});

test('what Always on found: a job the copy holds is left out, "Live" only while it is just asked, and nothing when nothing is new', () => {
  const lists = {jobs: [{link: 'https://a.example/1'}]}, at = '2026-12-30T18:25:00.000Z', now = Date.parse(at);
  const job = (id, link) => ({id, title: 'SRE', company: 'Northwind', place: 'Zurich', mode: '', fit: 91, link});
  const got = liveOf({on: true, got: now, jobs: [job('1', 'https://a.example/1'), job('2', 'https://a.example/2'), job('3', 'javascript:x')], mail: [{id: 'm', kind: 'Interview scheduled', company: 'Contoso', role: 'DevOps', line: 'Proposed', interview: '2027-01-04T10:00:00'}]}, lists, now);
  assert.deepEqual(got.jobs.map(one => [one.id, one.link]), [['live 2', 'https://a.example/2'], ['live 3', '']]);
  assert.deepEqual([got.mail[0].who, got.mail[0].line, got.fresh, got.pill.startsWith('Live, ')], ['Contoso · DevOps', 'Proposed · Mon 4 Jan, 10:00', true, true]);
  assert.equal(liveOf({on: true, got: now, jobs: [], mail: null}, lists, now), null);
  assert.equal(liveOf({on: true, got: now, jobs: [job('2', 'https://a.example/2')], mail: null}, lists, now + 3600_000).fresh, false);
  for (const bad of [{on: true, jobs: {}, mail: null}, {on: true, jobs: [null], mail: null}, {on: true, jobs: []}, {}]) assert.equal(isLive(bad), false);
  assert.equal(liveOf(null, lists, now), null);
});
test('old lists are named by their date while Always on works, never as a computer that was off', () => {
  const made = '2026-12-24T18:06:00.000Z', now = Date.parse(made) + 6 * 86400_000;
  assert.match(awayOf({on: true, got: now}, made, now).text, /still searching/);
  assert.ok(!/Always on/.test(awayOf({on: true, got: now - 3600_000}, made, now).text), 'not said once it is old news');
  assert.match(awayOf({on: true, paused: true, got: now}, made, now).text, /paused/);
  assert.equal(awayOf(null, made, now), null);
  assert.equal(awayOf({on: true}, made, Date.parse(made) + 3600_000), null);
});

test('a job page carries what the posting says; a computer from before it sends none, and nothing empty is drawn', () => {
  const job = {id: 'a', role: 'Clerk', company: 'Practice Co', salary: '60k', contract: '', languages: 'English', deadline: '2027-01-31', does: ['Run the desk']};
  const [shown] = drawn(lists({jobs: [job]}), [], NOW).jobs;
  assert.deepEqual([shown.facts, shown.does], [[['Salary', '60k'], ['Languages', 'English'], ['Deadline', '31 Jan']], ['Run the desk']]);
  const [old] = drawn(lists({jobs: [{id: 'b', role: 'Clerk', company: 'Practice Co'}]}), [], NOW).jobs;
  assert.deepEqual([old.facts, old.does], [[], []]);
});
test('an application opens the job with its title and company, and only that one', () => {
  const jobs = [{id: 'other', role: 'Office Assistant', company: 'Else Co'}, {id: 'mine', role: 'Office Assistant', company: 'Practice Co'}];
  const {steps} = drawn(lists({jobs, applying: [app('1'), app('2', {role: 'Nobody Has This'})]}), [], NOW);
  assert.deepEqual(steps.needs.flatMap(group => group.rows.map(row => row.job)), ['mine', undefined]);
});
test('found jobs come best first, and none under the digest minimum; all under it is nothing new, not an empty block', () => {
  const at = Date.parse('2026-12-30T18:25:00.000Z'), job = (id, fit) => ({id, title: id, company: 'C', place: '', mode: '', fit, link: `https://a.example/${id}`});
  const live = {on: true, got: at, jobs: [job('weak', 15), job('ok', 55), job('unscored', null), job('best', 91)], mail: null};
  assert.deepEqual(liveOf(live, {jobs: []}, at).jobs.map(one => one.id), ['live best', 'live ok', 'live unscored']);
  assert.deepEqual(liveOf(live, {jobs: [], atLeast: 70}, at).jobs.map(one => one.id), ['live best', 'live unscored']);
  assert.equal(liveOf({...live, jobs: [job('weak', 15)]}, {jobs: []}, at), null);
});
test('of two jobs with one title and company, the place says which; where it does not, neither is opened', () => {
  const job = (id, place) => ({id, role: 'Office Assistant', company: 'Practice Co', place});
  const opened = jobs => drawn(lists({jobs, applying: [app('1')]}), [], NOW).steps.needs[0].rows[0].job;
  assert.equal(opened([job('zurich', 'Zurich'), job('bern', 'Bern')]), 'bern');
  assert.equal(opened([job('one', 'Bern'), job('two', 'Bern')]), undefined);
  assert.equal(opened([job('one', 'Zurich'), job('two', 'Geneva')]), undefined);
  assert.equal(opened([job('only', 'Zurich')]), 'only');
});

test('Apply is offered only by a computer that takes the press, and only for a job it does not work on yet', () => {
  const jobs = [{id: 'a', role: 'Clerk', company: 'Practice Co', place: 'Bern'}, {id: 'b', role: 'Office Assistant', company: 'Practice Co', place: 'Bern'}];
  assert.deepEqual(drawn(lists({jobs}), [], NOW).jobs.map(job => job.canApply), [false, false]);
  assert.deepEqual(drawn(lists({jobs, apply: 1, applying: [app('1')]}), [], NOW).jobs.map(job => job.canApply), [true, false]);
});
test('an asked job waits for the computer, in Filling and on its page', () => {
  const jobs = [{id: 'a', role: 'Clerk', company: 'Practice Co', place: 'Bern'}], press = {id: 'p1', what: 'apply', job: 'a', at: NOW, sent: true};
  const shown = drawn(lists({jobs, apply: 1}), [press], NOW);
  assert.deepEqual([shown.jobs[0].waiting, shown.jobs[0].canApply, shown.steps.filling[0].rows.map(row => [row.job, row.mark[1], row.waiting]), shown.saved, shown.dismissed], [true, false, [['a', 'Waiting for your computer', true]], [], []]);
});
test('a taken asking keeps the button away until Applying has the job', () => {
  const jobs = [{id: 'a', role: 'Office Assistant', company: 'Practice Co', place: 'Bern'}], press = {id: 'p1', what: 'apply', job: 'a', at: NOW};
  const taken = answered([press], lists({jobs, apply: 1, took: ['p1']}), NOW).presses;
  assert.deepEqual(taken.map(one => [one.taken, one.no]), [[true, '']]);
  assert.deepEqual([drawn(lists({jobs, apply: 1}), taken, NOW + 2 * 86400_000).jobs[0]].map(job => [job.waiting, job.canApply]), [[true, false]]);
  assert.equal(answered(taken, lists({jobs, applying: [app('1')]}), NOW).presses.length, 0);
});
test('a refusal is said, and Apply comes back only where the person can put it right', () => {
  const jobs = [{id: 'a', role: 'Clerk', company: 'Practice Co', place: 'Bern'}], press = {id: 'p1', what: 'apply', job: 'a', at: NOW, sent: true};
  const after = no => { const left = answered([press], lists({jobs, took: ['p1'], refused: {p1: no}}), NOW).presses; return drawn(lists({jobs, apply: 1}), left, NOW).jobs[0]; };
  assert.deepEqual([after('sent').refused, after('sent').canApply, after('sent').waiting], ['You already applied to this job.', false, false]);
  assert.deepEqual([after('setup').canApply, after('unheard of').refused], [true, REFUSED.other]);
  assert.deepEqual([after('cancelled').refused, after('cancelled').canApply], ['You cancelled this on your computer.', true]);
  const old = drawn(lists({jobs, apply: 1}), [press], NOW + 4 * 86400_000).jobs[0];
  assert.deepEqual([old.refused, old.canApply, old.waiting], [REFUSED.old, true, false]);
});
test('Dismiss after Apply takes it back: both go to the computer, the Dismiss first while the Apply has not left', () => {
  const apply = {id: '1', what: 'apply', job: 'a', at: NOW}, dismiss = {id: '2', what: 'dismiss', job: 'a', at: NOW};
  assert.deepEqual(pressed([apply], dismiss).map(one => one.what), ['dismiss', 'apply']);
  assert.deepEqual(pressed([{...apply, sent: true}], dismiss).map(one => one.what), ['apply', 'dismiss']);
  // A list already full, the Apply its oldest: room is made before the Dismiss is placed, so the Apply goes and never the Dismiss alone.
  const full = [apply, ...Array.from({length: MAX_PRESSES - 1}, (_, n) => ({id: `s${n}`, what: 'save', job: `j${n}`, at: NOW}))];
  assert.deepEqual(pressed(full, dismiss).filter(one => one.job === 'a').map(one => one.what), ['dismiss']);
  const jobs = [{id: 'a', role: 'Clerk', company: 'Practice Co', place: 'Bern'}], shown = drawn(lists({jobs, apply: 1}), [apply, dismiss], NOW);
  assert.deepEqual([shown.jobs[0].waiting, shown.jobs[0].refused, shown.steps.filling], [false, '', []]);
});
test('Save pressed after Apply does not take the asking back', () => {
  const apply = {id: '1', what: 'apply', job: 'a'}, save = {id: '2', what: 'save', job: 'a'};
  assert.deepEqual(pressed([apply], save).map(one => one.what), ['apply', 'save']);
  assert.deepEqual(pressed([save], {id: '3', what: 'unsave', job: 'a'}).map(one => one.what), ['unsave']);
});
test('Apply is not offered where an application has the same title and company, whichever posting it is', () => {
  const job = (id, place) => ({id, role: 'Office Assistant', company: 'Practice Co', place});
  assert.deepEqual(drawn(lists({jobs: [job('x', 'Zurich'), job('y', 'Geneva')], apply: 1, applying: [app('1')]}), [], NOW).jobs.map(one => one.canApply), [false, false]);
});

test('an asking the computer took, with no Applying row and no reason after 3 days, says it did not start and offers Apply again', () => {
  const jobs = [{id: 'a', role: 'Clerk', company: 'Practice Co', place: 'Bern'}], taken = [{id: '1', what: 'apply', job: 'a', at: NOW, sent: true, taken: true, no: ''}], later = NOW + 3 * 86400_000 + 1;
  const [before] = drawn(lists({jobs, apply: 1}), taken, NOW + 86400_000).jobs, [after] = drawn(lists({jobs, apply: 1}), taken, later).jobs;
  assert.deepEqual([before.refused, before.canApply], ['', false]);
  assert.deepEqual([after.refused, after.canApply, after.waiting], [REFUSED.old, true, false]);
  const [shown] = drawn(lists({jobs, apply: 1, applying: [{role: 'Clerk', company: 'Practice Co'}]}), taken, later).jobs;
  assert.deepEqual([shown.refused, shown.canApply], ['', false], 'Applying has it: nothing to say');
});
test('an Apply your computer never took is old after 3 days, whatever stands under Applying with the same name', () => {
  const jobs = [{id: 'a', role: 'Clerk', company: 'Practice Co', place: 'Bern'}], untaken = [{id: '1', what: 'apply', job: 'a', at: NOW, sent: true}];
  const [shown] = drawn(lists({jobs, apply: 1, applying: [{role: 'Clerk', company: 'Practice Co'}]}), untaken, NOW + 3 * 86400_000 + 1).jobs;
  assert.deepEqual([shown.refused, shown.waiting], [REFUSED.old, false]);
});
test('until our site has an Apply it says so, on the job and under Filling', () => {
  const jobs = [{id: 'a', role: 'Clerk', company: 'Practice Co', place: 'Bern'}], press = {id: 'p1', what: 'apply', job: 'a', at: NOW};
  const shown = drawn(lists({jobs, apply: 1}), [press], NOW), [job] = shown.jobs;
  assert.deepEqual([job.waiting, job.unsent, job.canApply, shown.steps.filling[0].rows[0].mark[1]], [true, true, false, 'Not sent yet. Keep Jobadabra open.']);
  assert.equal(drawn(lists({jobs, apply: 1}), [{...press, sent: true}], NOW).jobs[0].unsent, false);
});
test('the computer is not blamed for an Apply our site never had: after 3 days Apply is just offered again', () => {
  const jobs = [{id: 'a', role: 'Clerk', company: 'Practice Co', place: 'Bern'}];
  const [job] = drawn(lists({jobs, apply: 1}), [{id: 'p1', what: 'apply', job: 'a', at: NOW}], NOW + 3 * 86400_000 + 1).jobs;
  assert.deepEqual([job.refused, job.canApply, job.waiting], ['', true, false]);
});
test('a press the computer has taken counts as received, also where the phone never heard our site say so', () => {
  const jobs = [{id: 'a', role: 'Clerk', company: 'Practice Co', place: 'Bern'}];
  const [left] = answered([{id: 'p1', what: 'apply', job: 'a', at: NOW}], lists({jobs, took: ['p1']}), NOW).presses;
  assert.equal(left.sent, true);
});
test('an Apply whose job is gone from the copy stays until the computer has answered it', () => {
  const press = {id: 'p1', what: 'apply', job: 'a', at: NOW}, gone = lists({jobs: []});
  assert.equal(answered([press], gone, NOW).presses.length, 1, 'our site never had it');
  assert.equal(answered([{...press, sent: true}], gone, NOW).presses.length, 1, 'our site has it, the computer has not said');
  assert.equal(answered([press], lists({jobs: [], took: ['p1']}), NOW).presses.length, 0, 'the computer took it');
});

test('an application row shortens several places to the first city, and drops a bare "Answer" but not a line that says what', () => {
  const rows = drawn(lists({applying: [app('1', {section: 'answer', mark: 'Answer', place: 'Amsterdam, Netherlands; London, United Kingdom; Zurich'}), app('2', {section: 'answer', mark: '2 answers needed', place: 'Bern, Switzerland'})]}), [], NOW).steps.needs[0].rows;
  assert.deepEqual(rows.map(row => [row.lines[0], row.mark?.[1]]), [['Practice Co · Amsterdam +2 · 80 match', undefined], ['Practice Co · Bern, Switzerland · 80 match', '2 answers needed']]);
});
