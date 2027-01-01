// Guard: release — without it a pull request could skip the Mac build although the built-in iPhone parts changed, or a description edit could turn a failed check green.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {appPassed, lastGood, macNeeded, picturesMissing, sealingOf} from '../tools/pr-checks.mjs';

const one = 'a'.repeat(40), two = 'b'.repeat(40), same = {fingerprint: one, sealing: 'x'};
const mac = (over = {}) => macNeeded({changed: ['screens/Home.js'], base: same, head: same, ...over}).mac;

test('the same built-in iPhone parts as main skip the Mac jobs', () => assert.equal(mac(), false));
test('a changed fingerprint runs them', () => assert.equal(mac({head: {...same, fingerprint: two}}), true));
test('anything unreadable runs them', () => {
  for (const head of [{...same, fingerprint: ''}, {...same, fingerprint: 'null'}, {...same, sealing: ''}, undefined]) assert.equal(mac({head}), true);
  assert.equal(mac({base: {...same, fingerprint: ''}}), true);
  assert.equal(mac({changed: []}), true);
});
test('a change to what decides, to the store strip or to the sealing test runs them', () => {
  for (const file of ['.github/workflows/ci.yml', '.github/workflows/pr-checks.yml', '.github/actions/publish/action.yml', 'tools/store-strip.sh', 'tools/pr-checks.mjs', 'test/sealing/run.mjs']) assert.equal(mac({changed: ['lib/lists.mjs', file]}), true, file);
});
test('other labels on the locks run them, as only the Mac holds them against the Swift code', async () => {
  assert.equal(mac({head: {...same, sealing: 'y'}}), true);
  assert.match(await sealingOf('.'), /^\[".+",".+",".+"\]$/);
});

const job = (name, conclusion = 'success') => ({name, conclusion});
const run = (id, status, jobs) => ({id, status, jobs});
test('a description edit takes the app result of the newest run that ran the app jobs', () => {
  const good = run(1, 'completed', [job('app / test'), job('app / build', 'skipped')]);
  assert.equal(appPassed([good]), 'passed');
  assert.equal(appPassed([good, run(2, 'completed', [job('app', 'skipped')])]), 'passed', 'an earlier edit ran no app job');
  assert.equal(appPassed([good, run(3, 'completed', [job('app / test'), job('app / start', 'failure')])]), 'failed');
  assert.equal(appPassed([run(4, 'completed', [job('app / test'), job('app / build (1)', 'cancelled')])]), 'failed');
  assert.equal(appPassed([good, run(5, 'in_progress', [job('app / test', null)])]), 'wait');
  assert.equal(appPassed([]), 'wait');
});
test('the workflows use it so, and every merge to main still runs every Mac job', () => {
  const ci = readFileSync('.github/workflows/ci.yml', 'utf8'), pr = readFileSync('.github/workflows/pr-checks.yml', 'utf8');
  assert.equal(ci.match(/if: needs\.bundle\.outputs\.mac != 'false'/g).length, 2);
  assert.match(ci, /if: github\.event_name != 'pull_request'\n\s+run: echo "mac=true"/);
  assert.match(pr, /if: github\.event\.action != 'edited' \|\| github\.event\.changes\.base\n/);
  assert.equal(pr.match(/if: github\.event\.action == 'edited' && !github\.event\.changes\.base\n/g).length, 2, 'a changed base runs the app checks, not the reuse');
});

test('a merge is compared with the last run that went well, and none after a red one', () => {
  const ran = (conclusion, head_sha) => ({conclusion, head_sha});
  assert.equal(lastGood([ran('success', 'b'), ran('failure', 'a')]), 'b');
  assert.equal(lastGood([ran('cancelled', 'c'), ran('skipped', 'd'), ran('success', 'b')]), 'b');
  for (const runs of [[ran('failure', 'b'), ran('success', 'a')], [ran('timed_out', 'b')], [], undefined]) assert.equal(lastGood(runs), '');
});

test('a screen change comes with pictures, or says why nothing looks different', () => {
  const shown = '| What changed | Before | After |\n|---|---|---|\n| Focus | ![a](https://x/a.png) | ![b](https://x/b.png) |';
  assert.equal(picturesMissing(['lib/lists.mjs'], 'No screenshots: none'), '');
  assert.equal(picturesMissing(['screens/Focus.js'], shown), '');
  assert.equal(picturesMissing(['screens/Focus.js'], `${shown}\nThe words "No screenshots" are refused without these.`), '');
  assert.equal(picturesMissing(['App.js'], 'No visible change: a comment only'), '');
  assert.equal(picturesMissing(['App.js'], '<sub>📷 No visible change: a comment only.</sub>'), '', 'as the layout tool writes it');
  for (const body of ['', 'No screenshots: not looked at on a screen yet.', 'see ![a](https://x/a.png)', '| Area | How |\n|---|---|\n| x | ![a](https://x/a.png) |', `| What changed | Before | After |\n|---|---|---|\n| Focus | a | b |\n\n| Other | x |\n| y | ![a](https://x/a.png) |`]) assert.match(picturesMissing(['screens/Focus.js'], body), /screens\/Focus\.js changed/);
});
