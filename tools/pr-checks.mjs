// What the workflows decide: the Mac jobs only when the built-in iPhone parts may differ; on a description edit the app checks that already ran for that head; whether a merge may be published before the Mac checks; that a screen change comes with pictures.
// Why (owner, 1 January 2027: "yes" to Linux-only PR checks unless the built-in iPhone parts change): the Mac jobs waited hours in the queue for changes that are JavaScript only. Every merge to main still runs all of them; publishing waits for them unless the built-in parts are those of the last good run (phone-updates.yml).
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

// What decides about the Mac jobs, or is tested only by them.
const OWN = [/^\.github\/(workflows|actions)\//, /^tools\/(store-strip\.sh|pr-checks\.mjs)$/, /^test\/sealing\//];
const HASH = /^[0-9a-f]{20,64}$/;

/** {changed: paths, base, head: what each checkout answered, {fingerprint, sealing}} -> {mac, why}. Anything not read for sure means the Mac jobs run. */
export function macNeeded({changed, base, head}) {
  const own = (changed || []).find(file => OWN.some(one => one.test(file)));
  if (!changed?.length) return {mac: true, why: 'the changed files could not be read'};
  if (own) return {mac: true, why: `${own} changed`};
  if (!HASH.test(base?.fingerprint || '') || !HASH.test(head?.fingerprint || '')) return {mac: true, why: 'a fingerprint could not be read'};
  if (base.fingerprint !== head.fingerprint) return {mac: true, why: `the built-in iPhone parts changed (fingerprint ${base.fingerprint.slice(0, 12)} on main, ${head.fingerprint.slice(0, 12)} here)`};
  if (!base.sealing || !head.sealing || base.sealing !== head.sealing) return {mac: true, why: 'what the locks are labelled with changed or could not be read, and only the Mac checks it against the iPhone\'s own code'};
  return {mac: false, why: `same built-in iPhone parts as main (fingerprint ${head.fingerprint.slice(0, 12)})`};
}

/** The labels the iPhone's Swift code and our JavaScript must agree on (test/sealing/run.mjs), as one checkout words them. */
export async function sealingOf(root) {
  const load = name => import(pathToFileURL(path.resolve(root, 'lib', name)).href);
  const [{aboutCopy, aboutPress}, {lockFor}] = await Promise.all([load('copy.mjs'), load('pair.mjs')]);
  return JSON.stringify([aboutCopy('key', 5), aboutPress('phone', 'press', 'key'), lockFor('phone', 'key')]);
}

/**
 * For a run started by a description edit, which runs no app job: `runs` are the other runs of this workflow for the same head, [{id, status, jobs: [{name, conclusion}]}].
 * -> 'passed' or 'failed' as the newest run that ran the app jobs ended, 'wait' while it runs or none is there yet.
 */
export function appPassed(runs) {
  const ran = [...runs].sort((a, b) => b.id - a.id).find(run => run.jobs.some(job => job.name === 'app / test' && job.conclusion !== 'skipped'));
  if (!ran || ran.status !== 'completed') return 'wait';
  return ran.jobs.filter(job => job.name.startsWith('app / ')).every(job => job.conclusion === 'success' || job.conclusion === 'skipped') ? 'passed' : 'failed';
}

/**
 * For a merge to main: `runs` are this workflow's finished runs there, newest first, [{conclusion, head_sha}]. -> the commit to compare with, or '' when the Mac checks must come first:
 * the newest run that ended one way or the other was red (a cancelled or skipped one says nothing), or there is none.
 */
export function lastGood(runs) {
  const last = (runs || []).find(run => ['success', 'failure', 'timed_out', 'startup_failure'].includes(run.conclusion));
  return last?.conclusion === 'success' ? last.head_sha : '';
}

// What draws the screens, and what a pull request that changes it must show.
const DRAWS = /^(screens\/|App\.js$|FormFlow\.js$)/;

/** -> what is wrong with the pictures of a pull request's text, or ''. */
export function picturesMissing(changed, body) {
  const drawn = (changed || []).find(file => DRAWS.test(file)), text = String(body || '');
  // The layout tool puts the line in small print, so its tags are read past.
  if (!drawn || /^\W*No visible change: \S/im.test(text.replace(/<\/?sub>/gi, ''))) return '';
  // A picture counts only in the screens' own table: one elsewhere in the text is not a before and after.
  const table = /^\|\s*What changed\s*\|\s*Before\s*\|\s*After\s*\|.*\n((?:\|.*(?:\n|$))+)/im.exec(text.replace(/\r/g, ''))?.[1] || '';
  if (/!\[|<img /.test(table)) return '';
  if (/no screenshots/i.test(text)) return `${drawn} changed, and "No screenshots" is not taken here: take before and after pictures in the iOS simulator (made-up jobs only), or write "No visible change: <why>".`;
  return `${drawn} changed: the description needs before and after pictures in its "What changed | Before | After" table, or "No visible change: <why>".`;
}

const [command, ...args] = process.argv.slice(2);
if (command === 'sealing') console.log(await sealingOf(args[0]));
if (command === 'mac') {   // <changed files, one per line> <base fingerprint> <head fingerprint> <base sealing> <head sealing>; each a file, possibly empty
  const [changed, base, head, sealedBase, sealedHead] = args.map(file => { try { return readFileSync(file, 'utf8').trim(); } catch { return ''; } });
  const said = macNeeded({changed: changed.split('\n').filter(Boolean), base: {fingerprint: base, sealing: sealedBase}, head: {fingerprint: head, sealing: sealedHead}});
  console.log(`mac=${said.mac}`);
  console.error(`Fingerprint on main: ${base || 'not read'}. Here: ${head || 'not read'}.`);
  console.error(said.mac ? `The Mac jobs run: ${said.why}.` : `The Mac jobs are skipped: ${said.why}.`);
}
if (command === 'last') console.log(lastGood(JSON.parse(readFileSync(0, 'utf8'))));
if (command === 'pictures') {   // <changed files, one per line, a file>; the description comes in BODY
  const wrong = picturesMissing(readFileSync(args[0], 'utf8').split('\n').filter(Boolean), process.env.BODY);
  if (wrong) { console.error(wrong); process.exit(1); }
}
if (command === 'app') console.log(appPassed(JSON.parse(readFileSync(0, 'utf8'))));
