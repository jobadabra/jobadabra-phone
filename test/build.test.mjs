// Guard: safety — without it a pull request could reach the key that puts code on the phones, a test build could be replaced by a normal update, or the person would not hear that their 7-day build ends (app.config.js, lib/build.mjs, phone-updates.yml).
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {test} from 'node:test';
import {endLine, versionLine} from '../lib/build.mjs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'), DAY = 86400_000;
const configure = createRequire(import.meta.url)('../app.config.js'), config = {extra: {eas: {projectId: 'made-up'}}};

test('the key for updates is used on main only, in one workflow, inside its environment', () => {
  const flow = read('.github/workflows/phone-updates.yml');
  assert.match(flow, /^on:\n  push: \{branches: \[main\]\}\npermissions: \{contents: read\}\n/m); assert.match(flow, /environment: phone-updates\n/); assert.ok(!/pull_request|workflow_dispatch|workflow_call/.test(flow));
  assert.match(flow, /uses: \.\/\.github\/workflows\/ci\.yml/);
  // Before the Mac checks only when the Linux job says the built-in parts are the last published ones; otherwise only after they passed.
  const [, quick, now, after] = flow.split(/\n  (?:quick|publish-now|publish):\n/);
  assert.ok(!/environment:|secrets\./.test(quick), 'what decides holds no key');
  assert.match(now, /needs: quick\n    if: needs\.quick\.outputs\.now == 'true' && /); assert.match(now, /expect: \$\{\{ needs\.quick\.outputs\.fingerprint \}\}/);
  assert.match(after, /needs: \[checks, publish-now\]\n/); assert.match(after, /needs\.checks\.result == 'success' && needs\.publish-now\.outputs\.published != 'true'/);
  for (const job of [now, after]) { assert.match(job, /environment: phone-updates\n/); assert.match(job, /concurrency: \{group: phone-publish, cancel-in-progress: false\}/); }
  const steps = read('.github/actions/publish/action.yml');
  assert.ok(!/secrets\./.test(steps)); assert.equal(steps.match(/EXPO_TOKEN: \$\{\{ inputs\.token \}\}/g).length, 2, 'the key reaches only the two steps that ask Expo');
  assert.ok(steps.indexOf('--ignore-scripts') < steps.indexOf('inputs.token }}'));
  assert.ok(steps.indexOf('git/ref/heads/main') < steps.indexOf('"$eas" update --channel'), 'an older merge never lands on a newer one');
  assert.ok(steps.indexOf('"$before" != "$EXPECT"') < steps.indexOf('"$eas" update --channel'), 'other built-in parts than the last published are not sent from here'); assert.match(read('.github/workflows/ci.yml'), /The app starts and is still running/);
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

test('the store build takes no unsigned update and holds nothing that lends mobile data; the cable build keeps both', () => {
  process.env.EXPO_PUBLIC_STORE = '1';
  try { assert.equal(configure({config}).updates.enabled, false); } finally { delete process.env.EXPO_PUBLIC_STORE; }
  const form = read('FormFlow.js');
  assert.match(form, /const LEND = process\.env\.EXPO_PUBLIC_STORE !== '1';/);
  assert.match(form, /const without = asked \|\| !LEND/, 'every way to the form goes without the phone\'s data');
  const copy = mkdtempSync(join(tmpdir(), 'store-build-'));
  for (const part of ['tools', 'modules/mobile-socket']) cpSync(new URL(`../${part}`, import.meta.url), join(copy, part), {recursive: true});
  execFileSync('sh', [join(copy, 'tools/store-strip.sh')]);
  assert.ok(!existsSync(join(copy, 'modules/mobile-socket/ios')) && !existsSync(join(copy, 'modules/mobile-socket/expo-module.config.json')));
  assert.ok(!/requireNativeModule/.test(readFileSync(join(copy, 'modules/mobile-socket/index.js'), 'utf8')));
  assert.ok(existsSync(new URL('../modules/mobile-socket/ios', import.meta.url)), 'the cable build still has it');
  for (const flow of ['testflight.yml', 'ci.yml']) assert.match(read(`.github/workflows/${flow}`), /sh tools\/store-strip\.sh/);
  assert.ok(!/EXPO_PUBLIC_STORE|store-strip/.test(read('tools/phone.sh') + read('.github/workflows/phone-updates.yml') + read('.github/actions/publish/action.yml')));
});

test('from Linux nothing goes out unless the fingerprint is read, and is the checked one and the last published one', () => {
  const steps = read('.github/actions/publish/action.yml'), script = steps.slice(steps.indexOf('    - name: Publish\n')).split('      run: |\n')[1].replace(/^        /gm, '');
  const one = 'a'.repeat(40), two = 'b'.repeat(40);
  const send = ({head = 'c0de', then = head, here = one, last = one, expect = one, os = 'Linux'} = {}) => {
    const dir = mkdtempSync(join(tmpdir(), 'publish-')), bin = join(dir, 'eas/node_modules/.bin'); mkdirSync(bin, {recursive: true});
    const fake = (path, body) => { writeFileSync(path, `#!/bin/sh\n${body}\n`); chmodSync(path, 0o755); };
    fake(join(dir, 'gh'), head ? `if [ -f "${dir}/asked" ]; then echo ${then}; else touch "${dir}/asked"; echo ${head}; fi` : 'exit 1');
    fake(join(dir, 'npx'), here ? `echo '{"hash":"${here}"}'` : 'exit 1');
    fake(join(bin, 'eas'), `if [ "$1" = update:list ]; then ${last ? `echo '[{"runtimeVersion":"${last}"}]'` : 'exit 1'}; else touch "${dir}/sent"; echo '[{"runtimeVersion":"${one}"}]'; fi`);
    let failed = false;
    try { execFileSync('bash', ['-eo', 'pipefail', '-c', script], {stdio: 'ignore', env: {PATH: `${dir}:${process.env.PATH}`, RUNNER_TEMP: dir, RUNNER_OS: os, GITHUB_SHA: 'c0de', GITHUB_REPOSITORY: 'made/up', GITHUB_STEP_SUMMARY: join(dir, 'summary'), GITHUB_OUTPUT: join(dir, 'out'), MESSAGE: 'x', EXPECT: expect}}); } catch { failed = true; }
    return {sent: existsSync(join(dir, 'sent')), failed};
  };
  assert.deepEqual(send(), {sent: true, failed: false});
  for (const off of [{expect: ''}, {here: ''}, {here: two}, {last: ''}, {last: two}, {head: 'newer'}]) assert.deepEqual(send(off), {sent: false, failed: false}, JSON.stringify(off));
  assert.deepEqual(send({then: 'newer'}), {sent: false, failed: false}, 'a newer merge landed in between');
  assert.deepEqual(send({head: ''}), {sent: false, failed: true}, 'not knowing where main is turns the run red');
  assert.deepEqual(send({os: 'macOS', expect: '', last: two}), {sent: true, failed: false}, 'after the Mac checks it goes out as before');
});
