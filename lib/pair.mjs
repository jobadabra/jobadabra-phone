// What the phone and the computer say to each other while they connect, byte for byte. The computer's side (jobadabra desktop/lib/) must make the same; the made-up pair in test/connect.test.mjs is the check for both.
// The steps and why the number is safe: jobadabra-web docs/superpowers/specs/2026-12-24-phone-copy-design.md. `keys`: modules/phone-keys, or its stand-in in a test.
const bytes = text => new TextEncoder().encode(text);
export const join = (...parts) => { const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0)); let at = 0; for (const part of parts) { all.set(part, at); at += part.length; } return all; };
export const toText = data => btoa(Array.from(data, byte => String.fromCharCode(byte)).join(''));
export const fromText = text => Uint8Array.from(atob(String(text).replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(String(text).length / 4) * 4, '=')), letter => letter.charCodeAt(0));

/** Pure: the code on the computer's screen -> {link, qr}, or null. `qr` is the half our site never sees. */
export function codeOf(url) {
  const found = /^jobadabra-form:\/\/connect\/?#([\w-]{43})\.([\w-]{43})$/.exec(String(url || '').trim());
  return found ? {link: found[1], qr: found[2]} : null;
}

/** `shown`: the phone's two public keys and a random number (162 bytes). Its pledge goes out first, so neither side can choose a key after seeing the other's. */
export const pledgeOf = (keys, shown) => toText(keys.sha256(join(bytes('jobadabra pledge 1'), shown)));
/** What the phone sends once it holds the computer's key: `shown`, and a proof made with the code's secret that these keys and that key belong together. */
export const keysOf = (keys, {shown, hello, qr}) => toText(join(shown, keys.hmac(fromText(qr), join(bytes('jobadabra proof 1'), hello, shown))));
/** The six digits both screens show. */
export function numberOf(keys, {shown, hello}) {
  const hash = keys.sha256(join(bytes('jobadabra number 1'), hello, shown));
  return String((((hash[0] << 24) | (hash[1] << 16) | (hash[2] << 8) | hash[3]) >>> 0) % 1e6).padStart(6, '0').replace(/^(...)/, '$1 ');
}
/** Which phone and which key a lock is for. Every lock also needs the secret of the code the phone just scanned (modules/phone-keys takeLock), so only the computer that showed that code can make it. Each connection, a replacement too, starts from a new code; its secret is used for that one lock and then dropped, never kept. */
export const lockFor = (id, key) => `jobadabra lock 1 ${id} ${key}`;
/** Pure: a P-256 public key as the computer sends it. */
export const isKey = data => data.length === 65 && data[0] === 4;
