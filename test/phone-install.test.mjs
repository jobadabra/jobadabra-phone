// tools/phone.sh with stand-ins for Xcode, CocoaPods and the phone: a build that updates cannot reach is never installed (24 Dec 2026: an old Node on the Mac gave a wrong fingerprint, with only a warning).
import test from 'node:test';
import assert from 'node:assert/strict';
import {chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {spawnSync} from 'node:child_process';

function run(built) {
  const dir = mkdtempSync(join(tmpdir(), 'phone-install-')), bin = join(dir, 'bin'), out = join(dir, 'out');
  for (const d of ['bin', 'tools', 'node_modules', 'ios']) mkdirSync(join(dir, d));
  cpSync(new URL('../tools/phone.sh', import.meta.url), join(dir, 'tools/phone.sh'));
  const tool = (name, body) => { writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`); chmodSync(join(bin, name), 0o755); };
  tool('xcrun', `case "$*" in *"list devices"*) echo "iPhone 00000000-0000000000000000 connected";; *"install app"*) touch "${dir}/installed";; esac`);
  tool('npx', `case "$*" in *fingerprint:generate*) echo '{"hash":"right"}';; esac`);
  tool('pod', 'echo "export NODE_BINARY=/old/node" > .xcode.env.local');
  const bundle = `${out}/Build/Products/Release-iphoneos/Jobadabra.app/EXUpdates.bundle`;
  tool('xcodebuild', `mkdir -p "${bundle}"; ${built ? `printf ${built} > "${bundle}/fingerprint"; ` : ''}echo "** BUILD SUCCEEDED **"`);
  const r = spawnSync('sh', [join(dir, 'tools/phone.sh')], {encoding: 'utf8', env: {...process.env, PATH: `${bin}:${dirname(process.execPath)}:/usr/bin:/bin`, APPLE_TEAM: 'TEAM', BUILD_DIR: out}});
  return {code: r.status, text: r.stdout + r.stderr, installed: existsSync(join(dir, 'installed')), env: readFileSync(join(dir, 'ios/.xcode.env.local'), 'utf8')};
}

test('a build with the fingerprint of the updates is installed, and Xcode gets this Node first', () => {
  const r = run('right');
  assert.equal(r.code, 0, r.text);
  assert.equal(r.installed, true);
  assert.ok(r.env.includes(`export NODE_BINARY="${process.execPath}"`) && r.env.includes(`export PATH="${dirname(process.execPath)}:$PATH"`), r.env);
});

for (const [name, built] of [['another fingerprint', 'wrong'], ['no fingerprint', '']]) test(`a build with ${name} is not installed, and it says why`, () => {
  const r = run(built);
  assert.equal(r.code, 1);
  assert.equal(r.installed, false);
  assert.match(r.text, /Not installed: no update would reach this build/);
});
