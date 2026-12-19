const test = require('node:test');
const assert = require('node:assert/strict');
const { summary, metadata, applyAppMetadata } = require('./metadata');

test('reuse English sentences without headings, attribution or double escaping', () => {
  const work = { desc_en: '<p>Installation</p><p>A &amp; <b>B</b>.<br>Second sentence. Third sentence.</p>' };
  assert.equal(summary(work), 'A & B. Second sentence.');
  assert.equal(summary({ ...work, metaDescription: 'A &amp; B.' }), 'A & B.');
  assert.equal(summary({ desc: 'Sampling: Artist' }), '');
  assert.equal(summary({ desc_en: 'Sound piece.<p>Source: Archive</p>' }), 'Sound piece.');
  const long = 'Long '.repeat(50) + 'sentence.';
  assert.equal(summary({ desc_en: long + ' Another.' }), long);
  const tags = metadata({ title: 'A "B"', description: summary(work), image: '/i.png' }, '/a.html');
  assert.equal(tags.match(/content="A &amp; B. Second sentence."/g).length, 3);
  assert.match(tags, /<title>A &quot;B&quot;<\/title>/);
});

test('omit descriptions and leave independent app indexing unchanged', () => {
  const tags = metadata({ title: 'App', description: summary({}), image: '/i.png' }, '/app/', false);
  assert.doesNotMatch(tags, /description|canonical|noindex/);
  assert.match(tags, /property="og:url" content="https:\/\/slvgallo.github.io\/app\/"/);
});

test('only replace the static title and reject conflicting application tags', () => {
  const html = '<head><title>Old</title></head><script>let x = "<title>Old</title>"</script>';
  const tags = '<title>New</title>';
  assert.equal(applyAppMetadata(html, tags, 'app'), html.replace('<title>Old</title>', tags));
  assert.throws(() => applyAppMetadata('<meta property="og:title">' + html, tags, 'app'), /Duplicate/);
});
