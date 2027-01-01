import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fromEdge, goesBack} from '../lib/swipe.mjs';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('only a sideways movement that began at the left edge is the swipe: scrolling and presses keep working', () => {
  assert.equal(fromEdge({moveX: 30, dx: 20, dy: 3}), true);
  assert.equal(fromEdge({moveX: 220, dx: 20, dy: 0}), false, 'began in the middle');
  assert.equal(fromEdge({moveX: 30, dx: 14, dy: 40}), false, 'a scroll near the edge');
  assert.equal(fromEdge({moveX: 12, dx: 4, dy: 0}), false, 'a press that wobbled');
  assert.equal(fromEdge({moveX: 5, dx: -15, dy: 0}), false, 'leftwards');
});
test('it goes back when the finger went far enough or flicked, not when it came back', () => {
  assert.equal(goesBack({dx: 90, vx: 0}), true);
  assert.equal(goesBack({dx: 40, vx: 0.8}), true);
  assert.equal(goesBack({dx: 40, vx: 0.1}), false);
  assert.equal(goesBack({dx: 5, vx: 1}), false);
});
test('the opened job takes the swipe and VoiceOver\'s own Back, and keeps its Back button', () => {
  const jobs = read('screens/Jobs.js');
  assert.match(jobs, /onMoveShouldSetPanResponderCapture: \(_, move\) => fromEdge\(move\)/);
  assert.match(jobs, /onAccessibilityEscape=\{back\}/);
  assert.match(jobs, /<Pressable accessibilityRole="button" onPress=\{back\}/);
});
test('Focus does not say "up to date" when the app cannot know it', () => {
  const focus = read('screens/Focus.js');
  assert.match(focus, /none && !off && !away \? <Empty/);
  assert.match(focus, /\{off \? <Offline \/> : null\}\s*\{away \? <Away away=\{away\} \/> : null\}/);
  assert.match(read('screens/Home.js'), /<Focus [^\n]*away=\{away\}/);
  assert.match(read('screens/Applying.js'), /\{away \? <Away away=\{away\} style=/);
});
test('a job asked to Apply says so on its card and on Focus', () => {
  assert.match(read('screens/Jobs.js'), /\{job\.waiting \? <Muted style=\{\{marginTop: 8\}\}>\{job\.unsent \? NOT_SENT : WAITING\}<\/Muted> : null\}/);
  assert.match(read('screens/Focus.js'), /\{job\.waiting \? <Muted>\{job\.unsent \? NOT_SENT : WAITING\}<\/Muted> : null\}/);
});
