import assert from 'node:assert/strict';
import {test} from 'node:test';
import {boardOf} from '../lib/board.mjs';
import {drawn, pickOf} from '../lib/copy.mjs';

const item = (id, more) => ({id, kind: 'follow_up', title: 'Platform Engineer', company: 'Example Robotics', due: 'Waiting', tone: 'info', lines: ['You wrote 30 Sept'], buttons: [], ...more});
const raw = {yourMove: {total: 0, items: []}, waiting: {total: 25, items: [item('w', {app: 'a1', buttons: [{does: 'done', text: 'Done'}, {does: 'link', text: 'Open email', link: 'https://example.com/mail'}, {does: 'dismiss', text: 'Dismiss'}]})]},
  suggestions: {total: 1, items: [item('s', {kind: 'nudge', buttons: [{does: 'mac', text: 'Add details'}, {does: 'later', text: 'Later'}, {does: 'link', text: 'Open', link: 'javascript:1'}]})]}};
const how = {doneOn: {follow_up: 'followed_up'}};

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
test('the copy\'s board is kept beside our server\'s lists from the same send, and not from an earlier one', () => {
  const at = Date.parse('2027-01-01T12:00:00Z'), held = {made: '2027-01-01T11:00:00Z', focus: [], jobs: [], applying: []};
  const copy = made => ({made, focus: [], jobs: [], applying: [], board: raw});
  assert.ok(pickOf(copy('2027-01-01T10:59:00Z'), held, at).shown.board);
  assert.ok(!pickOf(copy('2027-01-01T08:00:00Z'), held, at).shown.board);
});
