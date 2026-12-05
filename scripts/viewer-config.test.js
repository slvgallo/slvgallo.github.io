const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
test('work configuration merges defaults and isolates reset values per work', async () => {
  const { resolveConfig } = await import('../viewers/3d/js/config.mjs');
  const fat = resolveConfig(JSON.parse(fs.readFileSync('works/1407-4/viewer.json')));
  assert.equal(fat.look, 'work');
  assert.equal(fat.title, 'FAT');
  assert.throws(() => resolveConfig({ title: 123 }));
  assert.deepEqual(Object.keys(fat.looks), ['saved', 'studio', 'work']);
  assert.equal(fat.presets.work['key-intensity'], '0.7');
  for (const id of ['1407-4', '2210-2', '1401-1']) {
    const config = resolveConfig(JSON.parse(fs.readFileSync(`works/${id}/viewer.json`)));
    assert.equal(config.presets.studio['contact-shadow'], false);
    assert.equal(config.presets.saved['contact-shadow'], true);
  }
  assert.equal(fat.presets.studio.background, '#ffffff');
  assert.equal(fat.presets.saved.background, '#ebebeb');
  const other = resolveConfig({ version:1, look:'studio', work:{ settings:{ 'key-intensity':1.2 } } });
  assert.equal(other.presets.work['key-intensity'], '1.2');
  assert.equal(fat.presets.studio['key-intensity'], '0.7');
  assert.equal(other.presets.studio['auto-rotate'], true);
  assert.equal(fat.doubleSided, false);
  assert.equal(resolveConfig({ doubleSided: true }).doubleSided, true);
  assert.throws(() => resolveConfig({ doubleSided: 'true' }));
  assert.throws(() => resolveConfig({ version:2 }));
  for (const value of [null, true, '', ' ']) {
    assert.throws(() => resolveConfig({ settings:{ 'key-intensity':value } }));
  }
  assert.throws(() => resolveConfig({ settings:{ background:'red' } }));
  assert.throws(() => resolveConfig({ settings:{ 'ambient-intensity':NaN } }));
  assert.throws(() => resolveConfig({ camera:{ position:[0,1] } }));
});
