// A job posting's text as the opened job draws it. Why (a real iPhone, 1 January 2027): it showed "## About ..." as written.
// Invariants: only words come out, never markup; a link stays its words and address; HTML tags are dropped. Pure; every pattern is bounded, as a posting is a stranger's text.
const CLOSED = /<\/(?:script|style)\s*>/i, OPENED = /<(?:script|style)\b[\s\S]*$/i;
/** Without what a script or style element holds. Cut at each closing tag, so unclosed ones cost nothing; what follows the last is left. */
const unhidden = text => text.split(CLOSED).map((part, n, all) => (n < all.length - 1 ? part.replace(OPENED, '\n') : part)).join('');
const ANCHOR = /<a\b[^<>]{0,300}?\bhref\s*=\s*["']?(https?:\/\/[^"'<>\s]{1,500})[^<>]{0,300}>([\s\S]{0,300}?)<\/a\s*>/gi;
const ADDRESS = /<(https?:\/\/[^<>\s]{1,500}|[^<>\s@:]{1,80}@[^<>\s@]{1,200})>/gi;
const TAG = /<\/?[a-z][^<>]{0,300}>/gi;
const BREAK = /<\/?(?:p|br|div|li|ul|ol|h[1-6]|tr|script|style)\b[^<>]{0,300}>/gi;
const LINK = /\[([^\[\]\n]{1,300})\]\((https?:\/\/[^\s()]{1,500})\)/g;
const HEAD = /^#{1,6}\s+(.*?)(?:\s+#+)?$/, ITEM = /^(?:[-*•]|(\d{1,2})[.)])\s+(.*)$/;

/** Bold pairs of one line; a mark with no partner stays as written. */
function spansOf(line) {
  const parts = line.split('**');
  if (parts.length % 2 === 0) parts.splice(-2, 2, parts.slice(-2).join('**'));
  return parts.map((text, n) => ({text, bold: n % 2 === 1})).filter(span => span.text);
}
/** -> [{kind: 'head' | 'item' | 'text', mark (an item: '•' or its number), spans: [{text, bold}]}] */
export function blocksOf(text) {
  return unhidden(String(text || '')).replace(ANCHOR, '$2 ($1)').replace(ADDRESS, '$1').replace(BREAK, '\n').replace(TAG, '').replace(LINK, '$1 ($2)').split('\n').flatMap(raw => {
    const line = raw.trim(), head = HEAD.exec(line), item = head ? null : ITEM.exec(line);
    if (!line || line === '-' || line === '*') return [];
    const spans = spansOf((head?.[1] ?? item?.[2] ?? line).trim());
    return spans.length ? [{kind: head ? 'head' : item ? 'item' : 'text', ...(item && {mark: item[1] ? `${item[1]}.` : '•'}), spans}] : [];
  });
}
