// A posting's marks: headings, lists and bold are drawn as such; nothing from a posting is ever markup, a link stays words. Every text is made up.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {blocksOf} from '../lib/posting.mjs';

const plain = blocks => blocks.map(one => [one.kind, one.spans.map(span => (span.bold ? `*${span.text}*` : span.text)).join('')]);

test('headings, lists and bold come out as such, without their marks', () => {
  assert.deepEqual(plain(blocksOf('## About Example\n\nWe build **robots** here.\n- Run clusters\n* Share on-call\n2. Write docs\n### Benefits ###')),
    [['head', 'About Example'], ['text', 'We build *robots* here.'], ['item', 'Run clusters'], ['item', 'Share on-call'], ['item', 'Write docs'], ['head', 'Benefits']]);
});
test('a link is its words and its address as text; HTML tags are dropped, their words kept', () => {
  assert.deepEqual(plain(blocksOf('See [our page](https://example.com/jobs).\n<p>Hello <b>there</b></p><script>x()</script>')),
    [['text', 'See our page (https://example.com/jobs).'], ['text', 'Hello there']]);   // what a script or style holds is not the posting's words
});
test('odd and old postings stay readable: a lone mark, an unclosed bold, a number in a sentence, C# and an empty one', () => {
  assert.deepEqual(plain(blocksOf('**Open\n#1 team in C# and <5 years\nSince 2019. We grew.\n#\n- ')), [['text', '**Open'], ['text', '#1 team in C# and <5 years'], ['text', 'Since 2019. We grew.'], ['text', '#']]);
  assert.deepEqual([blocksOf(''), blocksOf(undefined)], [[], []]);
});
test('a very long hostile line is read quickly', () => {
  const at = Date.now();
  blocksOf(`${'*'.repeat(6000)}${'['.repeat(6000)}<${' '.repeat(6000)}`);
  assert.ok(Date.now() - at < 500);
});
test('no link loses its address: an HTML link, an address in angle brackets, an e-mail in them', () => {
  assert.deepEqual(plain(blocksOf('<a class="b" href="https://example.com/a">Apply here</a>\nOr at <https://example.com/b> or <jobs@example.com>\n<style>p {color: red}</style>Done')),
    [['text', 'Apply here (https://example.com/a)'], ['text', 'Or at https://example.com/b or jobs@example.com'], ['text', 'Done']]);
});
test('a link whose words are formatted, or whose address is unquoted, keeps it', () => {
  assert.deepEqual(plain(blocksOf('<a href="https://example.com/a"><b>Apply</b> now</a>\n<a href=https://example.com/b>Or here</a>')), [['text', 'Apply now (https://example.com/a)'], ['text', 'Or here (https://example.com/b)']]);
});
test('thousands of script tags that never close are read quickly', () => {
  const at = Date.now();
  blocksOf('<script>'.repeat(40_000));
  assert.ok(Date.now() - at < 500);
});
test('a numbered list keeps its numbers; a bulleted one has none', () => {
  assert.deepEqual(blocksOf('1. Call\n2) Test\n- Rest').map(block => [block.kind, block.mark]), [['item', '1.'], ['item', '2.'], ['item', '•']]);
});
