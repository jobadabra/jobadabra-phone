import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {boardOf} from '../lib/board.mjs';
import {drawn, pickOf, recorded} from '../lib/copy.mjs';

const item = (id, more) => ({id, kind: 'follow_up', title: 'Platform Engineer', company: 'Example Robotics', due: 'Waiting', tone: 'info', lines: ['You wrote 30 Sept'], buttons: [], ...more});
const raw = {yourMove: {total: 0, items: []}, waiting: {total: 25, items: [item('w', {app: 'a1', buttons: [{does: 'done', text: 'Done'}, {does: 'link', text: 'Open email', link: 'https://example.com/mail'}, {does: 'dismiss', text: 'Dismiss'}]})]},
  suggestions: {total: 1, items: [item('s', {kind: 'nudge', buttons: [{does: 'mac', text: 'Add details'}, {does: 'later', text: 'Later'}, {does: 'link', text: 'Open', link: 'javascript:1'}]})]}};
const how = {doneOn: {follow_up: 'followed_up'}};

test('a dismissed interview takes only the item that prepares for it', () => {
  const both = {...raw, yourMove: {total: 2, items: [item('p', {app: 'a1', kind: 'prepare'}), item('r', {app: 'a1', kind: 'reply'})]}};
  const board = boardOf(both, {...how, cancelled: new Set(['a1'])});
  assert.deepEqual([board.yourMove.items.map(one => one.id), board.yourMove.total, board.waiting.items.length], [['r'], 1, 1]);
});

