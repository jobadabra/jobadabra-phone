// What the phone app asks our site about the one form it opened (jobadabra-web api/ready-phone.js). The form's key is a cookie the system keeps: the app never sees it.
export const SITE = process.env.EXPO_PUBLIC_SITE || 'https://www.jobadabra.top';   // EXPO_PUBLIC_SITE: a test build's own server
const SECRET = /#([\w-]{43})$/;

/** Pure: the one-time secret of a form's link, from our e-mail (https://…/ready-form#…) or from the page's "Open in the Jobadabra app" (jobadabra-form://open#…); '' for anything else. */
export function secretOf(link, site = SITE) {
  const text = String(link || '').trim();
  return text.startsWith(`${site}/ready-form#`) || text.startsWith('jobadabra-form://open#') ? SECRET.exec(text)?.[1] || '' : '';
}

/** -> {status, ...reply}; status 0 = no answer. Origin: the site takes these calls from its own page only, and this app is that page's other door. */
export async function ask(path, body, fetchIt = fetch) {
  try {
    const reply = await fetchIt(`${SITE}/api/ready/phone/${path}`, {method: body ? 'POST' : 'GET', headers: {Origin: SITE, 'Content-Type': 'application/json'}, ...(body ? {body: JSON.stringify(body)} : {})});
    return {...(await reply.json().catch(() => ({}))), status: reply.status};
  } catch { return {status: 0}; }
}
