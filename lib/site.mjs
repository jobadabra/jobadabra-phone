// What the phone app asks our site about the one form it opened (jobadabra-web api/ready-phone.js). The form's key is a cookie the system keeps: the app never sees it.
export const SITE = process.env.EXPO_PUBLIC_SITE || 'https://www.jobadabra.top';   // EXPO_PUBLIC_SITE: a test build's own server
const SECRET = /#([\w-]{43})$/;

/** Pure: the one-time secret of a form's link, from our e-mail (https://…/ready-form#…) or from the page's "Open in the Jobadabra app" (jobadabra-form://open#…); '' for anything else. */
export function secretOf(link, site = SITE) {
  const text = String(link || '').trim();
  return text.startsWith(`${site}/ready-form#`) || text.startsWith('jobadabra-form://open#') ? SECRET.exec(text)?.[1] || '' : '';
}

const LIMIT_MS = 15_000, OPEN_MS = 60_000;   // a link opens once: given up too early, a slow answer would leave the person with a used link

/** -> {status, ...reply}; status 0 = no answer, also when none came within `limitMs`. Origin: the site takes these calls from its own page only, and this app is that page's other door.
 *  Why the limit (24 Dec 2026, the owner's iPhone): Expo's fetch has none, and "Opening your form…" stood for ever while the phone's network did not answer. */
export async function ask(path, body, fetchIt = fetch, limitMs = path === 'open' ? OPEN_MS : LIMIT_MS) {
  const stop = new AbortController();
  let timer;
  const late = new Promise((_, fail) => { timer = setTimeout(() => { fail(new Error('no answer')); stop.abort(); }, limitMs); });
  const answer = async () => {
    const reply = await fetchIt(`${SITE}/api/ready/phone/${path}`, {method: body ? 'POST' : 'GET', signal: stop.signal, headers: {Origin: SITE, 'Content-Type': 'application/json'}, ...(body ? {body: JSON.stringify(body)} : {})});
    return {...(await reply.json().catch(() => ({}))), status: reply.status};
  };
  try { return await Promise.race([answer(), late]); } catch { return {status: 0}; } finally { clearTimeout(timer); }
}