test('only a button that does something here is drawn; one that works on the computer only is said, not drawn', () => {
  const board = boardOf(raw, how);
  assert.deepEqual(board.waiting.items[0].buttons, [{does: 'done', text: 'Done', what: 'followed_up'}, {does: 'link', text: 'Open email', link: 'https://example.com/mail'}]);
  assert.deepEqual([board.suggestions.items[0].buttons, board.suggestions.items[0].onMac], [[], true]);
  assert.deepEqual([board.waiting.total, board.waiting.items[0].lines], [25, ['Example Robotics', 'You wrote 30 Sept']]);
});
test('a Done pressed here takes the item away and counts it out; a Done with no application to name is the computer\'s', () => {
  assert.deepEqual(boardOf(raw, {...how, gone: new Set(['a1'])}).waiting, {items: [], total: 24});
  const nameless = boardOf({waiting: {total: 1, items: [item('w', {buttons: [{does: 'done', text: 'Done'}]})]}}, how).waiting.items[0];
  assert.deepEqual([nameless.buttons, nameless.onMac], [[], true]);
});
test('no board, or an unreadable one, leaves Focus as before; broken items are left out', () => {
  assert.deepEqual([boardOf(undefined), boardOf('x')], [null, null]);
  assert.deepEqual(boardOf({waiting: {items: [null, {id: 1}, {id: 'a'}]}}).waiting, {items: [], total: 0});
  assert.ok(!('board' in drawn({focus: [], jobs: [], applying: []})));
});
test('the copy\'s board stays beside our server\'s newer lists, with its own time when it is from an earlier send; one from the future does not', () => {
  const at = Date.parse('2027-01-01T12:00:00Z'), held = {made: '2027-01-01T11:00:00Z', focus: [], jobs: [], applying: []};
  const copy = made => ({made, focus: [], jobs: [], applying: [], board: raw});
  const of = made => { const {shown} = pickOf(copy(made), held, at); return [!!shown.board, shown.boardMade || '']; };
  assert.deepEqual([of('2027-01-01T10:59:00Z'), of('2026-12-30T08:00:00Z'), of('2027-01-02T11:00:00Z'), of('soon')], [[true, ''], [true, '2026-12-30T08:00:00Z'], [false, ''], [false, '']]);
});
test('a Done on an item only the board has stays said until the computer no longer lists it', () => {
  const lists = {focus: [], jobs: [], applying: [], board: raw}, press = {what: 'followed_up', job: 'a1', at: 0};
  assert.deepEqual([recorded(press, lists, 1), recorded(press, {...lists, board: undefined}, 1)], [false, true]);
});
test('each kind has the computer\'s icon; a conversation that waits on them is a speech bubble', () => {
  const board = boardOf({waiting: {items: [item('w')]}, suggestions: {items: [item('a', {kind: 'week'}), item('b', {kind: 'insight'}), item('c', {kind: 'new_kind'}), item('d', {icon: 'mail'}), item('e', {icon: 'unknown', kind: 'pay'})]}});
  assert.deepEqual([board.waiting.items[0].icon, ...board.suggestions.items.map(one => one.icon)], ['chat', 'chart', 'bulb', 'bulb', 'mail', 'coins']);
});
test('two buttons with the same words have their own keys', () => {
  assert.match(readFileSync(new URL('../screens/Board.js', import.meta.url), 'utf8'), /item\.buttons\.map\(\(button, n\) => <Button key=\{`\$\{n\} \$\{button\.text\}`\}/);
});

// Why (2 January 2027): on the Mac every conversation and "Still interested?" row has a way out; on the phone these had only "Open job".
test('our server\'s board rows that have no step beside them get the Mac\'s way out, and go once pressed', () => {
  const row = (id, app, kind, more = {}) => ({id, app, kind, title: id, company: 'Example Robotics', buttons: [], ...more});
  const board = {yourMove: {total: 1, items: [row('t', 'a1', 'their_turn', {applied: true})]}, waiting: {total: 1, items: [row('w', 'a2', 'waiting', {applied: false})]},
    suggestions: {total: 3, items: [row('s', 'a3', 'still', {applied: false}), row('n', 'a4', 'nudge', {applied: true}), row('old', 'a5', 'waiting')]}};
  const lists = {focus: [], jobs: [], applying: [], board, boardLive: true};
  const menu = item => [item.id, (item.ways || []).map(way => `${way.label}:${way.press}`).join(), item.done || ''];
  const all = shown => [shown.yourMove, shown.waiting, shown.suggestions].flatMap(part => part.items);
  assert.deepEqual(all(drawn(lists).board).map(menu), [['t', 'I’m out: withdraw:withdraw', ''], ['w', 'Dismiss:dismiss', ''], ['s', 'Dismiss:withdraw', 'replied'], ['n', 'I’m out: withdraw:withdraw', ''], ['old', '', '']]);
  const presses = [{id: '1', what: 'withdraw', job: 'a1', at: 0, row: true}, {id: '2', what: 'dismiss', job: 'a2', at: 0, row: true}, {id: '3', what: 'replied', job: 'a3', at: 0, row: true}];
  assert.deepEqual(all(drawn(lists, presses, 1).board).map(one => one.id), ['n', 'old']);
  assert.equal(recorded(presses[2], lists, 1), false);
  assert.ok(!all(drawn({...lists, boardLive: false}).board).some(one => one.ways), 'the computer\'s copy offers no press of its own here');
});

test('a row with the Mac\'s second line shows that one line', () => {
  const board = boardOf({waiting: {total: 1, items: [item('w', {detail: 'Engineer · Email · Waiting 3 days', lines: ['Engineer'], company: 'Example Robotics'})]}}, how);
  assert.deepEqual(board.waiting.items[0].lines, ['Engineer · Email · Waiting 3 days']);
});

test('an advice card can be answered as on the Mac, and a computer-only button is named', () => {
  const card = {id: 'insight:row:i1', app: 'row:i1', kind: 'insight', title: 'Name Kubernetes higher up', detail: 'Skills', buttons: []};
  const lists = {focus: [], jobs: [], applying: [], boardLive: true, board: {suggestions: {total: 2, items: [card, {id: 'd', title: 'd', buttons: [{does: 'mac', text: 'Add details'}]}]}}};
  const [shown, other] = drawn(lists).board.suggestions.items;
  assert.deepEqual([shown.ways.map(way => way.label), other.macWord], [['Not now', 'Not true'], 'Add details']);
  assert.deepEqual(drawn(lists, [{id: '1', what: 'not_now', job: 'row:i1', at: 0, row: true}], 1).board.suggestions.items.map(one => one.id), ['d']);
});

test('today\'s progress and the funnel counts come through, and half an answer shows nothing', () => {
  const empty = {yourMove: {items: []}, waiting: {items: []}, suggestions: {items: []}};
  const shown = boardOf({...empty, today: {applied: 2, target: 5}, funnel: {applied: 16}});
  assert.deepEqual([shown.today, shown.funnel], [{applied: 2, target: 5}, undefined]);
});
