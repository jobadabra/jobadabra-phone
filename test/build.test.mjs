// Guard: safety — without it a pull request could reach the key that puts code on the phones, a test build could be replaced by a normal update, or the person would not hear that their 7-day build ends (app.config.js, lib/build.mjs, phone-updates.yml).
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import {endLine, versionLine} from '../lib/build.mjs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'), DAY = 86400_000;
const configure = createRequire(import.meta.url)('../app.config.js'), config = {extra: {eas: {projectId: 'made-up'}}};

test('the key for updates is used on main only, in one workflow, inside its environment', () => {
  const flow = read('.github/workflows/phone-updates.yml');
  assert.match(flow, /^on:\n  push: \{branches: \[main\]\}\npermissions: \{contents: read\}\n/m); assert.match(flow, /environment: phone-updates\n/); assert.ok(!/pull_request|workflow_dispatch|workflow_call/.test(flow));
  assert.match(flow, /uses: \.\/\.github\/workflows\/ci\.yml/); assert.match(flow, /publish:\n    needs: checks\n/); assert.match(read('.github/workflows/ci.yml'), /The app starts and is still running/);
  assert.deepEqual(readdirSync(new URL('../.github/workflows', import.meta.url)).filter(name => read(`.github/workflows/${name}`).includes('secrets.EXPO_TOKEN')), ['phone-updates.yml']);
});
test('a normal build takes updates for its own native parts; a test build, or one with no project, takes none', () => {
  const normal = configure({config}); assert.deepEqual([normal.updates.enabled, normal.updates.url, normal.runtimeVersion.policy], [true, 'https://u.expo.dev/made-up', 'fingerprint']);
  assert.equal(configure({config: {}}).updates.enabled, false);
  for (const name of ['EXPO_PUBLIC_EXAMPLE', 'EXPO_PUBLIC_SITE']) { process.env[name] = '1'; try { assert.equal(configure({config}).updates.enabled, false, name); } finally { delete process.env[name]; } }
});
test('nothing of ours reloads the app, so an open form is never lost to an update', () => {
  for (const file of ['App.js', 'FormFlow.js', 'index.js', ...readdirSync(new URL('../screens', import.meta.url)).map(name => `screens/${name}`)]) assert.ok(!/reloadAsync/.test(read(file)), file);
});
test('the version line names the update that runs, and only a downloaded one', () => {
  const createdAt = new Date(2026, 11, 24, 9, 5), updateId = 'ab12cd34-0000';
  assert.equal(versionLine('0.1.0', {createdAt, updateId, isEmbeddedLaunch: false}), 'Version 0.1.0 · update of 24 Dec, 09:05 (ab12)');
  assert.equal(versionLine('0.1.0', {createdAt, updateId, isEmbeddedLaunch: true}), 'Version 0.1.0'); assert.equal(versionLine('0.1.0'), 'Version 0.1.0');
});
test('two days before a 7-day build ends the app says so; one with no end says nothing', () => {
  const end = new Date(2026, 11, 31, 18, 40).getTime();
  assert.equal(endLine(end, end - 3 * DAY), ''); assert.equal(endLine(null, end), '');
  assert.equal(endLine(end, end - 2 * DAY), 'This app stops opening on 31 Dec at 18:40. Install it again from your computer, with the cable.');
});

test('the Apple key is used on main only, in one workflow that is off until switched on, and only to sign and upload', () => {
  const flow = read('.github/workflows/testflight.yml');
  assert.match(flow, /if: vars\.TESTFLIGHT == 'on' && github\.repository == 'jobadabra\/jobadabra-phone' && github\.ref == 'refs\/heads\/main'\n/); assert.ok(!/pull_request|workflow_call/.test(flow));
  assert.deepEqual(readdirSync(new URL('../.github/workflows', import.meta.url)).filter(name => read(`.github/workflows/${name}`).includes('secrets.ASC_')), ['testflight.yml']);
  // the key's job: a fresh machine that checks out nothing and runs no package or repository script, with its one action pinned to a commit
  const [build, upload] = flow.split('\n  upload:\n');
  assert.ok(!/environment:|secrets\./.test(build)); assert.match(upload, /needs: build\n/); assert.match(upload, /environment: testflight\n/);
  assert.ok(!/actions\/checkout|setup-node|\bnpm |\bnpx |\bnode |\bpod |tools\//.test(upload));
  assert.deepEqual(upload.match(/uses: \S+/g).map(line => /@[0-9a-f]{40}$/.test(line)), [true]);
  assert.match(upload, /needs\.build\.outputs\.checksum/); assert.match(upload, /needs\.build\.outputs\.fingerprint/);
  assert.ok(upload.indexOf('secrets.ASC_') > upload.indexOf('- name: Sign and upload'));
  assert.match(flow, /CODE_SIGNING_ALLOWED=NO archive/); assert.match(flow, /testFlightInternalTestingOnly -bool true/);
});
