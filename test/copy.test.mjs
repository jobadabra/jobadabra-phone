// Guard: honesty — without it the phone could draw a list wrongly: an old day as today, a button that opens something else than a web page, or a job under the wrong step (lib/copy.mjs). Every name is made up.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {answered, dayOf, drawn, freshLine, listsOf, pressed, recentDay} from '../lib/copy.mjs';

const NOW = new Date(2026, 11, 24, 15, 0).getTime(), at = (day, hour, minute) => new Date(2026, 11, day, hour, minute).toISOString();
const job = (id, more = {}) => ({id, role: 'Office Assistant', company: 'Practice Co', place: 'Bern', mode: '', fit: null, reason: '', fits: [], check: [], found: '', posted: '', link: '', about: '', saved: false, ...more});
const lists = (more = {}) => ({version: 1, made: '', language: 'en', focus: [], jobs: [], applying: [], ...more});
const step = (more = {}) => ({kind: 'reply', title: 'Reply to Practice Co', company: 'Practice Co', line: 'Office Assistant', due: 'Reply today', tone: 'bad', button: 'Open email', link: 'https://mail.example/1', job: 'https://jobs.example/a', ...more});
const app = (id, more = {}) => ({id, role: 'Office Assistant', company: 'Practice Co', place: 'Bern', fit: 80, step: 'needs', section: 'one', mark: 'Sign in', sent: '', form: '', ...more});

test('how old the lists are, and the days, in the phone\'s own time', () => {
  assert.deepEqual([at(24, 14, 59), at(24, 7, 40), at(23, 23, 5), at(20, 9, 0), 'x'].map(made => freshLine(made, NOW)), ['Updated just now', 'Updated Today 07:40', 'Updated Yesterday 23:05', 'Updated 20 Dec 09:00', '']);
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
  assert.ok([...steps.needs, ...steps.ready].every(group => group.rows.every(row => row.flat && !row.held)), 'nothing to open here yet, so nothing offers it');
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
