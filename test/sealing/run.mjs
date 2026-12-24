// Guard: privacy, safety — the iPhone's own crypto (modules/phone-keys/ios/Sealing.swift) against Node's, which the computer uses: without it a lock, a copy, a message or a press could fit in every other test and not on a real phone.
// On a Mac with Xcode: node test/sealing/run.mjs (CI: the build job). No simulator, no Keychain; every key is made here and thrown away.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createCipheriv, createDecipheriv, createECDH, createPublicKey, generateKeyPairSync, hkdfSync, randomBytes, sign as signWith, verify} from 'node:crypto';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {aboutCopy, aboutPress} from '../../lib/copy.mjs';
import {lockFor} from '../../lib/pair.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), out = mkdtempSync(path.join(tmpdir(), 'sealing-'));
const seal = (key, text, about) => { const iv = randomBytes(12), shut = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(about)); return Buffer.concat([iv, shut.update(text), shut.final(), shut.getAuthTag()]); };
const b64 = data => Buffer.from(data).toString('base64');
try {
  const phone = createECDH('prime256v1'), computer = createECDH('prime256v1'); phone.generateKeys(); computer.generateKeys();
  const signer = generateKeyPairSync('ec', {namedCurve: 'P-256'}).privateKey, sign = Buffer.from(signer.export({format: 'jwk'}).d, 'base64url');
  const code = randomBytes(32), copyKey = randomBytes(32), about = lockFor('phone-id', 'key-0001'), shared = computer.computeSecret(phone.getPublicKey());
  const lock = salt => seal(Buffer.from(hkdfSync('sha256', shared, salt, Buffer.from(about), 32)), copyKey, about);
  const text = JSON.stringify({version: 1, jobs: ['Zürich']}).padEnd(32 * 1024), pressAbout = aboutPress('phone-id', 'press-0001', 'key-0001'), press = JSON.stringify({do: 'save', job: 'a', at: 1});
  const raw = phone.getPrivateKey(), agree = Buffer.concat([Buffer.alloc(32 - raw.length), raw]);
  // A message as our Worker makes one, with WebCrypto: a new key pair for it, no salt, `about` as HKDF's info and as the box's label.
  const {subtle} = globalThis.crypto, pair = await subtle.generateKey({name: 'ECDH', namedCurve: 'P-256'}, false, ['deriveBits']), worker = new Uint8Array(await subtle.exportKey('raw', pair.publicKey));
  const mine = await subtle.importKey('raw', phone.getPublicKey(), {name: 'ECDH', namedCurve: 'P-256'}, false, []), secret = await subtle.importKey('raw', await subtle.deriveBits({name: 'ECDH', public: mine}, pair.privateKey, 256), 'HKDF', false, ['deriveKey']);
  const sentAbout = 'jobadabra sent 1 phone-id 7', info = new TextEncoder().encode(sentAbout), box = await subtle.deriveKey({name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info}, secret, {name: 'AES-GCM', length: 256}, false, ['encrypt']);
  const send = async data => { const iv = globalThis.crypto.getRandomValues(new Uint8Array(12)); return Buffer.concat([iv, new Uint8Array(await subtle.encrypt({name: 'AES-GCM', iv, additionalData: info}, box, data))]); };
  const sent = JSON.stringify({jobs: ['Genève']}), signedData = randomBytes(40), jwk = createPublicKey(signer).export({format: 'jwk'});
  const more = {worker: b64(worker), sent: b64(await send(new TextEncoder().encode(sent))), broken: b64(await send(new Uint8Array([0xc3, 0x28]))), sentAbout, textLock: b64(seal(Buffer.from(hkdfSync('sha256', shared, Buffer.alloc(0), Buffer.from(about), 32)), 'plain text', about)),
    signedData: b64(signedData), signature: b64(signWith('sha256', signedData, {key: signer, dsaEncoding: 'ieee-p1363'})), signer: b64(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]))};
  execFileSync('xcrun', ['swiftc', '-o', path.join(out, 'check'), path.join(here, '../../modules/phone-keys/ios/Sealing.swift'), path.join(here, 'main.swift')], {stdio: 'inherit'});
  const got = JSON.parse(execFileSync(path.join(out, 'check'), {encoding: 'utf8', input: JSON.stringify({agree: b64(agree), hello: b64(computer.getPublicKey()), code: b64(code), lock: b64(lock(code)), later: b64(lock(Buffer.alloc(0))), lockAbout: about,
    copy: b64(seal(copyKey, text, aboutCopy('key-0001', 5))), copyAbout: aboutCopy('key-0001', 5), sign: b64(sign), press, pressAbout, ...more})}));
  assert.deepEqual([got.key, got.later], [b64(copyKey), b64(copyKey)], 'the first lock and a later one');
  assert.equal(got.copy, text);
  assert.equal(got.sent, sent, 'as our Worker locks it');
  assert.deepEqual(got.refused, Array(7).fill(true), 'another number, no code, another phone, a lock as a message, a message as a lock, not text, a wrong label on the copy');
  assert.deepEqual(got.signed, [true, false, false]);
  const all = Buffer.from(got.press, 'base64'), sealed = all.subarray(0, -64), key = createPublicKey(signer), signed = Buffer.concat([Buffer.from(pressAbout), sealed]);
  assert.ok(verify('sha256', signed, {key, dsaEncoding: 'ieee-p1363'}, all.subarray(-64)));
  assert.ok(!verify('sha256', Buffer.concat([Buffer.from(aboutPress('phone-id', 'press-0002', 'key-0001')), sealed]), {key, dsaEncoding: 'ieee-p1363'}, all.subarray(-64)), 'the same press under another number');
  const open = createDecipheriv('aes-256-gcm', copyKey, sealed.subarray(0, 12)).setAAD(Buffer.from(pressAbout)).setAuthTag(sealed.subarray(-16));
  assert.equal(Buffer.concat([open.update(sealed.subarray(12, -16)), open.final()]).toString(), press);
  console.log('The phone and the computer lock, open and sign alike.');
} finally { rmSync(out, {recursive: true, force: true}); }
